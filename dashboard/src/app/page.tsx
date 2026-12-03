import { Suspense } from "react";
import Link from "next/link";
import {
  getCampaignsWithStats,
  getDailyRangeTotals,
  getSourceSummary,
  getKeapAutomations,
  getDormantKeapAutomations,
  getCarrierSummary,
  getKeapBroadcasts,
  getVipSubmissions,
  getKeapOwnerNames,
  getChannelBlendSummary,
  getChannelBlendAutomationStats,
  getChannelBlendUploads,
  getChannelBlendCategoryPatterns,
  getZendeskSummary,
  getZendeskCsatMonthlyTrend,
  getZendeskCsatByAgent,
  getArchivedSectionKeys,
  getZendeskFilterOptions,
  getJustCallSummary,
  getZendeskTopicsSummary,
  getAllSourcesDigest,
  getDashboardViews,
  getDailyVolumeTrend,
  getKeapAutomationEventVolume,
  getWoodpeckerAiSummary,
  getWoodpeckerSentiment,
  getWebhookBookedCallsBySource,
  getBookedCallsByHowBooked,
  getChannelBlendAppointmentsCount,
  getBookedCallsByCarrier,
} from "@/lib/data";
import { RangeSelect } from "@/components/RangeSelect";
import { ArrangementTabs } from "@/components/ArrangementTabs";
import { StatusFilter } from "@/components/StatusFilter";
import { DashboardHeader } from "@/components/DashboardHeader";
import { CarrierEditor } from "@/components/CarrierEditor";
import { AutomationGoalEditor } from "@/components/AutomationGoalEditor";
import { LogBroadcastButton } from "@/components/LogBroadcastButton";
import { UploadChannelBlendButton } from "@/components/UploadChannelBlendButton";
import { ChannelBlendUploadHistory } from "@/components/ChannelBlendUploadHistory";
import { ChannelBlendPatternsCard } from "@/components/ChannelBlendPatternsCard";
import { HorizontalBarList } from "@/components/HorizontalBarList";
import { VerticalBarChart } from "@/components/VerticalBarChart";
import { DonutChart } from "@/components/DonutChart";
import { Collapsible } from "@/components/Collapsible";
import { SectionArchiveButton } from "@/components/SectionArchiveButton";
import { JumpNav } from "@/components/JumpNav";
import { CampaignStepBreakdown } from "@/components/CampaignStepBreakdown";
import { CampaignEmailContent } from "@/components/CampaignEmailContent";
import { CampaignProspectsPanel } from "@/components/CampaignProspectsPanel";
import { ZendeskSection } from "@/components/ZendeskSection";
import { JustCallSection } from "@/components/JustCallSection";
import { AllSourcesDigestCard } from "@/components/AllSourcesDigestCard";
import { SectionTabs } from "@/components/SectionTabs";
import { Metric } from "@/components/Metric";
import { ZendeskRangeSelect } from "@/components/ZendeskRangeSelect";
import { EventsRangeSelect } from "@/components/EventsRangeSelect";
import { KeapBroadcastsTable } from "@/components/KeapBroadcastsTable";
import { VipSubmissionsTable } from "@/components/VipSubmissionsTable";
import { CsatMonthlyTrendChart } from "@/components/CsatMonthlyTrendChart";
import { CsatByAgentTable } from "@/components/CsatByAgentTable";
import { DashboardViewDragList } from "@/components/DashboardViewDragList";
import { DashboardViewsManager } from "@/components/DashboardViewsManager";
import { parseWidgetToken } from "@/lib/dashboard-widgets";
import { DispositionRow } from "@/components/DispositionRow";
import { ExecutiveSummaryCard } from "@/components/ExecutiveSummaryCard";
import { SentimentBreakdown } from "@/components/SentimentBreakdown";
import { OPEN_RATE_CAVEAT } from "@/lib/open-rate-caveat";

// Reads live Supabase data on every request (campaign stats, booked calls,
// Zendesk, etc.) — must never be statically prerendered at build time, same
// as broadcast-drafts/page.tsx. Without this, a build with no cache (e.g.
// "deployment was triggered without cache") tries to prerender this page
// using the build environment, which doesn't have SUPABASE_URL /
// SUPABASE_SECRET_KEY, and fails the whole deploy.
export const dynamic = "force-dynamic";

