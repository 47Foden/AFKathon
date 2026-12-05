// 경계값·잘못된 JSON 바디, 그리고 실제 재시도 LLM 클라이언트를 라우트에 끼운 종단 테스트
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { createGeminiLlmClient, createRetryingLlmClient, MISSING_KEY_MESSAGE, type RawLlmCaller } from "./llm";
import {
  createFakeBuildRoadmap,
  createFakeLlm,
  createPassThroughValidators,
  makePlanItem,
  TEST_CATALOG,
  TEST_REQUIREMENTS,
} from "./test-helpers";

const analyzeBody = { jds: ["자격요건: Spring 경험"], resume: "Spring으로 게시판을 만들었다." };
const planBody = { requirement_id: "R2", requirements: TEST_REQUIREMENTS, resume: "이력" };
const roadmapBody = {
  requirements: TEST_REQUIREMENTS,
  items: [makePlanItem({ item_id: "R2-1", requirement_id: "R2" })],
  weeks: 24,
  hours_per_week: 10,
  removed_total: 0,
};

const analysisJson = JSON.stringify({
  requirements: [
    { requirement_id: "R1", text: "Spring 경험", type: "필수", verdict: "충족", evidence_quote: "Spring으로 게시판을 만들었다." },
  ],
});

function planItem(n: number) {
  return {
    item_id: `R2-${n}`,
    requirement_id: "R2",
    resource_id: "C02",
    proof_of_skill: `결과물 ${n}`,
    est_hours: n,
    why: "보완",
  };
}

function appWithCaller(caller: RawLlmCaller, timeoutMs = 200) {
  const validators = createPassThroughValidators();
  const app = createApp({
    llm: createRetryingLlmClient(caller, { timeoutMs }),
    validators,
    roadmap: createFakeBuildRoadmap(),
    catalog: TEST_CATALOG,
  });
  return { app, validators };
}

function appWithFakes(llmResponses: unknown[] = []) {
  const validators = createPassThroughValidators();
  const buildRoadmap = createFakeBuildRoadmap();
  const app = createApp({
    llm: createFakeLlm(llmResponses),
    validators,
    roadmap: buildRoadmap,
    catalog: TEST_CATALOG,
  });
  return { app, validators, buildRoadmap };
}

describe("malformed JSON bodies", () => {
  const bodies = ["null", '"문자열"', "123", "true", "[]", "{,}", "{\"jds\": [\"a\",]}"];
  const routes = ["/api/analyze", "/api/plan", "/api/roadmap"];

  for (const route of routes) {
    it.each(bodies)(`${route} rejects %s with 400 ApiError`, async (raw) => {
      const { app } = appWithFakes();

      const res = await request(app).post(route).set("Content-Type", "application/json").send(raw);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("BAD_REQUEST");
      expect(res.body.error.message).toMatch(/[가-힣]/);
    });
  }
});

describe("boundary values", () => {
  it.each([
    ["weeks 1", { weeks: 1 }],
    ["hours 168", { hours_per_week: 168 }],
    ["hours 0.5", { hours_per_week: 0.5 }],
    ["weeks/hours omitted", {}],
  ])("analyze accepts %s", async (_name, extra) => {
    const { app } = appWithFakes([JSON.parse(analysisJson)]);

    const res = await request(app).post("/api/analyze").send({ ...analyzeBody, ...extra });

    expect(res.status).toBe(200);
  });

  it.each([
    ["hours 168.5", { hours_per_week: 168.5 }],
    ["weeks NaN-like string", { weeks: "NaN" }],
    ["weeks null", { weeks: null }],
  ])("analyze rejects %s", async (_name, extra) => {
    const { app } = appWithFakes([JSON.parse(analysisJson)]);

    const res = await request(app).post("/api/analyze").send({ ...analyzeBody, ...extra });

    expect(res.status).toBe(400);
  });

  it.each([
    ["weeks 1", { weeks: 1 }],
    ["hours 168", { hours_per_week: 168 }],
    ["hours 0.5", { hours_per_week: 0.5 }],
    ["removed_total 0", { removed_total: 0 }],
    ["huge est_hours", { items: [makePlanItem({ item_id: "R2-1", requirement_id: "R2", est_hours: 10_000 })] }],
  ])("roadmap accepts %s", async (_name, extra) => {
    const { app, buildRoadmap } = appWithFakes();

    const res = await request(app).post("/api/roadmap").send({ ...roadmapBody, ...extra });

    expect(res.status).toBe(200);
    expect(buildRoadmap).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["removed_total 1.5", { removed_total: 1.5 }],
    ["hours 168.5", { hours_per_week: 168.5 }],
    ["items not an array", { items: {} }],
  ])("roadmap rejects %s", async (_name, extra) => {
    const { app, buildRoadmap } = appWithFakes();

    const res = await request(app).post("/api/roadmap").send({ ...roadmapBody, ...extra });

    expect(res.status).toBe(400);
    expect(buildRoadmap).not.toHaveBeenCalled();
  });

  it("plan renumbers exactly 3 items as R2-1..R2-3", async () => {
    const { app, validators } = appWithFakes([{ plan_items: [planItem(7), planItem(8), planItem(9)] }]);

    const res = await request(app).post("/api/plan").send(planBody);

    expect(res.status).toBe(200);
    const items = validators.validatePlan.mock.calls[0][0] as Array<{ item_id: string }>;
    expect(items.map((i) => i.item_id)).toEqual(["R2-1", "R2-2", "R2-3"]);
  });
});

