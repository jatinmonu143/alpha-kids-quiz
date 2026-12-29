import { track } from "@vercel/analytics";

function normalizeProperties(properties = {}) {
  return Object.fromEntries(
    Object.entries(properties).filter(([, value]) => value !== undefined)
  );
}

export function trackClientEvent(name, properties = {}) {
  if (process.env.NEXT_PUBLIC_ENABLE_ANALYTICS !== "true" || !name) return;

  try {
    track(name, normalizeProperties(properties));
  } catch (_) {}
}
