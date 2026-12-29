// Handle uncaught Next.js failures without logging a request URL, header,
// error message, request body or stack trace.
export async function onRequestError(_error, _request, context) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { countEvent } = await import("./lib/monitoring");
  const area = context.routePath?.match(/^\/(?:api\/)?(admin|auth|educator|tests|quiz|questions)(?:\/|$)/)?.[1];
  await countEvent("server_error", area || "other");
}
