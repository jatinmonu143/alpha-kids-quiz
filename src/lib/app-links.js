const bundle = "com.alphakidsquiz.mobile";

export function androidLinks(value) {
  const fingerprints = [...new Set((value || "").split(",").map(s => s.trim().toUpperCase()).filter(Boolean))];
  if (!fingerprints.length || fingerprints.some(s => !/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(s))) return [];
  return [{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: bundle, sha256_cert_fingerprints: fingerprints },
  }];
}

export function appleLinks(prefix) {
  const id = prefix?.trim();
  const details = /^[A-Z0-9]{10}$/.test(id || "") ? [{
    appIDs: [id + "." + bundle],
    components: ["/test", "/test/????????", "/questions", "/questions/*", "/leaderboard"].map(path => ({ "/": path })),
  }] : [];
  return { applinks: { details } };
}
