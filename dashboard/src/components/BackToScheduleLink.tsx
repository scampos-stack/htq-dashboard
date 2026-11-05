"use client";

import { useRouter } from "next/navigation";

// A plain href="/broadcast-drafts" always lands on the unfiltered list,
// dropping whatever status/channel filter was active — router.back() is
// real history navigation, so it restores the exact prior URL (filters and
// all), same as the browser's own back button. Falls back to a fresh
// navigation if there's no history to go back to (e.g. opened directly).
export function BackToScheduleLink() {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push("/broadcast-drafts");
      }}
      className="mb-4 inline-block text-sm font-semibold text-body-gray hover:text-charcoal"
    >
      ← Back to Broadcast Schedule
    </button>
  );
}
