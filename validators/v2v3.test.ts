import { describe, expect, it } from "vitest";
import type { CatalogItem, PlanItem } from "../schema/types";
import { validatePlan } from "./index";

const CATALOG: CatalogItem[] = [
  {
    resource_id: "C01",
    title: "Spring Boot 공식 가이드",
    type: "공식 문서",
    url: "https://spring.io/guides",
    tags: ["Spring", "Java"],
    est_hours: 4,
    checked_at: "2026-12-01",
  },
  {
    resource_id: "C02",
    title: "Docker 입문 실습",
    type: "실습",
    url: "https://docs.docker.com/get-started/",
    tags: ["Docker", "배포"],
    est_hours: 6,
    checked_at: "2026-12-01",
  },
];

describe("validatePlan (V2 요건 추적성 · V3 자료 실재성)", () => {
  it("JD에 없는 requirement_id는 제거하고 untraceable을 증가시킨다 (V2)", () => {
    const items: PlanItem[] = [
      {
        item_id: "R99-1",
        requirement_id: "R99",
        resource_id: "C01",
        proof_of_skill: "예제 API 구현",
        est_hours: 4,
        why: "JD에 없는 요건 함정",
      },
      {
        item_id: "R1-1",
        requirement_id: "R1",
        resource_id: "C01",
        proof_of_skill: "REST API 완성",
        est_hours: 4,
        why: "유효한 요건",
      },
    ];

    const result = validatePlan(items, ["R1"], CATALOG);
    expect(result.plan_items).toHaveLength(1);
    expect(result.plan_items[0].item_id).toBe("R1-1");
    expect(result.removed).toEqual({ untraceable: 1, unknown_resource: 0 });
  });

  it("카탈로그에 없는 resource_id는 제거하고 unknown_resource를 증가시킨다 (V3)", () => {
    const items: PlanItem[] = [
      {
        item_id: "R1-1",
        requirement_id: "R1",
        resource_id: "C999",
        proof_of_skill: "가짜 강의 완강",
        est_hours: 5,
        why: "존재하지 않는 자료 함정",
      },
    ];

    const result = validatePlan(items, ["R1"], CATALOG);
    expect(result.plan_items).toHaveLength(0);
    expect(result.removed).toEqual({ untraceable: 0, unknown_resource: 1 });
  });

  it("V2와 V3를 동시에 위반하면 V2(untraceable)로만 집계한다", () => {
    const items: PlanItem[] = [
      {
        item_id: "R99-1",
        requirement_id: "R99",
        resource_id: "C999",
        proof_of_skill: "둘 다 위반",
        est_hours: 3,
        why: "동시 위반 케이스",
      },
    ];

    const result = validatePlan(items, ["R1"], CATALOG);
    expect(result.plan_items).toHaveLength(0);
    expect(result.removed).toEqual({ untraceable: 1, unknown_resource: 0 });
  });

  it("LLM이 제목·URL 등 임의 필드를 섞어 보내도 결과에서 제외하고 카탈로그 resource만 부착한다", () => {
    const pollutedItem = {
      item_id: "R1-1",
      requirement_id: "R1",
      resource_id: "C02",
      proof_of_skill: "컨테이너 실행 캡처",
      est_hours: 6,
      why: "도커 학습",
      title: "LLM이 지어낸 가짜 강의 제목",
      url: "https://fake.example.com/docker",
      extra: "unexpected",
    } as unknown as PlanItem;

    const result = validatePlan([pollutedItem], ["R1"], CATALOG);
    expect(result.plan_items).toHaveLength(1);
    const out = result.plan_items[0] as unknown as Record<string, unknown>;
    expect(out.title).toBeUndefined();
    expect(out.url).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(result.plan_items[0].resource).toEqual(CATALOG[1]);
  });

  it("통과한 항목들의 입력 순서를 그대로 유지한다", () => {
    const items: PlanItem[] = [
      {
        item_id: "R2-1",
        requirement_id: "R2",
        resource_id: "C02",
        proof_of_skill: "도커 파일 작성",
        est_hours: 6,
        why: "먼저 입력됨",
      },
      {
        item_id: "R99-1",
        requirement_id: "R99",
        resource_id: "C01",
        proof_of_skill: "제거됨",
        est_hours: 2,
        why: "V2 제거",
      },
      {
        item_id: "R1-1",
        requirement_id: "R1",
        resource_id: "C01",
        proof_of_skill: "가이드 실습",
        est_hours: 4,
        why: "나중에 입력됨",
      },
    ];

    const result = validatePlan(items, ["R1", "R2"], CATALOG);
    expect(result.plan_items.map((p) => p.item_id)).toEqual(["R2-1", "R1-1"]);
    expect(result.removed).toEqual({ untraceable: 1, unknown_resource: 0 });
  });
});
