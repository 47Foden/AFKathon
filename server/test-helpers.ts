// 테스트 전용 가짜 의존성. 실제 LLM·검증기·로드맵 구현에 기대지 않고 서버 로직만 검사한다.
import { vi } from "vitest";
import type { z } from "zod";
import type { AnalyzeResponse, PlanResponse, RoadmapResponse } from "../schema/api";
import type {
  AnalysisOutput,
  CatalogItem,
  PlanItem,
  RoadmapInput,
  ValidatedPlan,
  ValidatedPlanItem,
  ValidatedRequirement,
} from "../schema/types";
import type { AppValidators, SampleData } from "./deps";
import type { LlmClient } from "./llm";

export interface FakeLlm extends LlmClient {
  prompts: string[];
}

/** 응답을 순서대로 돌려주는 가짜 LLM. Error 항목은 그대로 던진다. 실제 클라이언트처럼 스키마로 파싱한다. */
export function createFakeLlm(responses: unknown[]): FakeLlm {
  const queue = [...responses];
  const prompts: string[] = [];
  const generateJson = async <T>(prompt: string, schema: z.ZodType<T>): Promise<T> => {
    prompts.push(prompt);
    if (queue.length === 0) {
      throw new Error("fake LLM: no more responses");
    }
    const next = queue.shift();
    if (next instanceof Error) {
      throw next;
    }
    return schema.parse(next);
  };
  return {
    prompts,
    generateJson: vi.fn(generateJson) as unknown as LlmClient["generateJson"],
  };
}

/** V1을 흉내 내지 않고, 받은 판정을 그대로 통과시키는 가짜 검증기 */
export function createPassThroughValidators(): AppValidators & {
  validateAnalysis: ReturnType<typeof vi.fn>;
  validatePlan: ReturnType<typeof vi.fn>;
} {
  return {
    validateAnalysis: vi.fn((output: AnalysisOutput) => ({
      requirements: output.requirements.map(
        (r): ValidatedRequirement => ({
          ...r,
          badge: r.verdict === "누락" ? "보완 필요" : "원문 근거 일치",
          original_verdict: r.verdict,
          downgraded: false,
        }),
      ),
    })),
    validatePlan: vi.fn(
      (items: PlanItem[], _requirementIds: string[], catalog: CatalogItem[]): ValidatedPlan => ({
        plan_items: items.map(
          (item): ValidatedPlanItem => ({
            ...item,
            resource: catalog.find((c) => c.resource_id === item.resource_id) ?? catalog[0],
          }),
        ),
        removed: { untraceable: 0, unknown_resource: 0 },
      }),
    ),
  };
}

export const TEST_CATALOG: CatalogItem[] = [
  {
    resource_id: "C01",
    title: "Spring Boot 공식 레퍼런스",
    type: "공식 문서",
    url: "https://docs.spring.io/spring-boot/index.html",
    tags: ["Spring", "Spring Boot"],
    est_hours: 20,
    checked_at: "2026-12-05",
  },
  {
    resource_id: "C02",
    title: "Docker 공식 시작 가이드",
    type: "공식 문서",
    url: "https://docs.docker.com/get-started/",
    tags: ["Docker", "컨테이너"],
    est_hours: 6,
    checked_at: "2026-12-05",
  },
  {
    resource_id: "C03",
    title: "AWS 배포 실습",
    type: "실습",
    url: "https://aws.amazon.com/getting-started/",
    tags: ["AWS", "클라우드 배포"],
    est_hours: 8,
    checked_at: "2026-12-05",
  },
];

export function makeRequirement(
  overrides: Partial<ValidatedRequirement> & Pick<ValidatedRequirement, "requirement_id">,
): ValidatedRequirement {
  return {
    text: `요건 ${overrides.requirement_id}`,
    type: "필수",
    verdict: "누락",
    evidence_quote: null,
    badge: "보완 필요",
    original_verdict: overrides.verdict ?? "누락",
    downgraded: false,
    ...overrides,
  };
}

export const TEST_REQUIREMENTS: ValidatedRequirement[] = [
  makeRequirement({
    requirement_id: "R1",
    text: "Spring Boot 기반 REST API 개발 경험",
    verdict: "충족",
    evidence_quote: "Spring Boot로 게시판 REST API를 만들었다.",
    badge: "원문 근거 일치",
  }),
  makeRequirement({
    requirement_id: "R2",
    text: "Docker 등 컨테이너 사용 경험",
    type: "우대",
    verdict: "누락",
  }),
  makeRequirement({
    requirement_id: "R3",
    text: "AWS 등 클라우드 환경에 서비스를 배포해 본 경험",
    verdict: "부분충족",
    evidence_quote: "학교 서버에 배포했다.",
    badge: "원문 근거 일치",
  }),
];

export function makePlanItem(
  overrides: Partial<ValidatedPlanItem> & Pick<ValidatedPlanItem, "item_id" | "requirement_id">,
): ValidatedPlanItem {
  const resource = overrides.resource ?? TEST_CATALOG[1];
  return {
    resource_id: resource.resource_id,
    proof_of_skill: "결과물 저장소 링크",
    est_hours: 6,
    why: "요건을 보완한다.",
    resource,
    ...overrides,
  };
}

export const TEST_ANALYZE_RESPONSE: AnalyzeResponse = {
  requirements: TEST_REQUIREMENTS,
  source: "cache",
};

export const TEST_PLAN_RESPONSES: Record<string, PlanResponse> = {
  R2: {
    plan_items: [makePlanItem({ item_id: "R2-1", requirement_id: "R2" })],
    removed: { untraceable: 0, unknown_resource: 1 },
    source: "cache",
  },
};

export const TEST_ROADMAP_RESPONSE: RoadmapResponse = {
  weeks: 24,
  hours_per_week: 10,
  scheduled: [],
  over_deadline: [],
  checklist: [],
  removed_total: 1,
};

export function makeSampleData(overrides: Partial<SampleData> = {}): SampleData {
  return {
    input: {
      jds: ["백엔드 신입 공고"],
      resume: "예시 이력",
      weeks: 24,
      hours_per_week: 10,
    },
    analyze: structuredClone(TEST_ANALYZE_RESPONSE),
    plan: structuredClone(TEST_PLAN_RESPONSES),
    roadmap: structuredClone(TEST_ROADMAP_RESPONSE),
    ...overrides,
  };
}

/** 가짜 로드맵 엔진: 입력을 받아 단순 결과를 돌려준다 */
export function createFakeBuildRoadmap() {
  return vi.fn((input: RoadmapInput): RoadmapResponse => ({
    weeks: input.weeks,
    hours_per_week: input.hours_per_week,
    scheduled: [],
    over_deadline: [],
    checklist: [],
    removed_total: input.removed_total,
  }));
}
