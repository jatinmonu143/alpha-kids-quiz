import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import { operationsSummary } from "@/lib/monitoring";

export const metadata = { title: "Service monitoring | AlphaKidsQuiz" };

export default async function MonitoringPage() {
  if (!await isAdminRequest()) redirect("/admin/login");
  const summary = await operationsSummary();
  return (
    <div className="grid gap-5 text-white">
      <h1 className="text-3xl font-extrabold">Service monitoring</h1>
      <p>{summary.environment} · {summary.from} – {summary.through} UTC · {summary.limiter} rate limits · App reporting {summary.enabled ? "enabled" : "off"}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {summary.stats.map(([name, count]) => (
          <div key={name} className="rounded-2xl bg-white/95 p-4 text-slate-900 shadow-sm">
            <div className="text-sm font-bold">{name}</div>
            <div className="mt-2 text-3xl font-black">{count}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-2 rounded-xl bg-white/20 p-4">
        <h2 className="text-xl font-bold">Reports by source</h2>
        <p className="text-sm">App reports group repeated errors from one session. Counts are anonymous and may include unverified reports.</p>
        {!summary.events.length && <p>No events recorded this week.</p>}
        {summary.events.map(({ event, platform, area, count }) => (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-white/90 p-3 text-slate-900" key={[event,platform,area].join("-")}>
            <div><div className="font-bold">{event.replaceAll("_", " ")}</div>{platform} · {area}</div>
            <strong>{count}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
