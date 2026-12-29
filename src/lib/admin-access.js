import { roleFromEntries } from "@/lib/auth";

// Match the same email-before-domain precedence used at Google sign-in.
export function registrationAccess(entries) {
  const groups = new Map();
  for (const entry of entries) {
    if (!entry.active) continue;
    const key = entry.kind + ":" + entry.value;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  return ({ email }) => {
    const normalized = email.trim().toLowerCase();
    return roleFromEntries(groups.get("email:" + normalized) ??
      groups.get("domain:" + normalized.split("@")[1]));
  };
}
