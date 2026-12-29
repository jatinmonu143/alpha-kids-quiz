import { countEvent, validReport } from "@/lib/monitoring";

const empty = (status) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req) {
  if (process.env.ENABLE_CRASH_REPORTS !== "true") return empty(404);
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return empty(415);
  if (!req.body || Number(req.headers.get("content-length")) > 256) return empty(413);
  let report;
  try {
    const reader = req.body.getReader();
    const bytes = new Uint8Array(256);
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > bytes.length) {
        await reader.cancel();
        return empty(413);
      }
      bytes.set(value, length);
      length += value.length;
    }
    report = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length)));
  } catch {
    return empty(400);
  }
  if (!validReport(report)) return empty(400);
  const stored = await countEvent(report.event, report.area, report.platform);
  return empty(stored ? 204 : 503);
}
