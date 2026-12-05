import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { badRequest, HttpError, internalError, toApiError } from "./errors";
import { LlmError } from "./llm";
import {
  createFakeBuildRoadmap,
  createFakeLlm,
  createPassThroughValidators,
  makeSampleData,
  TEST_CATALOG,
} from "./test-helpers";

const HANGUL = /[가-힣]/;

function expectApiError(body: unknown, code: string) {
  expect(body).toEqual({ error: { code, message: expect.stringMatching(HANGUL) } });
}

describe("toApiError", () => {
  it("keeps HttpError code, status and message", () => {
    expect(toApiError(badRequest("잘못된 요청"))).toEqual({
      status: 400,
      body: { error: { code: "BAD_REQUEST", message: "잘못된 요청" } },
    });
    expect(toApiError(internalError()).status).toBe(500);
    expect(toApiError(new HttpError("BAD_REQUEST", "없음", 404)).status).toBe(404);
  });

  it("maps LlmError codes to 504 / 502 with Korean messages", () => {
    const timeout = toApiError(new LlmError("LLM_TIMEOUT"));
    expect(timeout.status).toBe(504);
    expectApiError(timeout.body, "LLM_TIMEOUT");

    const bad = toApiError(new LlmError("LLM_BAD_OUTPUT", "LLM_API_KEY가 설정되지 않았습니다."));
    expect(bad.status).toBe(502);
    expectApiError(bad.body, "LLM_BAD_OUTPUT");
    expect(bad.body.error.message).not.toContain("LLM_API_KEY");
  });

  it("maps 4xx framework errors to BAD_REQUEST", () => {
    const parse = toApiError(Object.assign(new SyntaxError("x"), { status: 400, type: "entity.parse.failed" }));
    expect(parse.status).toBe(400);
    expect(parse.body.error.message).toContain("JSON");

    const large = toApiError({ statusCode: 413, type: "entity.too.large" });
    expect(large.status).toBe(413);
    expect(large.body.error.code).toBe("BAD_REQUEST");
  });

  it("hides the message of unknown errors", () => {
    for (const err of [new Error("secret resume text"), "string error", null, undefined, { status: 503 }]) {
      const result = toApiError(err);
      expect(result.status).toBe(500);
      expectApiError(result.body, "INTERNAL");
      expect(JSON.stringify(result.body)).not.toContain("secret");
    }
  });
});

describe("unified error responses", () => {
  const app = createApp({
    llm: createFakeLlm([]),
    validators: createPassThroughValidators(),
    roadmap: createFakeBuildRoadmap(),
    catalog: TEST_CATALOG,
    sample: makeSampleData(),
  });

  it.each(["/api/analyze", "/api/plan", "/api/roadmap"])(
    "%s rejects malformed JSON with 400 BAD_REQUEST",
    async (path) => {
      const res = await request(app)
        .post(path)
        .set("Content-Type", "application/json")
        .send('{"jds": ["공고"], "resume": ');

      expect(res.status).toBe(400);
      expectApiError(res.body, "BAD_REQUEST");
      expect(res.body.error.message).toContain("JSON");
    },
  );

  it("rejects an oversized body with 413 BAD_REQUEST", async () => {
    const res = await request(app)
      .post("/api/analyze")
      .send({ jds: ["공고"], resume: "가".repeat(1_100_000) });

    expect(res.status).toBe(413);
    expectApiError(res.body, "BAD_REQUEST");
  });

  it("rejects a non-JSON body with BAD_REQUEST", async () => {
    const res = await request(app)
      .post("/api/analyze")
      .set("Content-Type", "text/plain")
      .send("jds=공고&resume=이력");

    expect(res.status).toBe(400);
    expectApiError(res.body, "BAD_REQUEST");
  });

  it("rejects an empty body with BAD_REQUEST", async () => {
    const res = await request(app).post("/api/plan");

    expect(res.status).toBe(400);
    expectApiError(res.body, "BAD_REQUEST");
  });

  it.each([
    ["get", "/api/analyze"],
    ["post", "/api/unknown"],
    ["get", "/"],
    ["delete", "/api/roadmap"],
  ] as const)("%s %s returns 404 in ApiError format", async (method, path) => {
    const res = await request(app)[method](path);

    expect(res.status).toBe(404);
    expectApiError(res.body, "BAD_REQUEST");
  });

  it("rejects a malformed URL with 400 instead of 500", async () => {
    const res = await request(app).post("/api/%E0%A4%A");

    expect(res.status).toBeLessThan(500);
    expect(res.body.error.code).toBe("BAD_REQUEST");
  });
});

describe("sample requests fall back to the cache", () => {
  it("analyze: sample answers from cache even when the LLM would fail", async () => {
    const app = createApp({
      llm: createFakeLlm([new LlmError("LLM_TIMEOUT")]),
      validators: createPassThroughValidators(),
      sample: makeSampleData(),
    });

    const res = await request(app).post("/api/analyze").send({ jds: [], resume: "", sample: true });

    expect(res.status).toBe(200);
    expect(res.body.source).toBe("cache");
  });

  it("plan: sample answers from cache even with broken requirements and no LLM", async () => {
    const app = createApp({ sample: makeSampleData() });

    const res = await request(app)
      .post("/api/plan")
      .send({ requirement_id: "R2", requirements: "깨진 값", sample: true });

    expect(res.status).toBe(200);
    expect(res.body.source).toBe("cache");
  });

  it("roadmap: sample answers from cache when the engine throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp({
      roadmap: () => {
        throw new Error("boom");
      },
      catalog: TEST_CATALOG,
      sample: makeSampleData(),
    });

    const res = await request(app).post("/api/roadmap").send({ sample: true, weeks: 4 });

    expect(res.status).toBe(200);
    expect(res.body.weeks).toBe(24);
    errorSpy.mockRestore();
  });
});
