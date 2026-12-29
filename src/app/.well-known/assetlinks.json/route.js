import { androidLinks } from "@/lib/app-links";

export const dynamic = "force-dynamic";
export function GET() {
  const links = androidLinks(process.env.ANDROID_APP_LINK_SHA256);
  return Response.json(links, { headers: { "Cache-Control": links.length ? "public, max-age=300" : "no-store" } });
}