function StatusPill({ status }: { status: string | null }) {
  const isRunning = status === "RUNNING" || status === "PUBLISHED";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
        isRunning
          ? "bg-brand-green/15 text-brand-green-dark"
          : "bg-charcoal/10 text-charcoal"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isRunning ? "bg-brand-green-dark" : "bg-body-gray"
        }`}
      />
      {status ?? "UNKNOWN"}
    </span>
  );
}


function pct(numerator: number, denominator: number): string {
  if (!denominator) return "—";
  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

// Marks a group of modules as manually-logged data vs. auto-synced
// performance numbers — Sarah's feedback: mixing "someone typed this in" with
// "the API reported this" in the same unlabeled row makes the manual entries
// read as if they carry the same reliability as synced metrics.
function GroupDivider({ label }: { label: string }) {
  return (
    <div className="mb-6 mt-2 flex items-center gap-3">
      <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-body-gray">
        {label}
      </span>
      <div className="h-px flex-1 bg-black/10" />
    </div>
  );
}

function SectionBlock({
  id,
  title,
  accent,
  actions,
  children,
}: {
  id?: string;
  title: string;
  accent: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="mb-10 scroll-mt-6">
      <div className={`mb-4 flex items-center justify-between gap-2 border-l-4 ${accent} pl-3`}>
        <h2 className="font-heading text-xl font-semibold text-charcoal">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

function SourceSummaryTable({
  rows: allRows,
}: {
  rows: Awaited<ReturnType<typeof getSourceSummary>>;
}) {
  // Not-connected sources are all-zero placeholder rows — nothing to read,
  // just dead weight in a table meant to be scanned quickly.
  const rows = allRows.filter((r) => r.connected);
  const grandTotal = rows.reduce(
    (acc, r) => ({
      sent: acc.sent + r.sent,
      delivered: acc.delivered + r.delivered,
      opened: acc.opened + r.opened,
      clicked: acc.clicked + r.clicked,
    }),
    { sent: 0, delivered: 0, opened: 0, clicked: 0 }
  );

  return (
    <div className="overflow-x-auto rounded-3xl bg-white p-6 shadow-sm">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wide text-body-gray">
            <th className="py-2 pr-4">Source</th>
            <th className="py-2 pr-4">Sent</th>
            <th className="py-2 pr-4">Delivered</th>
            <th className="py-2 pr-4">Opens</th>
            <th className="py-2 pr-4" title={OPEN_RATE_CAVEAT}>
              Open Rate*
            </th>
            <th className="py-2 pr-4">Clicks</th>
            <th className="py-2 pr-4">CTR</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-black/5">
              <td className="py-3 pr-4 font-semibold text-charcoal">
                {r.label}
                {!r.connected && (
                  <span className="ml-2 rounded-full bg-charcoal/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-body-gray">
                    Not connected
                  </span>
                )}
              </td>
              <td className="py-3 pr-4">{r.connected ? r.sent.toLocaleString() : "—"}</td>
              <td className="py-3 pr-4">
                {r.connected ? r.delivered.toLocaleString() : "—"}
              </td>
              <td className="py-3 pr-4">{r.connected ? r.opened.toLocaleString() : "—"}</td>
              <td className="py-3 pr-4">
                {r.connected ? pct(r.opened, r.delivered) : "—"}
              </td>
              <td className="py-3 pr-4">{r.connected ? r.clicked.toLocaleString() : "—"}</td>
              <td className="py-3 pr-4">
                {r.connected ? pct(r.clicked, r.delivered) : "—"}
              </td>
            </tr>
          ))}
          <tr className="font-bold text-charcoal">
            <td className="py-3 pr-4">Grand Total</td>
            <td className="py-3 pr-4">{grandTotal.sent.toLocaleString()}</td>
            <td className="py-3 pr-4">{grandTotal.delivered.toLocaleString()}</td>
            <td className="py-3 pr-4">{grandTotal.opened.toLocaleString()}</td>
            <td className="py-3 pr-4">{pct(grandTotal.opened, grandTotal.delivered)}</td>
            <td className="py-3 pr-4">{grandTotal.clicked.toLocaleString()}</td>
            <td className="py-3 pr-4">{pct(grandTotal.clicked, grandTotal.delivered)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function CarrierSummaryTable({
  rows,
}: {
  rows: Awaited<ReturnType<typeof getCarrierSummary>>;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-3xl bg-white p-6 text-sm text-body-gray shadow-sm">
        No carrier data yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-3xl bg-white p-6 shadow-sm">
      <table className="w-full min-w-[560px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wide text-body-gray">
            <th className="py-2 pr-4">Carrier</th>
            <th className="py-2 pr-4">Sent</th>
            <th className="py-2 pr-4">By Channel</th>
            <th className="py-2 pr-4">Delivered</th>
            <th className="py-2 pr-4">Opens</th>
            <th className="py-2 pr-4" title={OPEN_RATE_CAVEAT}>
              Open Rate*
            </th>
            <th className="py-2 pr-4">Clicks</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.carrier} className="border-b border-black/5">
              <td className="py-3 pr-4 font-semibold text-charcoal">{r.carrier}</td>
              <td className="py-3 pr-4">{r.sent.toLocaleString()}</td>
              <td className="py-3 pr-4 text-xs text-body-gray">
                {r.byChannel.length > 0
                  ? [...r.byChannel]
                      .sort((a, b) => b.sent - a.sent)
                      .map((c) => `${c.channel}: ${c.sent.toLocaleString()}`)
                      .join(" · ")
                  : "—"}
              </td>
              <td className="py-3 pr-4">{r.delivered.toLocaleString()}</td>
              <td className="py-3 pr-4">{r.opened.toLocaleString()}</td>
              <td className="py-3 pr-4">{pct(r.opened, r.delivered)}</td>
              <td className="py-3 pr-4">{r.clicked.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function KeapAutomationEventVolumeTable({
  events,
}: {
  events: Awaited<ReturnType<typeof getKeapAutomationEventVolume>>;
}) {
  const byAutomation = new Map<string, Map<string, number>>();
  const eventTypes = new Set<string>();
  for (const e of events) {
    eventTypes.add(e.eventType);
    const row = byAutomation.get(e.automationName) ?? new Map();
    row.set(e.eventType, e.count);
    byAutomation.set(e.automationName, row);
  }
  const types = [...eventTypes];

  return (
    <div className="mb-6 overflow-x-auto rounded-3xl bg-white p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-heading text-base font-semibold text-charcoal">
          Automation Event Volume — By Automation
        </h3>
        <Suspense fallback={null}>
          <EventsRangeSelect />
        </Suspense>
      </div>

      {events.length === 0 ? (
        <p className="text-sm text-body-gray">
          No automation events in this range. This fills in once Keap&apos;s
          automation steps are configured to call{" "}
          <code className="rounded bg-charcoal/5 px-1">/api/webhooks/keap</code>{" "}
          — Keap&apos;s API has no way to pull this after the fact, so it only
          populates going forward.
        </p>
      ) : (
        <table className="w-full min-w-[420px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wide text-body-gray">
              <th className="py-2 pr-4">Automation</th>
              {types.map((t) => (
                <th key={t} className="py-2 pr-4">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...byAutomation.entries()].map(([name, row]) => (
              <tr key={name} className="border-b border-black/5">
                <td className="py-3 pr-4 font-semibold text-charcoal">{name}</td>
                {types.map((t) => (
                  <td key={t} className="py-3 pr-4">
                    {(row.get(t) ?? 0).toLocaleString()}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const CATEGORY_LABELS: Record<string, string> = {
  automation_lead_marketing: "Lead Marketing",
  automation_customer_comms: "Customer / Comms",
  uncategorized: "Uncategorized",
};

function KeapAutomationsList({
  automations,
}: {
  automations: Awaited<ReturnType<typeof getKeapAutomations>>;
}) {
  if (automations.length === 0) {
    return (
      <div className="rounded-3xl bg-white p-6 text-sm text-body-gray shadow-sm">
        No Keap automations synced yet — click &quot;Sync Now&quot; above.
      </div>
    );
  }

  const byCategory = new Map<string, typeof automations>();
  for (const a of automations) {
    const list = byCategory.get(a.category) ?? [];
    list.push(a);
    byCategory.set(a.category, list);
  }

  return (
    <div className="space-y-6">
      {[...byCategory.entries()].map(([category, list]) => (
        <div key={category} className="rounded-3xl bg-white p-6 shadow-sm">
          <h3 className="mb-4 font-heading text-base font-semibold text-charcoal">
            {CATEGORY_LABELS[category] ?? category}{" "}
            <span className="font-normal text-body-gray">({list.length})</span>
          </h3>
          <div className="max-h-72 overflow-y-auto overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wide text-body-gray">
                  <th className="py-2 pr-4">Automation</th>
                  <th className="py-2 pr-4">Has Email</th>
                  <th className="py-2 pr-4">Carrier</th>
                  <th className="py-2 pr-4">Goal</th>
                  <th className="py-2 pr-4">Active Contacts</th>
                  <th className="py-2 pr-4">Completed Contacts</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => (
                  <tr
                    key={a.id}
                    className={`border-b border-black/5 ${
                      a.excludeFromMetrics ? "opacity-60" : ""
                    }`}
                  >
                    <td className="py-3 pr-4 font-semibold text-charcoal">
                      {a.name}
                      {a.excludeFromMetrics && (
                        <span className="ml-2 rounded-full bg-charcoal/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-body-gray">
                          Excluded
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusPill status={a.status} />
                    </td>
                    <td className="py-3 pr-4">
                      <CarrierEditor campaignId={a.id} carrier={a.carrier} />
                    </td>
                    <td className="py-3 pr-4">
                      <AutomationGoalEditor
                        campaignId={a.id}
                        category={a.category}
                        excludeFromMetrics={a.excludeFromMetrics}
                      />
                    </td>
                    <td className="py-3 pr-4">{a.activeContacts.toLocaleString()}</td>
                    <td className="py-3 pr-4">{a.completedContacts.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <p className="text-xs text-body-gray">
        Category/Goal is a first-pass keyword guess (no native field from
        Keap) — review and correct as needed. &quot;Has Email&quot; reflects
        whether the automation is published (actively sending), not
        per-email open/click stats — Keap&apos;s API doesn&apos;t expose
        those for automations. Automations marked &quot;Exclude from
        conversion metrics&quot; are left out of the By Carrier and All
        Sources rollups (e.g. HTQ University, which isn&apos;t a
        conversion-focused automation).
      </p>
    </div>
  );
}

function KeapBroadcastsList({
  broadcasts,
}: {
  broadcasts: Awaited<ReturnType<typeof getKeapBroadcasts>>;
}) {
  return (
    <div>
      <div className="mb-4 flex justify-end">
        <LogBroadcastButton />
      </div>
      {broadcasts.length === 0 ? (
        <p className="text-body-gray">
          No broadcasts logged yet — Keap&apos;s API doesn&apos;t expose
          broadcast performance, so add them here manually.
        </p>
      ) : (
        <KeapBroadcastsTable broadcasts={broadcasts} />
      )}
    </div>
  );
}

function ChannelBlendSection({
  summary,
  automationStats,
  uploads,
  patterns,
}: {
  summary: Awaited<ReturnType<typeof getChannelBlendSummary>>;
  automationStats: Awaited<ReturnType<typeof getChannelBlendAutomationStats>>;
  uploads: Awaited<ReturnType<typeof getChannelBlendUploads>>;
  patterns: Awaited<ReturnType<typeof getChannelBlendCategoryPatterns>>;
}) {
  const overviewTab = (
    <div>
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border-l-4 border-violet-500 bg-white p-4 shadow-sm">
          <Metric label="Total Rows" value={summary.totalRows.toLocaleString()} />
        </div>
        <div className="rounded-3xl border-l-4 border-violet-500 bg-white p-4 shadow-sm">
          <Metric
            label="Appointments Booked"
            value={summary.appointmentsBooked.toLocaleString()}
          />
        </div>
        <div className="rounded-3xl border-l-4 border-amber-500 bg-white p-4 shadow-sm">
          <Metric
            label="Follow-up Emails Sent"
            value={automationStats.totalEmailsSent.toLocaleString()}
          />
        </div>
      </div>

      <div className="mb-4">
        <ChannelBlendPatternsCard patterns={patterns} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {summary.byCategory.length > 0 && (
          <HorizontalBarList
            title="Breakdown by Category"
            accent="bg-violet-500"
            rows={summary.byCategory.map((c) => ({ label: c.category, count: c.count }))}
          />
        )}

        {summary.byState.length > 0 && (
          <HorizontalBarList
            title="Leads by State"
            accent="bg-violet-500"
            rows={summary.byState.map((s) => ({ label: s.state, count: s.count }))}
          />
        )}

        {summary.byCarrier.length > 0 && (
          <DonutChart
            title="Leads by Carrier"
            description="Derived from the agent's email domain (e.g. @farmersagent.com → Farmers)."
            segments={summary.byCarrier.map((c) => ({ label: c.carrier, value: c.count }))}
          />
        )}
      </div>

      {automationStats.recentEvents.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-3xl bg-white p-4 shadow-sm">
          <h3 className="mb-3 font-heading text-sm font-semibold text-charcoal">
            Recent Follow-up Emails (Channel Blend → Keap Automation)
          </h3>
          <table className="w-full min-w-[320px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wide text-body-gray">
                <th className="py-1.5 pr-4">Contact Email</th>
                <th className="py-1.5 pr-4">Sent At</th>
              </tr>
            </thead>
            <tbody>
              {automationStats.recentEvents.slice(0, 5).map((e, i) => (
                <tr key={i} className="border-b border-black/5">
                  <td className="py-1.5 pr-4">{e.contactEmail ?? "—"}</td>
                  <td className="py-1.5 pr-4 text-body-gray">
                    {new Date(e.occurredAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const uploadTab = (
    <div>
      <div className="mb-4 flex justify-end">
        <UploadChannelBlendButton />
      </div>
      <ChannelBlendUploadHistory uploads={uploads} />
    </div>
  );

  const entriesTab = summary.recent.length > 0 && (
    <div className="overflow-x-auto rounded-3xl bg-white p-6 shadow-sm">
      <table className="w-full min-w-[560px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wide text-body-gray">
            <th className="py-2 pr-4">Category</th>
            <th className="py-2 pr-4">Lead</th>
            <th className="py-2 pr-4">State</th>
            <th className="py-2 pr-4">Details</th>
            <th className="py-2 pr-4">Actions</th>
          </tr>
        </thead>
        <tbody>
          {summary.recent.map((r) => (
            <DispositionRow key={r.id} row={r} />
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <SectionTabs
      accent="border-violet-500"
      tabs={[
        { label: "Overview", content: overviewTab },
        { label: "Upload", content: uploadTab },
        { label: "Recent Entries", content: entriesTab },
      ]}
    />
  );
}

function VipSubmissionsWidget({
  submissions,
  ownerOptions,
}: {
  submissions: Awaited<ReturnType<typeof getVipSubmissions>>;
  ownerOptions: string[];
}) {
  return <VipSubmissionsTable submissions={submissions} ownerOptions={ownerOptions} />;
}

// Keyed by the `source` value the booked-call webhook derives from each
// Bookings page's organizer mailbox (see sourceFromOrganizerEmail in
// /api/webhooks/booked-call) — WHICH page was used. A separate question
// from "how" (see HOW_BOOKED_LABELS below) — "unknown" covers calls
// booked before per-page tracking existed, where that's genuinely not
// knowable rather than a guess.
const WEBHOOK_SOURCE_LABELS: Record<string, string> = {
  email_marketing: "Email Marketing (15-minute HTQ Discovery)",
  email_marketing_call_in: "Email Marketing (Call-In)",
  email_inquiry: "Email Marketing (Email Request form)",
  happen_media: "Happen Media + HTQ",
  // "website" / "linkedin" are kept as fallback labels for any event whose
  // subject doesn't match either service name below (or predates the
  // Email Request / Call Request split) — every current Booking Link for
  // these two pages resolves to one of the two split buckets instead.
  website: "HTQ Website (other)",
  website_email_request: "HTQ Website (Email Request)",
  website_call_request: "HTQ Website (Call Request)",
  linkedin: "HTQ LinkedIn (other)",
  linkedin_email_request: "HTQ LinkedIn (Email Request)",
  linkedin_call_request: "HTQ LinkedIn (Call Request)",
  unknown: "Unknown (pre-source-tracking)",
};

// Keyed by `how_booked` — self-booked online vs. an agent called in on
// someone's behalf. Only meaningful for Email Marketing's two Booking
// Links (the regular page vs. its dedicated Call-In page); see
// howBookedFromSource in /api/webhooks/booked-call. Every other source
// (Website, LinkedIn, Happen Media) has no self-booked/call-in distinction
// at all, so it stays "unknown" for those — genuinely not applicable, not
// a parsing failure.
const HOW_BOOKED_LABELS: Record<string, string> = {
  self_booked: "Self-Booked",
  call_in: "Agent Call-In",
  unknown: "Unknown",
};

function BookedCallsSummary({
  rangeParam,
  channelBlendAppointmentsCount,
  webhookBookedCallsBySource,
  bookedCallsByHowBooked,
  bookedCallsByCarrier,
}: {
  rangeParam: string;
  channelBlendAppointmentsCount: number;
  webhookBookedCallsBySource: Awaited<ReturnType<typeof getWebhookBookedCallsBySource>>;
  bookedCallsByHowBooked: Awaited<ReturnType<typeof getBookedCallsByHowBooked>>;
  bookedCallsByCarrier: Awaited<ReturnType<typeof getBookedCallsByCarrier>>;
}) {
  const rangeLabel = rangeParam === "all" ? "all time" : `the last ${rangeParam} days`;
  const bookedCallsBySource = [
    { label: "Channel Blend", count: channelBlendAppointmentsCount },
    ...webhookBookedCallsBySource.map((r) => ({
      label: WEBHOOK_SOURCE_LABELS[r.source] ?? r.source,
      count: r.count,
    })),
  ];
  // The donut's own center already shows the total, so a separate KPI tile
  // with the same number was redundant — folded into the donut's
  // description line instead, alongside the one stat that isn't shown
  // anywhere else on this row (top carrier).
  const topCarrierNote =
    bookedCallsByCarrier.length > 0
      ? ` Top carrier: ${bookedCallsByCarrier[0].carrier} (${bookedCallsByCarrier[0].count.toLocaleString()}).`
      : "";
  return (
    <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
      <DonutChart
        title="Booked Calls by Source"
        description={`Which Bookings page (or Channel Blend) was used, in ${rangeLabel}.${topCarrierNote}`}
        segments={bookedCallsBySource.map((r) => ({ label: r.label, value: r.count }))}
      />
      <DonutChart
        title="How Did You Book?"
        description={`Self-booked online vs. an agent call-in, in ${rangeLabel} — tracked on every Bookings page, independent of which one was used.`}
        segments={bookedCallsByHowBooked.map((r) => ({
          label: HOW_BOOKED_LABELS[r.howBooked] ?? r.howBooked,
          value: r.count,
        }))}
      />
      <HorizontalBarList
        title="Booked Calls by Carrier"
        accent="bg-violet-500"
        rows={bookedCallsByCarrier.map((r) => ({ label: r.carrier, count: r.count }))}
      />
    </div>
  );
}

export default async function Home({
  searchParams,
}: PageProps<"/">) {
  const params = await searchParams;
  // Defaults to 30 days, not all-time — all-time dragged in stale/closed
  // items (e.g. finished Channel Blend campaigns) that are just noise once
  // they're done; "All time" is still one click away via RangeSelect.
  const rangeParam = typeof params.range === "string" ? params.range : "30";
  const arrangementParam =
    typeof params.arrangement === "string" ? params.arrangement : "overview";
  // Defaults to Published only — Sam's review flagged unpublished
  // automations as noise cluttering the list; "all" is still one click away.
  const keapStatusParam =
    typeof params.keapStatus === "string" ? params.keapStatus : "PUBLISHED";
  const wpStatusParam =
    typeof params.wpStatus === "string" ? params.wpStatus : "all";
  const eventsRangeParam =
    typeof params.eventsRange === "string" ? params.eventsRange : "30";
  const eventsFromParam =
    typeof params.eventsFrom === "string" ? params.eventsFrom : "";
  const eventsToParam =
    typeof params.eventsTo === "string" ? params.eventsTo : "";

  const eventsRange =
    eventsRangeParam === "custom" && eventsFromParam
      ? {
          since: new Date(eventsFromParam),
          until: eventsToParam ? new Date(eventsToParam) : undefined,
        }
      : (() => {
          const since = new Date();
          since.setDate(since.getDate() - Number(eventsRangeParam || "30"));
          return { since };
        })();

  const zendeskRangeParam =
    typeof params.zendeskRange === "string" ? params.zendeskRange : "30";
  const zendeskFromParam =
    typeof params.zendeskFrom === "string" ? params.zendeskFrom : "";
  const zendeskToParam =
    typeof params.zendeskTo === "string" ? params.zendeskTo : "";

  const zendeskRange =
    zendeskRangeParam === "custom" && zendeskFromParam
      ? {
          since: new Date(zendeskFromParam),
          until: zendeskToParam ? new Date(zendeskToParam) : undefined,
        }
      : (() => {
          const since = new Date();
          since.setDate(since.getDate() - Number(zendeskRangeParam || "30"));
          return { since };
        })();

  const zendeskGroupParam =
    typeof params.zendeskGroup === "string" ? params.zendeskGroup : "all";
  const zendeskAssigneeParam =
    typeof params.zendeskAssignee === "string" ? params.zendeskAssignee : "all";

  const justcallRangeParam =
    typeof params.justcallRange === "string" ? params.justcallRange : "30";
  const justcallFromParam =
    typeof params.justcallFrom === "string" ? params.justcallFrom : "";
  const justcallToParam =
    typeof params.justcallTo === "string" ? params.justcallTo : "";

  const justcallRange =
    justcallRangeParam === "all"
      ? undefined
      : justcallRangeParam === "custom" && justcallFromParam
      ? {
          since: new Date(justcallFromParam),
          until: justcallToParam ? new Date(justcallToParam) : undefined,
        }
      : (() => {
          const since = new Date();
          since.setDate(since.getDate() - Number(justcallRangeParam || "30"));
          return { since };
        })();

  const [
    allCampaigns,
    sourceSummary,
    carrierSummary,
    allKeapAutomations,
    dormantKeapAutomations,
    keapBroadcasts,
    vipSubmissions,
    channelBlendSummary,
    channelBlendAutomationStats,
    channelBlendUploads,
    channelBlendPatterns,
    zendeskSummary,
    zendeskFilterOptions,
    justCallSummary,
    zendeskTopicsSummary,
    allSourcesDigest,
    keapAutomationEvents,
    woodpeckerAiSummary,
    woodpeckerSentiment,
    rangeTotals,
    volumeTrend,
    webhookBookedCallsBySource,
    bookedCallsByHowBooked,
    channelBlendAppointmentsCount,
    bookedCallsByCarrier,
    csatMonthlyTrend,
    csatByAgent,
    archivedSectionKeys,
    dashboardViews,
    keapOwnerNames,
  ] = await Promise.all([
    getCampaignsWithStats(),
    getSourceSummary(),
    getCarrierSummary(),
    getKeapAutomations(),
    getDormantKeapAutomations(),
    getKeapBroadcasts(),
    getVipSubmissions(),
    getChannelBlendSummary(),
    getChannelBlendAutomationStats(),
    getChannelBlendUploads(),
    getChannelBlendCategoryPatterns(),
    getZendeskSummary(
      zendeskRange,
      zendeskGroupParam === "all" ? undefined : zendeskGroupParam,
      zendeskAssigneeParam === "all" ? undefined : zendeskAssigneeParam
    ),
    getZendeskFilterOptions(),
    getJustCallSummary(justcallRange),
    getZendeskTopicsSummary(),
    getAllSourcesDigest(),
    getKeapAutomationEventVolume(eventsRange),
    getWoodpeckerAiSummary(),
    getWoodpeckerSentiment(),
    rangeParam === "all" ? null : getDailyRangeTotals(Number(rangeParam)),
    getDailyVolumeTrend(rangeParam === "all" ? 30 : Number(rangeParam)),
    getWebhookBookedCallsBySource(rangeParam === "all" ? undefined : Number(rangeParam)),
    getBookedCallsByHowBooked(rangeParam === "all" ? undefined : Number(rangeParam)),
    getChannelBlendAppointmentsCount(rangeParam === "all" ? undefined : Number(rangeParam)),
    getBookedCallsByCarrier(rangeParam === "all" ? undefined : Number(rangeParam)),
    getZendeskCsatMonthlyTrend(),
    getZendeskCsatByAgent(),
    getArchivedSectionKeys(),
    getDashboardViews(),
    getKeapOwnerNames(),
  ]);

  const channelBlendArchived = archivedSectionKeys.includes("channel_blend");
  const channelBlendContent = (
    <ChannelBlendSection
      summary={channelBlendSummary}
      automationStats={channelBlendAutomationStats}
      uploads={channelBlendUploads}
      patterns={channelBlendPatterns}
    />
  );

  const wpStatusOptions = [...new Set(allCampaigns.map((c) => c.status).filter(Boolean))] as string[];
  const keapStatusOptions = [...new Set(allKeapAutomations.map((a) => a.status).filter(Boolean))] as string[];

  const campaigns =
    wpStatusParam === "all"
      ? allCampaigns
      : allCampaigns.filter((c) => c.status === wpStatusParam);
  const keapAutomations =
    keapStatusParam === "all"
      ? allKeapAutomations
      : allKeapAutomations.filter((a) => a.status === keapStatusParam);

  const showOverview = arrangementParam === "overview";
  const showMarketing = arrangementParam === "marketing";
  const showSupport = arrangementParam === "support";
  const customView = arrangementParam.startsWith("view-")
    ? dashboardViews.find((v) => `view-${v.id}` === arrangementParam) ?? null
    : null;

  // Renders one widget from the catalog (src/lib/dashboard-widgets.ts) for a
  // Custom View, reusing the exact components the normal tabs render — the
  // data for every widget is already fetched above regardless of which tab
  // is showing, so no extra fetching is needed here.
  function renderWidget(token: string) {
    const { id } = parseWidgetToken(token);
    switch (id) {
      case "overview.sourceMixDonut":
        return (
          <DonutChart
            title="Source Mix (Sent)"
            segments={sourceSummary.filter((r) => r.connected).map((r) => ({ label: r.label, value: r.sent }))}
          />
        );
      case "overview.byCarrier":
        return (
          <div>
            <h3 className="mb-3 font-heading text-base font-semibold text-charcoal">By Carrier</h3>
            <CarrierSummaryTable rows={carrierSummary} />
          </div>
        );
      case "overview.vipSubmissions":
        return <VipSubmissionsWidget submissions={vipSubmissions} ownerOptions={keapOwnerNames} />;
      case "overview.sourceSummaryTable":
        return <SourceSummaryTable rows={sourceSummary} />;
      case "overview.allSourcesDigest":
        return <AllSourcesDigestCard digest={allSourcesDigest} />;
      case "overview.bookedCalls":
        return (
          <BookedCallsSummary
            rangeParam={rangeParam}
            channelBlendAppointmentsCount={channelBlendAppointmentsCount}
            webhookBookedCallsBySource={webhookBookedCallsBySource}
            bookedCallsByHowBooked={bookedCallsByHowBooked}
            bookedCallsByCarrier={bookedCallsByCarrier}
          />
        );
      case "marketing.keapBroadcastsLog":
        return <KeapBroadcastsTable broadcasts={keapBroadcasts} />;
      case "marketing.channelBlendPatterns":
        return <ChannelBlendPatternsCard patterns={channelBlendPatterns} />;
      case "support.zendeskCsatTrend":
        return <CsatMonthlyTrendChart points={csatMonthlyTrend} year={new Date().getFullYear()} />;
      case "support.zendeskCsatByAgent":
        return <CsatByAgentTable rows={csatByAgent} />;
      default:
        return null;
    }
  }

  return (
    <div className="flex-1 bg-mist">
      <DashboardHeader active="client" />

      <div className="mx-auto max-w-screen-2xl px-6 py-10 sm:px-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Suspense fallback={null}>
            <ArrangementTabs views={dashboardViews.map((v) => ({ id: v.id, name: v.name }))} />
          </Suspense>
          <div className="flex flex-wrap items-center gap-3">
            <Suspense fallback={null}>
              <DashboardViewsManager views={dashboardViews} activeViewId={customView?.id ?? null} />
            </Suspense>
            <Link
              href="/broadcast-drafts"
              className="rounded-full border border-black/10 bg-white px-5 py-2.5 text-sm font-semibold text-charcoal shadow-sm transition-colors hover:bg-charcoal/5"
            >
              Marketing Schedule
            </Link>
          </div>
        </div>

        <main className="min-w-0">
          {customView && (
            <DashboardViewDragList viewId={customView.id} initialOrder={customView.widgetIds}>
              {customView.widgetIds.map((id) => (
                <div key={id}>{renderWidget(id)}</div>
              ))}
            </DashboardViewDragList>
          )}
          {showOverview && (
            <>
              <JumpNav
                items={[
                  { id: "overview-all-sources", label: "All Sources", dot: "bg-charcoal" },
                  { id: "overview-carrier", label: "By Carrier", dot: "bg-charcoal" },
                  { id: "overview-vip", label: "VIP Submissions", dot: "bg-charcoal" },
                ]}
              />
              <SectionBlock id="overview-all-sources" title="All Sources — Overview" accent="border-charcoal">
                {(() => {
                  const connectedSources = sourceSummary.filter((r) => r.connected);
                  const totalOutflow = connectedSources.reduce((sum, r) => sum + r.sent, 0);
                  return (
                    <div className="mb-4 rounded-3xl border-l-4 border-brand-green bg-white p-6 shadow-sm">
                      <Metric label="Total Email Outflow" value={totalOutflow.toLocaleString()} />
                      <p className="mt-2 text-xs text-body-gray">
                        {connectedSources.map((r) => `${r.label.split(" (")[0]}: ${r.sent.toLocaleString()}`).join(" · ")}
                      </p>
                    </div>
                  );
                })()}
                <div className="mb-4 flex justify-end">
                  <Suspense fallback={null}>
                    <RangeSelect />
                  </Suspense>
                </div>
                <BookedCallsSummary
                  rangeParam={rangeParam}
                  channelBlendAppointmentsCount={channelBlendAppointmentsCount}
                  webhookBookedCallsBySource={webhookBookedCallsBySource}
                  bookedCallsByHowBooked={bookedCallsByHowBooked}
                  bookedCallsByCarrier={bookedCallsByCarrier}
                />
                <AllSourcesDigestCard digest={allSourcesDigest} />
                <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <DonutChart
                    title="Source Mix (Sent)"
                    segments={sourceSummary
                      .filter((r) => r.connected)
                      .map((r) => ({ label: r.label, value: r.sent }))}
                  />
                  {/* By Carrier lives here instead of the Woodpecker daily
                      trend chart — that chart is empty until a Woodpecker
                      domain CSV with daily figures is imported, which rarely
                      happens, so this slot was dead space most of the time. */}
                  <div id="overview-carrier">
                    <h3 className="mb-3 font-heading text-base font-semibold text-charcoal">By Carrier</h3>
                    <CarrierSummaryTable rows={carrierSummary} />
                  </div>
                </div>
                <SourceSummaryTable rows={sourceSummary} />
              </SectionBlock>

              <SectionBlock id="overview-vip" title="VIP Form Submissions" accent="border-charcoal">
                <VipSubmissionsWidget submissions={vipSubmissions} ownerOptions={keapOwnerNames} />
              </SectionBlock>
            </>
          )}

          {showMarketing && (
            <>
              <JumpNav
                items={[
                  { id: "marketing-keap-automations", label: "Keap Automations", dot: "bg-amber-500" },
                  { id: "marketing-keap-broadcasts", label: "Keap Broadcasts", dot: "bg-sky-500" },
                  ...(channelBlendArchived
                    ? []
                    : [{ id: "marketing-channel-blend", label: "Channel Blend", dot: "bg-violet-500" }]),
                  { id: "marketing-woodpecker", label: "Woodpecker", dot: "bg-brand-green" },
                ]}
              />
              <GroupDivider label="Automated Performance" />

              <SectionBlock id="marketing-keap-automations" title="Keap Automations" accent="border-amber-500">
                <SectionTabs
                  accent="border-amber-500"
                  tabs={[
                    {
                      label: "Performance",
                      content: (
                        <div>
                          {keapStatusOptions.length > 0 && (
                            <div className="mb-4 flex justify-end">
                              <Suspense fallback={null}>
                                <StatusFilter
                                  paramName="keapStatus"
                                  options={keapStatusOptions}
                                  label="Status"
                                  defaultValue="PUBLISHED"
                                />
                              </Suspense>
                            </div>
                          )}
                          {keapAutomations.length > 0 && (
                            <div className="mb-4">
                              <VerticalBarChart
                                title="Active Contacts by Automation"
                                description="By active contacts currently in the automation. Automations with none active aren't shown."
                                accent="bg-amber-500"
                                rows={keapAutomations
                                  .filter((a) => a.activeContacts > 0)
                                  .sort((a, b) => b.activeContacts - a.activeContacts)
                                  .map((a) => ({ label: a.name, count: a.activeContacts }))}
                              />
                            </div>
                          )}
                          <KeapAutomationsList automations={keapAutomations} />
                          {dormantKeapAutomations.length > 0 && (
                            <div className="mt-4 rounded-3xl bg-white p-4 shadow-sm">
                              <Collapsible
                                label={`${dormantKeapAutomations.length} dormant automation${
                                  dormantKeapAutomations.length === 1 ? "" : "s"
                                } (0 active contacts the whole time we've tracked)`}
                              >
                                <ul className="flex flex-col gap-1.5 text-sm">
                                  {dormantKeapAutomations.map((a) => (
                                    <li key={a.name} className="flex items-center justify-between gap-3">
                                      <span className="text-charcoal">{a.name}</span>
                                      <span className="whitespace-nowrap text-xs text-body-gray">
                                        0 for {a.daysTracked}d tracked
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </Collapsible>
                            </div>
                          )}
                        </div>
                      ),
                    },
                    {
                      label: "Technical / Events",
                      content: <KeapAutomationEventVolumeTable events={keapAutomationEvents} />,
                    },
                  ]}
                />
              </SectionBlock>

              <GroupDivider label="Manually Logged" />

              <SectionBlock id="marketing-keap-broadcasts" title="Keap Broadcasts" accent="border-sky-500">
                <KeapBroadcastsList broadcasts={keapBroadcasts} />
              </SectionBlock>

              {!channelBlendArchived && (
                <SectionBlock
                  id="marketing-channel-blend"
                  title="Channel Blend"
                  accent="border-violet-500"
                  actions={<SectionArchiveButton sectionKey="channel_blend" label="Channel Blend" archived={false} />}
                >
                  {channelBlendContent}
                </SectionBlock>
              )}

              <GroupDivider label="Automated Performance" />

              <SectionBlock
                id="marketing-woodpecker"
                title={
                  rangeTotals
                    ? `Woodpecker Campaigns (last ${rangeParam} days)`
                    : "Woodpecker Campaigns"
                }
                accent="border-brand-green"
              >
                <SectionTabs
                accent="border-brand-green"
                tabs={[
                  {
                    label: "Overview",
                    content: (
                      <div>
                        <ExecutiveSummaryCard summary={woodpeckerAiSummary} />
                        <SentimentBreakdown sentiment={woodpeckerSentiment} />
                      </div>
                    ),
                  },
                  {
                    label: "Campaigns",
                    content: (
                      <div>
                        <div className="mb-4 flex flex-wrap justify-end gap-3">
                          {wpStatusOptions.length > 0 && (
                            <Suspense fallback={null}>
                              <StatusFilter
                                paramName="wpStatus"
                                options={wpStatusOptions}
                                label="Status"
                              />
                            </Suspense>
                          )}
                          <Suspense fallback={null}>
                            <RangeSelect />
                          </Suspense>
                        </div>
                        {campaigns.length === 0 ? (
                          <p className="text-body-gray">
                            No campaigns yet — run the import scripts to load
                            Woodpecker data.
                          </p>
                        ) : (
                          <div className="flex flex-col gap-3">
                            {campaigns.map((c) => {
                    const rangeStats = rangeTotals?.get(c.id);
                    const sent = rangeStats ? rangeStats.sent : c.stats?.sent ?? 0;
                    const delivered = rangeStats
                      ? rangeStats.delivered
                      : c.stats?.delivered ?? 0;
                    const opened = rangeStats
                      ? rangeStats.opened
                      : c.stats?.opened ?? 0;
                    const openRate = rangeStats
                      ? pct(opened, delivered)
                      : c.stats?.opened_rate != null
                      ? `${c.stats.opened_rate}%`
                      : "—";

                    return (
                      <div
                        key={c.id}
                        className="rounded-3xl border-l-4 border-brand-green bg-white p-4 shadow-sm"
                      >
                        <div className="mb-3 flex flex-wrap items-center gap-3">
                          <h3 className="font-heading text-base font-semibold text-charcoal">
                            {c.name}
                          </h3>
                          <StatusPill status={c.status} />
                          <CarrierEditor campaignId={c.id} carrier={c.carrier} />
                        </div>

                        <div className="flex flex-wrap gap-x-8 gap-y-2">
                          <Metric size="sm" label="Sent" value={sent.toLocaleString()} />
                          <div title={OPEN_RATE_CAVEAT}>
                            <Metric size="sm" label="Open rate*" value={openRate} />
                          </div>
                          <Metric
                            size="sm"
                            label="Clicked"
                            value={
                              rangeStats
                                ? "—"
                                : (c.stats?.clicked ?? 0).toLocaleString()
                            }
                          />
                          <Metric
                            size="sm"
                            label="Delivered"
                            value={delivered.toLocaleString()}
                          />
                          <Metric
                            size="sm"
                            label="Bounce rate"
                            value={
                              rangeStats
                                ? "—"
                                : c.stats?.bounce_rate != null
                                ? `${c.stats.bounce_rate}%`
                                : "—"
                            }
                          />
                          {rangeStats ? (
                            <Metric size="sm" label="Responded" value="—" />
                          ) : (
                            <div className="flex flex-col">
                              <span className="flex items-center gap-2 text-sm font-bold text-charcoal font-heading">
                                <span className="text-status-positive">
                                  {(c.stats?.interested_yes ?? 0).toLocaleString()}
                                </span>
                                <span className="text-status-warning">
                                  {(c.stats?.interested_maybe ?? 0).toLocaleString()}
                                </span>
                                <span className="text-status-negative">
                                  {(c.stats?.interested_no ?? 0).toLocaleString()}
                                </span>
                              </span>
                              <span className="text-xs uppercase tracking-wide text-body-gray">
                                Pos / Neu / Neg
                              </span>
                            </div>
                          )}
                        </div>

                        {c.stats && !rangeStats && (
                          <p className="mt-2 text-xs text-body-gray">
                            Last pulled{" "}
                            {new Date(c.stats.pulled_at).toLocaleDateString("en-US")}
                          </p>
                        )}

                                  {!rangeStats && <CampaignStepBreakdown steps={c.steps} />}
                                  <CampaignEmailContent emailCopy={c.emailCopy} />
                                  <CampaignProspectsPanel campaignId={c.id} />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ),
                  },
                ]}
              />
            </SectionBlock>

              {channelBlendArchived && (
                <details className="mb-10 rounded-3xl bg-white p-4 shadow-sm">
                  <summary className="cursor-pointer text-sm font-semibold text-body-gray">
                    Archived (1)
                  </summary>
                  <div className="mt-4">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <h3 className="font-heading text-lg font-semibold text-charcoal">Channel Blend</h3>
                      <SectionArchiveButton sectionKey="channel_blend" label="Channel Blend" archived />
                    </div>
                    {channelBlendContent}
                  </div>
                </details>
              )}
            </>
          )}

          {showSupport && (
            <>
              <JumpNav
                items={[
                  { id: "support-zendesk", label: "Zendesk", dot: "bg-teal-500" },
                  { id: "support-justcall", label: "JustCall", dot: "bg-sky-500" },
                ]}
              />
              <SectionBlock id="support-zendesk" title="Zendesk" accent="border-teal-500">
                <ZendeskSection
                  summary={zendeskSummary}
                  topicsSummary={zendeskTopicsSummary}
                  groupOptions={zendeskFilterOptions.groups}
                  assigneeOptions={zendeskFilterOptions.assignees}
                  csatMonthlyTrend={csatMonthlyTrend}
                  csatMonthlyTrendYear={new Date().getFullYear()}
                  csatByAgent={csatByAgent}
                />
              </SectionBlock>

              <SectionBlock id="support-justcall" title="JustCall" accent="border-sky-500">
                <JustCallSection summary={justCallSummary} />
              </SectionBlock>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
