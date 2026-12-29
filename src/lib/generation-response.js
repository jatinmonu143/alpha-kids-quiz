// A gateway can replace the API response with HTML, even with a 200 status.
// Never report success or navigate to a new test without a confirmed result.
export async function generationResponse(response, kind = "questions") {
  const data = await response.json().catch(() => null);
  if (!response.ok && typeof data?.error === "string" && data.error) {
    throw new Error(data.error);
  }
  const creating = kind === "test";
  const valid = creating
    ? typeof data?.id === "string" && data.id && /^\d{8}$/.test(data.accessCode)
    : Number.isInteger(data?.created) && data.created > 0;
  if (!response.ok || data?.ok !== true || !valid) {
    const action = creating ? "test creation" : "generation";
    throw new Error("Could not confirm " + action + ". Refresh before trying again.");
  }
  return data;
}