describe("real retrying LLM client behind the routes", () => {
  it("analyze strips a ```json fence and succeeds", async () => {
    const generateText = vi.fn(async () => "```json\n" + analysisJson + "\n```");
    const { app } = appWithCaller({ generateText });

    const res = await request(app).post("/api/analyze").send(analyzeBody);

    expect(res.status).toBe(200);
    expect(res.body.source).toBe("llm");
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("analyze retries once after a bad output and succeeds", async () => {
    const generateText = vi
      .fn<RawLlmCaller["generateText"]>()
      .mockResolvedValueOnce("죄송하지만 JSON이 아닙니다")
      .mockResolvedValueOnce(analysisJson);
    const { app } = appWithCaller({ generateText });

    const res = await request(app).post("/api/analyze").send(analyzeBody);

    expect(res.status).toBe(200);
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("analyze answers 502 LLM_BAD_OUTPUT after the retry also fails", async () => {
    const generateText = vi.fn(async () => JSON.stringify({ requirements: [] }));
    const { app, validators } = appWithCaller({ generateText });

    const res = await request(app).post("/api/analyze").send(analyzeBody);

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("LLM_BAD_OUTPUT");
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(validators.validateAnalysis).not.toHaveBeenCalled();
  });

  it("analyze answers 504 LLM_TIMEOUT when both attempts time out", async () => {
    const generateText = vi.fn(
      (_prompt: string, signal: AbortSignal) =>
        new Promise<string>((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const { app } = appWithCaller({ generateText }, 20);

    const res = await request(app).post("/api/analyze").send(analyzeBody);

    expect(res.status).toBe(504);
    expect(res.body.error.code).toBe("LLM_TIMEOUT");
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("plan with more than 3 items fails the schema twice → 502", async () => {
    const generateText = vi.fn(async () =>
      JSON.stringify({ plan_items: [planItem(1), planItem(2), planItem(3), planItem(4)] }),
    );
    const { app, validators } = appWithCaller({ generateText });

    const res = await request(app).post("/api/plan").send(planBody);

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("LLM_BAD_OUTPUT");
    expect(validators.validatePlan).not.toHaveBeenCalled();
  });

  it("plan drops title/url the LLM adds before validation", async () => {
    const generateText = vi.fn(async () =>
      JSON.stringify({
        plan_items: [{ ...planItem(1), title: "지어낸 강의", url: "https://fake.example.com" }],
      }),
    );
    const { app, validators } = appWithCaller({ generateText });

    const res = await request(app).post("/api/plan").send(planBody);

    expect(res.status).toBe(200);
    const passed = validators.validatePlan.mock.calls[0][0][0];
    expect(passed).not.toHaveProperty("title");
    expect(passed).not.toHaveProperty("url");
  });
});

describe("Gemini client without LLM_API_KEY", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fails fast with INTERNAL and points to the sample flow", async () => {
    vi.stubEnv("LLM_API_KEY", "");
    const app = createApp({
      llm: createGeminiLlmClient(),
      validators: createPassThroughValidators(),
      catalog: TEST_CATALOG,
    });

    const res = await request(app).post("/api/analyze").send(analyzeBody);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "INTERNAL", message: MISSING_KEY_MESSAGE } });
  });
});
