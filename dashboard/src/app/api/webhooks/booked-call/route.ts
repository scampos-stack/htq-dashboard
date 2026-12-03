import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

// Public endpoint (Make.com calls this directly, no browser session) —
// protected by a shared secret instead of the dashboard's auth middleware.
// Configure this same value as BOOKED_CALL_WEBHOOK_SECRET in Vercel, then
// point the Make scenario's HTTP module at:
// https://<your-domain>/api/webhooks/booked-call?secret=<value>

// `source` and `how_booked` answer two different questions and both come
// out of the same `eventBody` field, which the Make scenario maps as
// "{{2.organizer.emailAddress.address}}|||{{2.body.content}}" (no schema
// edit needed — just that one formula in the existing field) so both
// pieces travel together without a second body field. Older payload shapes
// are still supported: a bare email with no "|||" (the brief window where
// eventBody carried only the organizer), or the full HTML body alone (the
// original shape, pre-page-tracking).
const EVENT_BODY_DELIMITER = "|||";

function splitEventBody(eventBody: unknown): { organizerEmail: string | null; html: string | null } {
  if (typeof eventBody !== "string") return { organizerEmail: null, html: null };
  if (eventBody.includes(EVENT_BODY_DELIMITER)) {
    const [org, ...rest] = eventBody.split(EVENT_BODY_DELIMITER);
    return { organizerEmail: org.trim() || null, html: rest.join(EVENT_BODY_DELIMITER).trim() || null };
  }
  if (eventBody.includes("<")) return { organizerEmail: null, html: eventBody };
  return { organizerEmail: eventBody.trim() || null, html: null };
}

// Each Bookings page (Email Marketing, Happen Media, Website, LinkedIn) is
// its own Microsoft 365 "booking business" with its own mailbox — the
// event's organizer — which is the only reliable way to tell them apart:
// confirmed live on 2026-10-27 that all four share the same "Service name"
// ("15-minute HTQ Discovery"), so the calendar event's subject is
// identical no matter which page was used.
const ORGANIZER_EMAIL_SOURCES: Record<string, string> = {
  "htqdiscoverycall@hometownquotes.onmicrosoft.com": "email_marketing",
  // Its own Booking Link, its own mailbox — NOT the same organizer as
  // email_marketing above. Confirmed live 2026-12-03 from real event
  // bodies: the subject is identical to the default service
  // ("15-minute HTQ Discovery - <Name>"), so organizer is the only signal
  // that tells this page apart from the regular one.
  "htq15minutediscoverycallin@hometownquotes.onmicrosoft.com": "email_marketing_call_in",
  "hometownquoteshappenmedia@hometownquotes.onmicrosoft.com": "happen_media",
  "hometownquoteswebsite@hometownquotes.onmicrosoft.com": "website",
  "htqlinkedin@hometownquotes.onmicrosoft.com": "linkedin",
};

function sourceFromOrganizerEmail(organizerEmail: string | null): string | null {
  if (!organizerEmail) return null;
  return ORGANIZER_EMAIL_SOURCES[organizerEmail.toLowerCase()] ?? null;
}

// The email-marketing Bookings page offers two services under the SAME
// organizer mailbox — "15-minute HTQ Discovery" (unchanged) and "Email
// Request" (added 2026-11-06) for folks who'd rather fill out a form than
// book a call — so organizer alone can't tell them apart there; the event
// subject (the Bookings "Service name") is the only signal that does.
// Website and LinkedIn work the same way, each offering an "Email Request"
// vs "Call Request" service under one mailbox. (The email-marketing page's
// OWN call-in variant is a different mailbox entirely — see
// "email_marketing_call_in" in ORGANIZER_EMAIL_SOURCES above — so it's
// resolved before this function ever runs and isn't handled here.)
// Only applied on top of an organizer that already resolved to one of these
// pages, so an unrelated event never gets relabeled just because its
// subject happens to contain one of these words.
function refineSourceByEventSubject(source: string | null, eventSubject: string | null): string | null {
  if (!source || !eventSubject) return source;
  if (source === "email_marketing" && /email request/i.test(eventSubject)) return "email_inquiry";
  if (source === "website" || source === "linkedin") {
    if (/email request/i.test(eventSubject)) return `${source}_email_request`;
    if (/call request/i.test(eventSubject)) return `${source}_call_request`;
  }
  return source;
}

