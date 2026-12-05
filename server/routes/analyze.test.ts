import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { ValidatedRequirement } from "../../schema/types";
import { createApp } from "../app";
import { LlmError } from "../llm";
import {
  createFakeLlm,
  createPassThroughValidators,
  makeSampleData,
  TEST_ANALYZE_RESPONSE,
} from "../test-helpers";

const RESUME = "프로젝트: Spring Boot로 게시판 REST API를 만들었다.\nGitHub로 4인 협업을 했다.";
const JD = "자격요건\n- Spring Boot 기반 REST API 개발 경험\n우대사항\n- Docker 사용 경험";

const validBody = {
  jds: [JD],
  resume: RESUME,
  weeks: 24,
  hours_per_week: 10,
};

const llmOutput = {
  requirements: [
    {
      requirement_id: "R1",
      text: "Spring Boot 기반 REST API 개발 경험",
      type: "필수",
      verdict: "충족",
      evidence_quote: "Spring Boot로 게시판 REST API를 만들었다.",
    },
    {
      requirement_id: "R1",
      text: "Docker 사용 경험",
      type: "우대",
      verdict: "누락",
      evidence_quote: null,
    },
  ],
};

describe("POST /api/analyze — sample: true", () => {
  it("returns data/sample/analyze.json cache with source cache, without LLM or validators", async () => {
    const llm = createFakeLlm([]);
    const validators = createPassThroughValidators();
    const app = createApp({ llm, validators, sample: makeSampleData() });

    const res = await request(app)
      .post("/api/analyze")
      .send({ ...validBody, sample: true });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...TEST_ANALYZE_RESPONSE, source: "cache" });
    expect(llm.generateJson).not.toHaveBeenCalled();
    expect(validators.validateAnalysis).not.toHaveBeenCalled();
  });

  it("answers from cache even when the rest of the body is missing", async () => {
    const llm = createFakeLlm([]);
    const app = createApp({ llm, sample: makeSampleData() });

    const res = await request(app).post("/api/analyze").send({ sample: true });

    expect(res.status).toBe(200);
    expect(res.body.source).toBe("cache");
    expect(res.body.requirements).toHaveLength(TEST_ANALYZE_RESPONSE.requirements.length);
    expect(llm.generateJson).not.toHaveBeenCalled();
  });

  it("forces source to cache even if the cached file says otherwise", async () => {
    const sample = makeSampleData({
      analyze: { ...structuredClone(TEST_ANALYZE_RESPONSE), source: "llm" },
    });
    const app = createApp({ sample });

    const res = await request(app).post("/api/analyze").send({ sample: true });

    expect(res.status).toBe(200);
    expect(res.body.source).toBe("cache");
  });

  it("returns INTERNAL ApiError when the sample cache is missing", async () => {
    const llm = createFakeLlm([]);
    const app = createApp({ llm, sample: makeSampleData({ analyze: undefined }) });

    const res = await request(app).post("/api/analyze").send({ ...validBody, sample: true });

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
    expect(res.body.error.message).toMatch(/예시/);
    expect(llm.generateJson).not.toHaveBeenCalled();
  });
});

describe("POST /api/analyze — request validation", () => {
  const cases: Array<[string, unknown]> = [
    ["jds missing", { resume: RESUME }],
    ["jds empty", { jds: [], resume: RESUME }],
    ["jds over 3", { jds: [JD, JD, JD, JD], resume: RESUME }],
    ["jds not an array", { jds: JD, resume: RESUME }],
    ["blank jd", { jds: [JD, "   "], resume: RESUME }],
    ["non-string jd", { jds: [123], resume: RESUME }],
    ["resume missing", { jds: [JD] }],
    ["resume empty", { jds: [JD], resume: "" }],
    ["resume whitespace only", { jds: [JD], resume: " \n\t " }],
    ["resume not a string", { jds: [JD], resume: 42 }],
    ["weeks zero", { ...validBody, weeks: 0 }],
    ["weeks fractional", { ...validBody, weeks: 1.5 }],
    ["hours negative", { ...validBody, hours_per_week: -1 }],
    ["hours over a week", { ...validBody, hours_per_week: 169 }],
    ["sample not boolean", { ...validBody, sample: "yes" }],
    ["body is an array", [validBody]],
  ];

  it.each(cases)("rejects %s with BAD_REQUEST and a Korean message", async (_name, body) => {
    const llm = createFakeLlm([llmOutput]);
    const app = createApp({ llm, validators: createPassThroughValidators() });

    const res = await request(app).post("/api/analyze").send(body as object);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
    expect(res.body.error.message).toMatch(/[가-힣]/);
    expect(llm.generateJson).not.toHaveBeenCalled();
  });

  it("accepts exactly 3 JDs", async () => {
    const llm = createFakeLlm([llmOutput]);
    const app = createApp({ llm, validators: createPassThroughValidators() });

    const res = await request(app)
      .post("/api/analyze")
      .send({ ...validBody, jds: [JD, JD, JD] });

    expect(res.status).toBe(200);
  });

  it("does not echo the resume back in the validation error message", async () => {
    const app = createApp({ llm: createFakeLlm([]), validators: createPassThroughValidators() });

    const res = await request(app)
      .post("/api/analyze")
      .send({ jds: [], resume: RESUME });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain("게시판");
  });
});

