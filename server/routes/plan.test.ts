import request from "supertest";
import { describe, expect, it } from "vitest";
import type { ValidatedPlan } from "../../schema/types";
import { createApp } from "../app";
import { LlmError } from "../llm";
import {
  createFakeLlm,
  createPassThroughValidators,
  makePlanItem,
  makeSampleData,
  TEST_CATALOG,
  TEST_PLAN_RESPONSES,
  TEST_REQUIREMENTS,
} from "../test-helpers";

const RESUME = "Spring Boot로 게시판 REST API를 만들었다. 학교 서버에 배포했다.";

const validBody = {
  requirement_id: "R2",
  requirements: TEST_REQUIREMENTS,
  resume: RESUME,
};

const llmOutput = {
  plan_items: [
    {
      item_id: "whatever",
      requirement_id: "R2",
      resource_id: "C02",
      proof_of_skill: "Docker 이미지로 만든 API 저장소",
      est_hours: 6,
      why: "컨테이너 경험을 보완한다.",
      title: "지어낸 제목",
      url: "https://fake.example.com/course",
    },
    {
      item_id: "R2-9",
      requirement_id: "R12",
      resource_id: "C99",
      proof_of_skill: "존재하지 않는 강의 수료증",
      est_hours: 3,
      why: "지어낸 항목",
    },
  ],
};

function makeApp(llmResponses: unknown[] = [llmOutput]) {
  const llm = createFakeLlm(llmResponses);
  const validators = createPassThroughValidators();
  const app = createApp({ llm, validators, catalog: TEST_CATALOG, sample: makeSampleData() });
  return { app, llm, validators };
}

describe("POST /api/plan — sample: true", () => {
  it("returns data/sample/plan.json[requirement_id] with source cache, without LLM", async () => {
    const { app, llm, validators } = makeApp([]);

    const res = await request(app)
      .post("/api/plan")
      .send({ ...validBody, sample: true });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...TEST_PLAN_RESPONSES.R2, source: "cache" });
    expect(llm.generateJson).not.toHaveBeenCalled();
    expect(validators.validatePlan).not.toHaveBeenCalled();
  });

  it("needs only requirement_id for the sample flow", async () => {
    const { app } = makeApp([]);

    const res = await request(app).post("/api/plan").send({ requirement_id: "R2", sample: true });

    expect(res.status).toBe(200);
    expect(res.body.source).toBe("cache");
    expect(res.body.removed).toEqual(TEST_PLAN_RESPONSES.R2.removed);
  });

  it.each(["R1", "R404", "__proto__", "constructor", "toString"])(
    "rejects requirement %s that has no cached plan with BAD_REQUEST",
    async (requirementId) => {
      const { app, llm } = makeApp([]);

      const res = await request(app)
        .post("/api/plan")
        .send({ requirement_id: requirementId, sample: true });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("BAD_REQUEST");
      expect(res.body.error.message).toMatch(/[가-힣]/);
      expect(llm.generateJson).not.toHaveBeenCalled();
    },
  );

  it("rejects a sample request without requirement_id", async () => {
    const { app } = makeApp([]);

    const res = await request(app).post("/api/plan").send({ sample: true });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
  });

  it("returns INTERNAL when the plan cache is missing", async () => {
    const app = createApp({ sample: makeSampleData({ plan: undefined }) });

    const res = await request(app).post("/api/plan").send({ requirement_id: "R2", sample: true });

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
  });
});

