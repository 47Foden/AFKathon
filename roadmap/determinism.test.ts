import { describe, expect, it } from "vitest";
import type {
  AnalysisOutput,
  CatalogItem,
  PlanItem,
  RoadmapInput,
  ValidatedPlanItem,
  ValidatedRequirement,
} from "../schema/types";
import { validateAnalysis, validatePlan } from "../validators";
import { buildRoadmap } from "./index";

function createDeterministicRoadmapInput(): RoadmapInput {
  const requirements: ValidatedRequirement[] = [
    {
      requirement_id: "R1",
      text: "Java/Spring 기반 웹 개발",
      type: "필수",
      verdict: "충족",
      evidence_quote: "Spring Boot 프로젝트 수행",
      badge: "원문 근거 일치",
      original_verdict: "충족",
      downgraded: false,
    },
    {
      requirement_id: "R2",
      text: "AWS 클라우드 배포",
      type: "필수",
      verdict: "누락",
      evidence_quote: null,
      badge: "보완 필요",
      original_verdict: "누락",
      downgraded: false,
    },
    {
      requirement_id: "R10",
      text: "Redis 캐싱 경험",
      type: "우대",
      verdict: "누락",
      evidence_quote: null,
      badge: "보완 필요",
      original_verdict: "누락",
      downgraded: false,
    },
    {
      requirement_id: "R3",
      text: "JPA 성능 튜닝",
      type: "필수",
      verdict: "부분충족",
      evidence_quote: "JPA CRUD 구현",
      badge: "원문 근거 일치",
      original_verdict: "부분충족",
      downgraded: false,
    },
  ];

  const makeRes = (id: string, est_hours: number): CatalogItem => ({
    resource_id: id,
    title: `리소스 ${id}`,
    type: "실습",
    url: `https://example.com/${id}`,
    tags: ["Backend"],
    est_hours,
    checked_at: "2026-12-01",
  });

  const items: ValidatedPlanItem[] = [
    {
      item_id: "R2-1",
      requirement_id: "R2",
      resource_id: "C01",
      proof_of_skill: "EC2 + RDS 배포",
      est_hours: 8,
      why: "클라우드 배포 보완",
      resource: makeRes("C01", 8),
    },
    {
      item_id: "R2-2",
      requirement_id: "R2",
      resource_id: "C02",
      proof_of_skill: "GitHub Actions CI/CD",
      est_hours: 6,
      why: "자동 배포",
      resource: makeRes("C02", 6),
    },
    {
      item_id: "R3-1",
      requirement_id: "R3",
      resource_id: "C03",
      proof_of_skill: "N+1 개선 PR",
      est_hours: 7,
      why: "JPA 튜닝",
      resource: makeRes("C03", 7),
    },
    {
      item_id: "R10-1",
      requirement_id: "R10",
      resource_id: "C04",
      proof_of_skill: "Redis 캐시 적용",
      est_hours: 5,
      why: "우대 역량 보완",
      resource: makeRes("C04", 5),
    },
    {
      item_id: "R1-1",
      requirement_id: "R1",
      resource_id: "C05",
      proof_of_skill: "심화 정리",
      est_hours: 4,
      why: "충족 요건 복습",
      resource: makeRes("C05", 4),
    },
  ];

  return {
    requirements,
    items,
    weeks: 2,
    hours_per_week: 10,
    removed_total: 1,
  };
}

function seededShuffle<T>(arr: readonly T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

describe("결정론 테스트", () => {
  it("buildRoadmap은 동일한 입력을 두 번 실행해도 완전히 같은 결과를 반환하고 입력을 변이하지 않는다", () => {
    const input = createDeterministicRoadmapInput();
    const snapshot = JSON.stringify(input);

    const first = buildRoadmap(input);
    const second = buildRoadmap(input);

    expect(first).toEqual(second);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it("buildRoadmap은 requirements와 items 배열 순서를 어떻게 섞어도 동일한 로드맵을 반환한다", () => {
    const base = createDeterministicRoadmapInput();
    const expected = buildRoadmap(base);

    for (const seed of [1, 7, 42, 999, 2026]) {
      const shuffled: RoadmapInput = {
        ...base,
        requirements: seededShuffle(base.requirements, seed),
        items: seededShuffle(base.items, seed + 100),
      };
      expect(buildRoadmap(shuffled)).toEqual(expected);
    }
  });

  it("validateAnalysis와 validatePlan도 동일 입력에 대해 항상 같은 결과를 반환한다", () => {
    const analysisInput: AnalysisOutput = {
      requirements: [
        {
          requirement_id: "R1",
          text: "Spring 경험",
          type: "필수",
          verdict: "충족",
          evidence_quote: "Spring Boot 프로젝트 수행",
        },
        {
          requirement_id: "R2",
          text: "AWS 배포",
          type: "필수",
          verdict: "충족",
          evidence_quote: "AWS 운영 경험",
        },
      ],
    };
    const resume = "Spring Boot 프로젝트 수행";
    expect(validateAnalysis(analysisInput, resume)).toEqual(
      validateAnalysis(analysisInput, resume),
    );

    const catalog: CatalogItem[] = [
      {
        resource_id: "C01",
        title: "AWS 입문",
        type: "강의",
        url: "https://example.com/c01",
        tags: ["AWS"],
        est_hours: 5,
        checked_at: "2026-12-01",
      },
    ];
    const planItems: PlanItem[] = [
      {
        item_id: "R2-1",
        requirement_id: "R2",
        resource_id: "C01",
        proof_of_skill: "EC2 배포",
        est_hours: 5,
        why: "배포 실습",
      },
    ];
    expect(validatePlan(planItems, ["R2"], catalog)).toEqual(
      validatePlan(planItems, ["R2"], catalog),
    );
  });
});