describe("POST /api/analyze — LLM flow", () => {
  it("calls LLM with the analyze prompt, validates with V1, and returns source llm", async () => {
    const llm = createFakeLlm([llmOutput]);
    const validators = createPassThroughValidators();
    const app = createApp({ llm, validators });

    const res = await request(app).post("/api/analyze").send(validBody);

    expect(res.status).toBe(200);
    expect(res.body.source).toBe("llm");
    expect(llm.generateJson).toHaveBeenCalledTimes(1);
    expect(llm.prompts[0]).toContain("Spring Boot 기반 REST API 개발 경험");
    expect(llm.prompts[0]).toContain("GitHub로 4인 협업을 했다.");

    expect(validators.validateAnalysis).toHaveBeenCalledTimes(1);
    const [passedOutput, passedResume] = validators.validateAnalysis.mock.calls[0];
    expect(passedResume).toBe(RESUME);
    expect(passedOutput.requirements.map((r: { requirement_id: string }) => r.requirement_id)).toEqual([
      "R1",
      "R2",
    ]);
  });

  it("returns the validator's (downgraded) verdicts, not the raw LLM verdicts", async () => {
    const llm = createFakeLlm([llmOutput]);
    const downgraded: ValidatedRequirement = {
      requirement_id: "R1",
      text: "Spring Boot 기반 REST API 개발 경험",
      type: "필수",
      verdict: "부분충족",
      evidence_quote: "지어낸 문장",
      badge: "보완 필요",
      original_verdict: "충족",
      downgraded: true,
    };
    const validators = createPassThroughValidators();
    validators.validateAnalysis.mockReturnValueOnce({ requirements: [downgraded] });
    const app = createApp({ llm, validators });

    const res = await request(app).post("/api/analyze").send(validBody);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ requirements: [downgraded], source: "llm" });
  });

  it("maps LLM timeout to 504 LLM_TIMEOUT with a Korean message", async () => {
    const llm = createFakeLlm([new LlmError("LLM_TIMEOUT")]);
    const app = createApp({ llm, validators: createPassThroughValidators() });

    const res = await request(app).post("/api/analyze").send(validBody);

    expect(res.status).toBe(504);
    expect(res.body.error.code).toBe("LLM_TIMEOUT");
    expect(res.body.error.message).toMatch(/[가-힣]/);
  });

  it("maps bad LLM output to 502 LLM_BAD_OUTPUT", async () => {
    const llm = createFakeLlm([new LlmError("LLM_BAD_OUTPUT")]);
    const validators = createPassThroughValidators();
    const app = createApp({ llm, validators });

    const res = await request(app).post("/api/analyze").send(validBody);

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("LLM_BAD_OUTPUT");
    expect(validators.validateAnalysis).not.toHaveBeenCalled();
  });

  it("returns INTERNAL when no LLM client is configured", async () => {
    const app = createApp({ validators: createPassThroughValidators() });

    const res = await request(app).post("/api/analyze").send(validBody);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
  });

  it("never skips V1: returns INTERNAL when validators are not configured", async () => {
    const llm = createFakeLlm([llmOutput]);
    const app = createApp({ llm });

    const res = await request(app).post("/api/analyze").send(validBody);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
    expect(llm.generateJson).not.toHaveBeenCalled();
  });

  it("hides unexpected validator exceptions behind a generic INTERNAL message", async () => {
    const llm = createFakeLlm([llmOutput]);
    const validators = createPassThroughValidators();
    validators.validateAnalysis.mockImplementationOnce(() => {
      throw new Error(`boom: ${RESUME}`);
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp({ llm, validators });

    const res = await request(app).post("/api/analyze").send(validBody);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
    expect(JSON.stringify(res.body)).not.toContain("boom");
    expect(JSON.stringify(res.body)).not.toContain("게시판");
    errorSpy.mockRestore();
  });
});