describe("POST /api/plan — request validation", () => {
  const cases: Array<[string, unknown]> = [
    ["requirement_id missing", { requirements: TEST_REQUIREMENTS, resume: RESUME }],
    ["requirement_id blank", { ...validBody, requirement_id: "  " }],
    ["requirements missing", { requirement_id: "R2", resume: RESUME }],
    ["requirements empty", { ...validBody, requirements: [] }],
    [
      "requirement with invalid verdict",
      { ...validBody, requirements: [{ ...TEST_REQUIREMENTS[1], verdict: "애매함" }] },
    ],
    [
      "requirement without badge",
      {
        ...validBody,
        requirements: [{ ...TEST_REQUIREMENTS[1], badge: undefined }],
      },
    ],
    ["resume missing", { requirement_id: "R2", requirements: TEST_REQUIREMENTS }],
    ["target not in requirements", { ...validBody, requirement_id: "R9" }],
  ];

  it.each(cases)("rejects %s with BAD_REQUEST", async (_name, body) => {
    const { app, llm } = makeApp();

    const res = await request(app).post("/api/plan").send(body as object);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
    expect(res.body.error.message).toMatch(/[가-힣]/);
    expect(llm.generateJson).not.toHaveBeenCalled();
  });

  it("rejects a requirement already judged 충족", async () => {
    const { app, llm } = makeApp();

    const res = await request(app)
      .post("/api/plan")
      .send({ ...validBody, requirement_id: "R1" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
    expect(res.body.error.message).toContain("충족");
    expect(llm.generateJson).not.toHaveBeenCalled();
  });
});

describe("POST /api/plan — LLM flow", () => {
  it("renumbers item_id, drops title/url, and runs V2·V3 with all requirement ids and the catalog", async () => {
    const { app, llm, validators } = makeApp();

    const res = await request(app).post("/api/plan").send(validBody);

    expect(res.status).toBe(200);
    expect(res.body.source).toBe("llm");
    expect(llm.generateJson).toHaveBeenCalledTimes(1);

    expect(validators.validatePlan).toHaveBeenCalledTimes(1);
    const [items, requirementIds, catalog] = validators.validatePlan.mock.calls[0];
    expect(items).toEqual([
      {
        item_id: "R2-1",
        requirement_id: "R2",
        resource_id: "C02",
        proof_of_skill: "Docker 이미지로 만든 API 저장소",
        est_hours: 6,
        why: "컨테이너 경험을 보완한다.",
      },
      {
        item_id: "R2-2",
        requirement_id: "R12",
        resource_id: "C99",
        proof_of_skill: "존재하지 않는 강의 수료증",
        est_hours: 3,
        why: "지어낸 항목",
      },
    ]);
    expect(requirementIds).toEqual(["R1", "R2", "R3"]);
    expect(catalog).toEqual(TEST_CATALOG);
  });

  it("returns exactly what the validator kept, including removed counts", async () => {
    const { app, validators } = makeApp();
    const validated: ValidatedPlan = {
      plan_items: [makePlanItem({ item_id: "R2-1", requirement_id: "R2" })],
      removed: { untraceable: 1, unknown_resource: 0 },
    };
    validators.validatePlan.mockReturnValueOnce(validated);

    const res = await request(app).post("/api/plan").send(validBody);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...validated, source: "llm" });
    expect(JSON.stringify(res.body)).not.toContain("fake.example.com");
    expect(JSON.stringify(res.body)).not.toContain("지어낸 제목");
  });

  it("builds the prompt from the target requirement and the catalog (without URLs)", async () => {
    const { app, llm } = makeApp();

    await request(app).post("/api/plan").send(validBody);

    const prompt = llm.prompts[0];
    expect(prompt).toContain("requirement_id: R2");
    expect(prompt).toContain(TEST_REQUIREMENTS[1].text);
    for (const item of TEST_CATALOG) {
      expect(prompt).toContain(item.resource_id);
      expect(prompt).not.toContain(item.url);
    }
  });

  it("accepts a 부분충족 target", async () => {
    const { app } = makeApp();

    const res = await request(app)
      .post("/api/plan")
      .send({ ...validBody, requirement_id: "R3" });

    expect(res.status).toBe(200);
  });

  it("handles an empty plan from the LLM", async () => {
    const { app, validators } = makeApp([{ plan_items: [] }]);

    const res = await request(app).post("/api/plan").send(validBody);

    expect(res.status).toBe(200);
    expect(res.body.plan_items).toEqual([]);
    expect(validators.validatePlan.mock.calls[0][0]).toEqual([]);
  });

  it.each([
    ["LLM_TIMEOUT", 504],
    ["LLM_BAD_OUTPUT", 502],
  ] as const)("maps %s to HTTP %i", async (code, status) => {
    const { app, validators } = makeApp([new LlmError(code)]);

    const res = await request(app).post("/api/plan").send(validBody);

    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
    expect(res.body.error.message).toMatch(/[가-힣]/);
    expect(validators.validatePlan).not.toHaveBeenCalled();
  });

  it("returns INTERNAL without calling the LLM when the catalog is empty", async () => {
    const llm = createFakeLlm([llmOutput]);
    const app = createApp({ llm, validators: createPassThroughValidators(), catalog: [] });

    const res = await request(app).post("/api/plan").send(validBody);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
    expect(llm.generateJson).not.toHaveBeenCalled();
  });

  it("never skips V2·V3: returns INTERNAL when validators are not configured", async () => {
    const llm = createFakeLlm([llmOutput]);
    const app = createApp({ llm, catalog: TEST_CATALOG });

    const res = await request(app).post("/api/plan").send(validBody);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
    expect(llm.generateJson).not.toHaveBeenCalled();
  });
});