// Retired 2026-12-03: this used to parse a "How are you booking?" custom
// Bookings question (Self-Booked / Call-In) out of the event's HTML body.
// Checked three real event bodies (two email_marketing, one
// email_marketing_call_in) and that question doesn't exist in any of
// them — the custom fields that are actually there are all about the
// agency/lead itself (carrier, targeted geos, daily cap, LSPs...), nothing
// about booking method. Kept as a no-op-safe first try in case some other
// page (Happen Media, say) still carries it, but how_booked is now mainly
// derived from `source` instead — see howBookedFromSource below.
function howBookedFromHtml(html: string | null): string | null {
  if (!html) return null;
  const match = html.match(/How are you booking\?[\s\S]{0,80}?Answer\s*-\s*([^<\r\n]+)/i);
  const answer = match?.[1]?.trim().toLowerCase();
  if (!answer) return null;
  if (answer.includes("call")) return "call_in";
  if (answer.includes("self")) return "self_booked";
  return null;
}

// The email-marketing page's two Booking Links ARE the self-booked vs.
// agent-call-in distinction — "HTQ 15-Minute Discovery" is the public
// self-service page, "HTQ 15-Minute Discovery (Call In)" (organizer
// email_marketing_call_in) is the one the team uses to book a call in on a
// customer's behalf. Website/LinkedIn's "Call Request" vs "Email Request"
// services answer a different question (what the lead wants — a call or an
// email — not who did the booking), so they're deliberately left out here;
// how_booked stays null/Unknown for them rather than a guess.
function howBookedFromSource(source: string | null): string | null {
  if (source === "email_marketing_call_in") return "call_in";
  if (source === "email_marketing" || source === "email_inquiry") return "self_booked";
  return null;
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const secret = url.searchParams.get("secret");
  if (!secret || secret !== process.env.BOOKED_CALL_WEBHOOK_SECRET) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const externalEventId = body.externalEventId ?? body.eventId ?? body.id ?? null;
    const contactName = body.contactName ?? body.name ?? null;
    const contactEmail = body.contactEmail ?? body.email ?? null;
    const eventSubject = body.eventSubject ?? body.subject ?? null;
    const scheduledAt = body.scheduledAt ?? body.startDateTime ?? body.start ?? null;
    const { organizerEmail, html } = splitEventBody(body.eventBody);

    // An explicit value (if ever sent) wins. `source` is resolved first —
    // organizer (which Bookings page), then subject (which service on that
    // page) — and `how_booked` now mostly rides on top of the resolved
    // source (see howBookedFromSource) rather than a separate signal, since
    // the custom question it used to read doesn't exist in practice.
    const source =
      body.source ||
      refineSourceByEventSubject(
        sourceFromOrganizerEmail(body.bookingOrganizerEmail) || sourceFromOrganizerEmail(organizerEmail),
        eventSubject
      ) ||
      "unknown";
    const howBooked = body.howBooked || howBookedFromHtml(html) || howBookedFromSource(source) || null;

    const supabase = supabaseServer();
    const { error } = await supabase.from("booked_calls").upsert(
      {
        source,
        how_booked: howBooked,
        external_event_id: externalEventId ? String(externalEventId) : null,
        contact_name: contactName,
        contact_email: contactEmail,
        event_subject: eventSubject,
        scheduled_at: scheduledAt,
        raw: body,
      },
      { onConflict: "external_event_id" }
    );
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to store booked call";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
