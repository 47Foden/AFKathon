import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  createGeminiLlmClient,
  DEFAULT_LLM_MODEL,
  describeApiFailure,
  isModelUnavailable,
  modelCandidates,
  type GenerateFn,
} from "./llm";

const Schema = z.object({ ok: z.boolean() });
const KEY = "test-key-should-never-be-logged";
const PROMPT = "이력: PRIVATE-프롬프트-마커";

/** @google/genai ApiError 모양을 흉내 낸다 */
function apiError(status: number, reason: string, message = "model is no longer available"): Error {
  const err = new Error(JSON.stringify({ error: { code: status, message, status: reason } }));
  return Object.assign(err, { name: "ApiError", status });
}

function makeClient(generate: GenerateFn, model?: string) {
  const lines: string[] = [];
  const client = createGeminiLlmClient({
    apiKey: KEY,
    model,
    generate,
    timeoutMs: 200,
    log: (l) => lines.push(l),
  });
  return { client, lines };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("modelCandidates", () => {
  it("puts the configured model first, then the defaults, without duplicates", () => {
    expect(modelCandidates("gemini-2.5-flash")).toEqual([
      "gemini-2.5-flash",
      DEFAULT_LLM_MODEL,
      "gemini-3.1-flash-lite",
    ]);
    expect(modelCandidates(DEFAULT_LLM_MODEL)).toEqual([DEFAULT_LLM_MODEL, "gemini-3.1-flash-lite"]);
    expect(modelCandidates(undefined)[0]).toBe(DEFAULT_LLM_MODEL);
    expect(modelCandidates("  ")[0]).toBe(DEFAULT_LLM_MODEL);
  });
});

describe("isModelUnavailable / describeApiFailure", () => {
  it("detects 404 NOT_FOUND model errors only", () => {
    expect(isModelUnavailable(apiError(404, "NOT_FOUND"))).toBe(true);
    expect(isModelUnavailable(apiError(403, "PERMISSION_DENIED"))).toBe(false);
    expect(isModelUnavailable(apiError(429, "RESOURCE_EXHAUSTED", "quota exceeded"))).toBe(false);
    expect(isModelUnavailable(new Error("network down"))).toBe(false);
    expect(
      isModelUnavailable(apiError(400, "INVALID_ARGUMENT", "model is not supported for generateContent")),
    ).toBe(true);
    expect(describeApiFailure(apiError(429, "RESOURCE_EXHAUSTED"))).toEqual({
      status: 429,
      reason: "RESOURCE_EXHAUSTED",
    });
  });
});

describe("createGeminiLlmClient model fallback", () => {
  it("switches to the default model when LLM_MODEL is unavailable, without spending the retry", async () => {
    const generate = vi.fn<GenerateFn>(async (model) => {
      if (model === "gemini-2.5-flash") throw apiError(404, "NOT_FOUND");
      return JSON.stringify({ ok: true });
    });
    const { client, lines } = makeClient(generate, "gemini-2.5-flash");

    await expect(client.generateJson(PROMPT, Schema)).resolves.toEqual({ ok: true });

    expect(generate.mock.calls.map((c) => c[0])).toEqual(["gemini-2.5-flash", DEFAULT_LLM_MODEL]);
    expect(lines.join("\n")).toContain(`gemini-2.5-flash 사용 불가(HTTP 404 NOT_FOUND) → ${DEFAULT_LLM_MODEL}`);
  });

  it("reads LLM_MODEL from the environment and keeps using the fallback afterwards", async () => {
    vi.stubEnv("LLM_MODEL", "gemini-blocked");
    const generate = vi.fn<GenerateFn>(async (model) => {
      if (model === "gemini-blocked") throw apiError(404, "NOT_FOUND");
      return JSON.stringify({ ok: true });
    });
    const { client } = makeClient(generate);

    await client.generateJson(PROMPT, Schema);
    await client.generateJson(PROMPT, Schema);

    expect(generate.mock.calls.map((c) => c[0])).toEqual([
      "gemini-blocked",
      DEFAULT_LLM_MODEL,
      DEFAULT_LLM_MODEL,
    ]);
  });

  it("uses an available configured model as is", async () => {
    const generate = vi.fn<GenerateFn>(async () => JSON.stringify({ ok: true }));
    const { client, lines } = makeClient(generate, "gemini-3.8-flash");

    await client.generateJson(PROMPT, Schema);

    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate.mock.calls[0][0]).toBe("gemini-3.8-flash");
    expect(lines).toEqual([]);
  });

  it("walks through every fallback model and fails with LLM_BAD_OUTPUT if all are unavailable", async () => {
    const generate = vi.fn<GenerateFn>(async () => {
      throw apiError(404, "NOT_FOUND");
    });
    const { client } = makeClient(generate, "gemini-2.5-flash");

    await expect(client.generateJson(PROMPT, Schema)).rejects.toMatchObject({
      name: "LlmError",
      code: "LLM_BAD_OUTPUT",
    });
    expect(new Set(generate.mock.calls.map((c) => c[0]))).toEqual(
      new Set(["gemini-2.5-flash", DEFAULT_LLM_MODEL, "gemini-3.1-flash-lite"]),
    );
  });

  it("does not switch models on key/permission errors and logs only status, never key or prompt", async () => {
    const generate = vi.fn<GenerateFn>(async () => {
      throw apiError(403, "PERMISSION_DENIED");
    });
    const { client, lines } = makeClient(generate, DEFAULT_LLM_MODEL);

    await expect(client.generateJson(PROMPT, Schema)).rejects.toMatchObject({ code: "LLM_BAD_OUTPUT" });

    expect(generate.mock.calls.every((c) => c[0] === DEFAULT_LLM_MODEL)).toBe(true);
    expect(generate).toHaveBeenCalledTimes(2); // 기존 1회 재시도
    const logged = lines.join("\n");
    expect(logged).toContain("HTTP 403 PERMISSION_DENIED");
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain("PRIVATE");
    expect(logged).not.toContain("no longer available");
  });

  it("passes the API key to the generate function", async () => {
    const generate = vi.fn<GenerateFn>(async () => JSON.stringify({ ok: true }));
    const { client } = makeClient(generate);

    await client.generateJson(PROMPT, Schema);

    expect(generate.mock.calls[0][3]).toBe(KEY);
    expect(generate.mock.calls[0][1]).toBe(PROMPT);
  });
});
