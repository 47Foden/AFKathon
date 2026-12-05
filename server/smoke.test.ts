import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LlmError } from "./llm";
import { runSmoke, SKIP_MESSAGE } from "./smoke";
import {
  createFakeBuildRoadmap,
  createFakeLlm,
  createPassThroughValidators,
  makeSampleData,
  TEST_CATALOG,
} from "./test-helpers";

const MARKER = "SMOKE-이력-마커";

const analysisOutput = {
  requirements: [
    {
      requirement_id: "R1",
      text: "Spring Boot 기반 REST API 개발 경험",
      type: "필수",
      verdict: "부분충족",
      evidence_quote: `${MARKER} 게시판을 만들었다.`,
    },
    {
      requirement_id: "R2",
      text: "Docker 등 컨테이너 사용 경험",
      type: "우대",
      verdict: "누락",
      evidence_quote: null,
    },
  ],
};

const planOutput = {
  plan_items: [
    {
      item_id: "x",
      requirement_id: "R2",
      resource_id: "C02",
      proof_of_skill: "Docker 이미지 저장소",
      est_hours: 6,
      why: "컨테이너 경험",
    },
  ],
};

function smokeDeps(llmResponses: unknown[]) {
  const sample = makeSampleData();
  sample.input = { jds: ["공고"], resume: `${MARKER} 게시판을 만들었다.`, weeks: 8, hours_per_week: 5 };
  return {
    llm: createFakeLlm(llmResponses),
    validators: createPassThroughValidators(),
    roadmap: createFakeBuildRoadmap(),
    catalog: TEST_CATALOG,
    sample,
  };
}

describe("runSmoke", () => {
  it(`prints "${SKIP_MESSAGE}" and returns 0 without a key`, async () => {
    const lines: string[] = [];
    const deps = smokeDeps([]);

    const code = await runSmoke({ env: {}, deps, log: (l) => lines.push(l) });

    expect(code).toBe(0);
    expect(lines).toEqual([SKIP_MESSAGE]);
    expect(deps.llm.generateJson).not.toHaveBeenCalled();
  });

  it("runs analyze → plan for the first 누락 requirement → roadmap and prints a summary", async () => {
    const lines: string[] = [];
    const deps = smokeDeps([analysisOutput, planOutput]);

    const code = await runSmoke({ env: { LLM_API_KEY: "test" }, deps, log: (l) => lines.push(l) });
    const output = lines.join("\n");

    expect(code).toBe(0);
    expect(deps.llm.generateJson).toHaveBeenCalledTimes(2);
    expect(output).toContain("요건 2개");
    expect(output).toContain("[2/3] 학습 계획 (R2");
    expect(output).toContain(TEST_CATALOG[1].title);
    expect(output).toContain("[3/3] 로드맵");
    expect(output).toContain("스모크 테스트 완료");
  });

  it("never prints the resume or evidence quotes", async () => {
    const lines: string[] = [];

    await runSmoke({
      env: { LLM_API_KEY: "test" },
      deps: smokeDeps([analysisOutput, planOutput]),
      log: (l) => lines.push(l),
    });

    expect(lines.join("\n")).not.toContain(MARKER);
  });

  it("skips the plan step when nothing is missing or partial", async () => {
    const lines: string[] = [];
    const allMet = {
      requirements: [{ ...analysisOutput.requirements[0], verdict: "충족" }],
    };
    const deps = smokeDeps([allMet]);

    const code = await runSmoke({ env: { LLM_API_KEY: "test" }, deps, log: (l) => lines.push(l) });

    expect(code).toBe(0);
    expect(lines.join("\n")).toContain("학습 계획 건너뜀");
    expect(deps.llm.generateJson).toHaveBeenCalledTimes(1);
  });

  it("returns 1 and prints the ApiError when a step fails", async () => {
    const lines: string[] = [];

    const code = await runSmoke({
      env: { LLM_API_KEY: "test" },
      deps: smokeDeps([new LlmError("LLM_TIMEOUT")]),
      log: (l) => lines.push(l),
    });

    expect(code).toBe(1);
    expect(lines.join("\n")).toContain("LLM_TIMEOUT");
  });

  it("returns 1 when the sample input is missing", async () => {
    const lines: string[] = [];
    const deps = smokeDeps([]);
    deps.sample.input = undefined;

    const code = await runSmoke({ env: { LLM_API_KEY: "test" }, deps, log: (l) => lines.push(l) });

    expect(code).toBe(1);
  });
});

describe("server/smoke.ts entrypoint", () => {
  it(`exits 0 with "${SKIP_MESSAGE}" when LLM_API_KEY is not set`, () => {
    const smokePath = path.join(path.dirname(fileURLToPath(import.meta.url)), "smoke.ts");
    const env = { ...process.env };
    delete env.LLM_API_KEY;

    const result = spawnSync(process.execPath, ["--import", "tsx", smokePath], {
      env,
      encoding: "utf-8",
      timeout: 30_000,
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain(SKIP_MESSAGE);
  }, 40_000);
});
