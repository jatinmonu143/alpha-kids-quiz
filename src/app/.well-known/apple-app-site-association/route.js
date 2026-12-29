import { appleLinks } from "@/lib/app-links";

export const dynamic = "force-dynamic";
export function GET() {
  const links = appleLinks(process.env.APPLE_APP_ID_PREFIX);
  return Response.json(links, { headers: { "Cache-Control": links.applinks.details.length ? "public, max-age=300" : "no-store" } });
}
