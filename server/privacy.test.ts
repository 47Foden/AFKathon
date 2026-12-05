// 이력 비저장 점검: 서버는 요청 바디·이력 원문을 로그·파일에 남기지 않고, 요청 사이에 보관하지도 않는다.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { createApp } from "./app";
import type { AppDeps } from "./deps";
import { LlmError } from "./llm";
import {
  createFakeBuildRoadmap,
  createFakeLlm,
  createPassThroughValidators,
  makePlanItem,
  makeRequirement,
  makeSampleData,
  TEST_CATALOG,
} from "./test-helpers";

const MARKER = "PRIVATE-이력-마커-7f3a";
const RESUME = `컴퓨터공학과 3학년. ${MARKER} Spring Boot로 게시판 REST API를 만들었다.`;
const QUOTE = `${MARKER} Spring Boot로 게시판 REST API를 만들었다.`;

const requirements = [
  makeRequirement({
    requirement_id: "R1",
    verdict: "부분충족",
    evidence_quote: QUOTE,
    badge: "원문 근거 일치",
  }),
  makeRequirement({ requirement_id: "R2", verdict: "누락" }),
];

const analysisOutput = {
  requirements: [
    { requirement_id: "R1", text: "Spring 경험", type: "필수", verdict: "부분충족", evidence_quote: QUOTE },
  ],
};

const planOutput = {
  plan_items: [
    {
      item_id: "x",
      requirement_id: "R2",
      resource_id: "C02",
      proof_of_skill: "Docker 저장소",
      est_hours: 4,
      why: "보완",
    },
  ],
};

type Method = "log" | "info" | "warn" | "error" | "debug" | "trace";
const METHODS: Method[] = ["log", "info", "warn", "error", "debug", "trace"];

describe("이력 비저장 점검", () => {
  let consoleSpies: MockInstance[] = [];
  let writeSpies: MockInstance[] = [];

  beforeEach(() => {
    consoleSpies = METHODS.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    writeSpies = [
      vi.spyOn(fs, "writeFileSync"),
      vi.spyOn(fs, "appendFileSync"),
      vi.spyOn(fs, "writeFile"),
      vi.spyOn(fs, "appendFile"),
      vi.spyOn(fs, "createWriteStream"),
      vi.spyOn(fs.promises, "writeFile"),
      vi.spyOn(fs.promises, "appendFile"),
    ];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function loggedText(): string {
    return consoleSpies
      .flatMap((spy) => spy.mock.calls.flat())
      .map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg) ?? String(arg)))
      .join("\n");
  }

  async function exerciseAllRoutes(deps: AppDeps) {
    const app = createApp(deps);
    const responses = [
      await request(app).post("/api/analyze").send({ jds: ["공고"], resume: RESUME }),
      await request(app).post("/api/analyze").send({ jds: [], resume: RESUME }),
      await request(app).post("/api/analyze").send({ jds: ["공고"], resume: RESUME, sample: true }),
      await request(app)
        .post("/api/analyze")
        .set("Content-Type", "application/json")
        .send(`{"jds": ["공고"], "resume": "${RESUME}"`),
      await request(app).post("/api/plan").send({ requirement_id: "R2", requirements, resume: RESUME }),
      await request(app).post("/api/plan").send({ requirement_id: "R1", requirements, resume: RESUME }),
      await request(app)
        .post("/api/plan")
        .send({ requirement_id: "R2", requirements, resume: RESUME, sample: true }),
      await request(app)
        .post("/api/roadmap")
        .send({
          requirements,
          items: [makePlanItem({ item_id: "R2-1", requirement_id: "R2" })],
          weeks: 4,
          hours_per_week: 10,
          removed_total: 0,
        }),
      await request(app).post("/api/roadmap").send({ requirements, items: [], weeks: 0, hours_per_week: 10 }),
    ];
    return responses;
  }

  it("does not log request bodies or resume text on success paths", async () => {
    await exerciseAllRoutes({
      llm: createFakeLlm([analysisOutput, planOutput]),
      validators: createPassThroughValidators(),
      roadmap: createFakeBuildRoadmap(),
      catalog: TEST_CATALOG,
      sample: makeSampleData(),
    });

    expect(loggedText()).not.toContain(MARKER);
    expect(loggedText()).not.toContain("게시판");
  });

  it("does not log resume text when the LLM, validators or engine fail", async () => {
    const validators = createPassThroughValidators();
    validators.validateAnalysis.mockImplementation(() => {
      throw new Error(`validator failed on: ${RESUME}`);
    });
    validators.validatePlan.mockImplementation(() => {
      throw new Error(`plan failed on: ${RESUME}`);
    });

    const responses = await exerciseAllRoutes({
      llm: createFakeLlm([analysisOutput, new LlmError("LLM_TIMEOUT", RESUME)]),
      validators,
      roadmap: () => {
        throw new Error(`engine failed on: ${QUOTE}`);
      },
      catalog: TEST_CATALOG,
      sample: makeSampleData(),
    });

    // 서버 오류가 실제로 일어났고(로그 경로를 탔고) 그래도 원문은 없다
    expect(responses.some((r) => r.status >= 500)).toBe(true);
    expect(consoleSpies.some((spy) => spy.mock.calls.length > 0)).toBe(true);
    expect(loggedText()).not.toContain(MARKER);

    // 오류 응답에도 이력 원문이 실리지 않는다
    for (const res of responses.filter((r) => r.status >= 400)) {
      expect(JSON.stringify(res.body)).not.toContain(MARKER);
    }
  });

  it("writes nothing to disk while handling requests", async () => {
    await exerciseAllRoutes({
      llm: createFakeLlm([analysisOutput, planOutput]),
      validators: createPassThroughValidators(),
      roadmap: createFakeBuildRoadmap(),
      catalog: TEST_CATALOG,
      sample: makeSampleData(),
    });

    for (const spy of writeSpies) {
      expect(spy).not.toHaveBeenCalled();
    }
  });

  it("keeps no resume in server state between requests", async () => {
    const deps: AppDeps = {
      llm: createFakeLlm([analysisOutput, planOutput]),
      validators: createPassThroughValidators(),
      roadmap: createFakeBuildRoadmap(),
      catalog: structuredClone(TEST_CATALOG),
      sample: makeSampleData(),
    };
    const before = JSON.stringify({ catalog: deps.catalog, sample: deps.sample });

    await exerciseAllRoutes(deps);

    expect(JSON.stringify({ catalog: deps.catalog, sample: deps.sample })).toBe(before);
  });

  it("server source never passes req.body or resume to console", () => {
    const serverDir = path.dirname(fileURLToPath(import.meta.url));
    const files = fs
      .readdirSync(serverDir, { recursive: true, encoding: "utf-8" })
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.includes("test-helpers"));
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const source = fs.readFileSync(path.join(serverDir, file), "utf-8");
      const consoleLines = source.split(/\r?\n/).filter((line) => /console\.\w+\(/.test(line));
      for (const line of consoleLines) {
        expect(line, `${file}: ${line.trim()}`).not.toMatch(/req\.body|resume|jds/);
      }
    }
  });
});
