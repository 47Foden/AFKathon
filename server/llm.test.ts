import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createRetryingLlmClient, LlmError, type RawLlmCaller } from "./llm";

const TestSchema = z.object({
  ok: z.boolean(),
  count: z.number().int(),
});

describe("createRetryingLlmClient", () => {
  it("parses valid JSON matching schema on first try", async () => {
    const caller: RawLlmCaller = {
      generateText: vi.fn(async () => JSON.stringify({ ok: true, count: 3 })),
    };
    const client = createRetryingLlmClient(caller, { timeoutMs: 200 });

    const res = await client.generateJson("test prompt", TestSchema);
    expect(res).toEqual({ ok: true, count: 3 });
    expect(caller.generateText).toHaveBeenCalledTimes(1);
  });

  it("strips markdown json fences before parsing", async () => {
    const caller: RawLlmCaller = {
      generateText: vi.fn(async () => '```json\n{"ok": true, "count": 1}\n```'),
    };
    const client = createRetryingLlmClient(caller, { timeoutMs: 200 });

    const res = await client.generateJson("test prompt", TestSchema);
    expect(res).toEqual({ ok: true, count: 1 });
  });

  it("retries once on schema validation failure and succeeds on second try", async () => {
    const generateText = vi
      .fn<RawLlmCaller["generateText"]>()
      .mockResolvedValueOnce(JSON.stringify({ ok: "not-boolean", count: 1 }))
      .mockResolvedValueOnce(JSON.stringify({ ok: false, count: 2 }));

    const client = createRetryingLlmClient({ generateText }, { timeoutMs: 200 });
    const res = await client.generateJson("test prompt", TestSchema);

    expect(res).toEqual({ ok: false, count: 2 });
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("throws LlmError(LLM_BAD_OUTPUT) after retry also fails schema validation", async () => {
    const generateText = vi
      .fn<RawLlmCaller["generateText"]>()
      .mockResolvedValueOnce("not valid json")
      .mockResolvedValueOnce(JSON.stringify({ ok: true }));

    const client = createRetryingLlmClient({ generateText }, { timeoutMs: 200 });

    await expect(client.generateJson("test prompt", TestSchema)).rejects.toMatchObject({
      name: "LlmError",
      code: "LLM_BAD_OUTPUT",
    });
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("retries once on timeout and succeeds if retry finishes in time", async () => {
    const generateText = vi
      .fn<RawLlmCaller["generateText"]>()
      .mockImplementationOnce(
        (_prompt, signal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener("abort", () => {
              const err = new Error("aborted");
              err.name = "AbortError";
              reject(err);
            });
          }),
      )
      .mockResolvedValueOnce(JSON.stringify({ ok: true, count: 5 }));

    const client = createRetryingLlmClient({ generateText }, { timeoutMs: 30 });
    const res = await client.generateJson("test prompt", TestSchema);

    expect(res).toEqual({ ok: true, count: 5 });
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("throws LlmError(LLM_TIMEOUT) when both attempts time out", async () => {
    const generateText = vi.fn<RawLlmCaller["generateText"]>().mockImplementation(
      () => new Promise(() => {}), // never resolves
    );

    const client = createRetryingLlmClient({ generateText }, { timeoutMs: 25 });

    await expect(client.generateJson("test prompt", TestSchema)).rejects.toBeInstanceOf(LlmError);
    await expect(client.generateJson("test prompt", TestSchema)).rejects.toMatchObject({
      code: "LLM_TIMEOUT",
    });
    expect(generateText).toHaveBeenCalledTimes(4); // 2 calls x 2 attempts each
  });
});
