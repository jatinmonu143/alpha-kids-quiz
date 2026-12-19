import { track } from "@vercel/analytics/server";

function normalizeProperties(properties = {}) {
  return Object.fromEntries(
    Object.entries(properties).filter(([, value]) => value !== undefined)
  );
}

export async function trackServerEvent(name, properties = {}) {
  if (!name) return;

  try {
    await track(name, normalizeProperties(properties));
  } catch (_) {}
}
