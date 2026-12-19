import assert from "node:assert/strict";
import test from "node:test";
import { generateJsonArrayWithAI } from "../src/lib/ai.js";

const gemma = "google/gemma-4-26b-a4b-it:free";

function mockOpenRouter(t, ...responses) {
  t.mock.property(process, "env", { AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: "test" });
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_, init) => {
    requests.push(JSON.parse(init.body));
    return responses.shift();
  });
  return requests;
}

const success = () => Response.json({ choices: [{ message: { content: "[]" } }] });
const failure = (status, message) => Response.json({ error: { code: status, message } }, { status });

test("uses the documented default without an OpenRouter model override", async (t) => {
  const requests = mockOpenRouter(t, success());
  await generateJsonArrayWithAI({ prompt: "Create questions" });
  assert.equal(requests[0].model, gemma);
  assert.equal(requests[0].temperature, 0.7);
});

test("does not switch to a paid model when free Gemma is unavailable", async (t) => {
  const requests = mockOpenRouter(t, failure(404, "No endpoints found"), success());
  process.env.OPENROUTER_MODEL = gemma;
  await assert.rejects(generateJsonArrayWithAI({ prompt: "Create questions" }), /No endpoints/);
  assert.deepEqual(requests.map((r) => r.model), [gemma]);
});

for (const message of [
  "openai/gpt-4.5-preview is no longer available on OpenRouter: no provider serves this model anymore.",
  "No endpoints found for this model",
]) {
  test(`retries on a model 404: ${message}`, async (t) => {
    const requests = mockOpenRouter(t, failure(404, message), success());
    process.env.OPENROUTER_MODEL = "openai/gpt-4.5-preview";
    const result = await generateJsonArrayWithAI({ prompt: "Create questions" });
    assert.equal(result.text, "[]");
    assert.deepEqual(requests.map((r) => r.model), ["openai/gpt-4.5-preview", gemma]);
    assert.deepEqual(requests[1].messages, requests[0].messages);
  });
}

test("does not mask unrelated errors for an explicit model", async (t) => {
  const requests = mockOpenRouter(t,
    failure(404, "Unknown API path"),
    failure(401, "Unauthorized")
  );
  const options = { prompt: "Create questions", model: "openai/gpt-5.4" };
  await assert.rejects(generateJsonArrayWithAI(options), /Unknown API path/);
  await assert.rejects(generateJsonArrayWithAI(options), /Unauthorized/);
  assert.deepEqual(requests.map((r) => r.model), [options.model, options.model]);
  assert.equal("temperature" in requests[0], false);
});
