// Re-derives `source` and `how_booked` on existing booked_calls rows using
// the webhook's current classification logic, without needing new webhook
// events — the original payload is already sitting in the `raw` column.
//
// Why this is needed: the webhook's classification logic has changed twice
// (2026-12-03) since some of these rows were first written —
//   1. Website/LinkedIn now split into Email Request vs Call Request
//      instead of one undivided bucket.
//   2. The email-marketing Call-In Booking Link has its own organizer
//      mailbox (htq15minutediscoverycallin@...), previously unmapped -> it
//      fell through to "unknown".
//   3. how_booked no longer depends on a "How are you booking?" custom
//      question that turned out not to exist in real payloads; it's now
//      derived from `source` instead (see howBookedFromSource below).
// Existing rows were written with the OLD logic and won't fix themselves.
//
// This file intentionally duplicates (rather than imports) the pure
// classification functions from src/app/api/webhooks/booked-call/route.ts,
// since that file is TypeScript and this runs under plain Node like the
// other scripts/ one-offs. If you change the classification logic in
// route.ts, mirror the change here too, or this backfill will disagree
// with what new webhook calls produce.
//
// Usage:
//   node scripts/backfill-booked-call-sources.js            (dry run — prints what would change)
//   node scripts/backfill-booked-call-sources.js --apply     (writes the changes)

require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const EVENT_BODY_DELIMITER = '|||';

function splitEventBody(eventBody) {
  if (typeof eventBody !== 'string') return { organizerEmail: null, html: null };
  if (eventBody.includes(EVENT_BODY_DELIMITER)) {
    const [org, ...rest] = eventBody.split(EVENT_BODY_DELIMITER);
    return { organizerEmail: org.trim() || null, html: rest.join(EVENT_BODY_DELIMITER).trim() || null };
  }
  if (eventBody.includes('<')) return { organizerEmail: null, html: eventBody };
  return { organizerEmail: eventBody.trim() || null, html: null };
}

const ORGANIZER_EMAIL_SOURCES = {
  'htqdiscoverycall@hometownquotes.onmicrosoft.com': 'email_marketing',
  'htq15minutediscoverycallin@hometownquotes.onmicrosoft.com': 'email_marketing_call_in',
  'hometownquoteshappenmedia@hometownquotes.onmicrosoft.com': 'happen_media',
  'hometownquoteswebsite@hometownquotes.onmicrosoft.com': 'website',
  'htqlinkedin@hometownquotes.onmicrosoft.com': 'linkedin',
};

function sourceFromOrganizerEmail(organizerEmail) {
  if (!organizerEmail) return null;
  return ORGANIZER_EMAIL_SOURCES[organizerEmail.toLowerCase()] ?? null;
}

function refineSourceByEventSubject(source, eventSubject) {
  if (!source || !eventSubject) return source;
  if (source === 'email_marketing' && /email request/i.test(eventSubject)) return 'email_inquiry';
  if (source === 'website' || source === 'linkedin') {
    if (/email request/i.test(eventSubject)) return `${source}_email_request`;
    if (/call request/i.test(eventSubject)) return `${source}_call_request`;
  }
  return source;
}

function howBookedFromHtml(html) {
  if (!html) return null;
  const match = html.match(/How are you booking\?[\s\S]{0,80}?Answer\s*-\s*([^<\r\n]+)/i);
  const answer = match?.[1]?.trim().toLowerCase();
  if (!answer) return null;
  if (answer.includes('call')) return 'call_in';
  if (answer.includes('self')) return 'self_booked';
  return null;
}

function howBookedFromSource(source) {
  if (source === 'email_marketing_call_in') return 'call_in';
  if (source === 'email_marketing' || source === 'email_inquiry') return 'self_booked';
  return null;
}

// Mirrors the webhook's own derivation (body.source/body.howBooked explicit
// overrides first, same fallback chain) so re-running this against a row
// whose `raw` payload already carried an explicit source/howBooked still
// does the right thing.
function classify(raw) {
  const body = raw ?? {};
  const eventSubject = body.eventSubject ?? body.subject ?? null;
  const { organizerEmail, html } = splitEventBody(body.eventBody);

  const source =
    body.source ||
    refineSourceByEventSubject(
      sourceFromOrganizerEmail(body.bookingOrganizerEmail) || sourceFromOrganizerEmail(organizerEmail),
      eventSubject
    ) ||
    'unknown';
  const howBooked = body.howBooked || howBookedFromHtml(html) || howBookedFromSource(source) || null;

  return { source, howBooked };
}

async function main() {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    console.error('Missing SUPABASE_URL / SUPABASE_SECRET_KEY in .env');
    process.exit(1);
  }
  const apply = process.argv.includes('--apply');

  const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

  const { data: rows, error } = await supabase
    .from('booked_calls')
    .select('id, source, how_booked, raw')
    .not('raw', 'is', null);
  if (error) throw error;

  console.log(`Checked ${rows.length} rows with a stored raw payload.`);

  const changes = [];
  for (const row of rows) {
    const { source: newSource, howBooked: newHowBooked } = classify(row.raw);
    if (newSource !== row.source || newHowBooked !== row.how_booked) {
      changes.push({
        id: row.id,
        from: { source: row.source, how_booked: row.how_booked },
        to: { source: newSource, how_booked: newHowBooked },
      });
    }
  }

  console.log(`${changes.length} row(s) would change.`);
  for (const c of changes.slice(0, 50)) {
    console.log(
      `  id=${c.id}  source: ${c.from.source} -> ${c.to.source}   how_booked: ${c.from.how_booked} -> ${c.to.how_booked}`
    );
  }
  if (changes.length > 50) console.log(`  ...and ${changes.length - 50} more.`);

  if (!apply) {
    console.log('\nDry run only — re-run with --apply to write these changes.');
    return;
  }

  for (const c of changes) {
    const { error: updateErr } = await supabase
      .from('booked_calls')
      .update({ source: c.to.source, how_booked: c.to.how_booked })
      .eq('id', c.id);
    if (updateErr) {
      console.error(`Failed to update row ${c.id}:`, updateErr.message);
    }
  }
  console.log(`Applied ${changes.length} update(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
