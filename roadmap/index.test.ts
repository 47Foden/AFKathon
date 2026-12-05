import { describe, expect, it } from "vitest";
import type { CatalogItem, RoadmapInput, ValidatedPlanItem, ValidatedRequirement } from "../schema/types";
import { buildRoadmap } from "./index";

function makeCatalog(id: string, estHours = 5): CatalogItem {
  return {
    resource_id: id,
    title: `자료 ${id}`,
    type: "강의",
    url: `https://example.com/${id}`,
    tags: ["Backend"],
    est_hours: estHours,
    checked_at: "2026-12-01",
  };
}

function makeItem(
  item_id: string,
  requirement_id: string,
  est_hours: number,
  resourceId = "C01",
): ValidatedPlanItem {
  return {
    item_id,
    requirement_id,
    resource_id: resourceId,
    proof_of_skill: `${item_id} 완료 증빙`,
    est_hours,
    why: `${requirement_id} 보완`,
    resource: makeCatalog(resourceId, est_hours),
  };
}

function makeReq(
  requirement_id: string,
  type: "필수" | "우대",
  verdict: "충족" | "부분충족" | "누락",
  text = `${requirement_id} 요건`,
): ValidatedRequirement {
  return {
    requirement_id,
    text,
    type,
    verdict,
    evidence_quote: verdict === "누락" ? null : "이력 문장",
    badge: verdict === "누락" ? "보완 필요" : "원문 근거 일치",
    original_verdict: verdict,
    downgraded: false,
  };
}

describe("buildRoadmap", () => {
  it("주당 시간보다 큰 항목은 여러 주에 걸쳐 배치된다", () => {
    const input: RoadmapInput = {
      requirements: [makeReq("R1", "필수", "누락")],
      items: [makeItem("R1-1", "R1", 25)],
      weeks: 4,
      hours_per_week: 10,
      removed_total: 2,
    };

    const roadmap = buildRoadmap(input);
    expect(roadmap.scheduled).toHaveLength(1);
    expect(roadmap.scheduled[0]).toMatchObject({
      item_id: "R1-1",
      start_week: 1,
      end_week: 3,
      score: 6,
    });
    expect(roadmap.over_deadline).toHaveLength(0);
    expect(roadmap.checklist).toEqual([
      {
        item_id: "R1-1",
        text: "R1-1 완료 증빙",
        requirement_text: "R1 요건",
      },
    ]);
    expect(roadmap.removed_total).toBe(2);
  });

  it("정확히 주당 시간만큼인 항목은 해당 주차 경계 안에서 끝난다", () => {
    const input: RoadmapInput = {
      requirements: [makeReq("R1", "필수", "누락"), makeReq("R2", "필수", "부분충족")],
      items: [makeItem("R1-1", "R1", 10), makeItem("R2-1", "R2", 10)],
      weeks: 2,
      hours_per_week: 10,
      removed_total: 0,
    };

    const roadmap = buildRoadmap(input);
    expect(roadmap.scheduled.map((s) => [s.item_id, s.start_week, s.end_week])).toEqual([
      ["R1-1", 1, 1],
      ["R2-1", 2, 2],
    ]);
    expect(roadmap.over_deadline).toHaveLength(0);
  });

  it("남은 기간을 초과하는 항목은 over_deadline으로 보내고, 이후 항목도 시간축은 계속 이어간다", () => {
    const input: RoadmapInput = {
      requirements: [
        makeReq("R1", "필수", "누락"), // score 6
        makeReq("R2", "우대", "누락"), // score 2
        makeReq("R3", "필수", "충족"), // score 0
      ],
      items: [
        makeItem("R1-1", "R1", 15), // [0, 15) -> 1~2주 (scheduled)
        makeItem("R2-1", "R2", 10), // [15, 25) -> 2~3주 (weeks=2 초과 -> over_deadline)
        makeItem("R3-1", "R3", 5), // [25, 30) -> 3~3주 (시간축 계속 이어짐 -> over_deadline)
      ],
      weeks: 2,
      hours_per_week: 10,
      removed_total: 1,
    };

    const roadmap = buildRoadmap(input);
    expect(roadmap.scheduled.map((s) => s.item_id)).toEqual(["R1-1"]);
    expect(roadmap.over_deadline.map((o) => [o.item_id, o.start_week, o.end_week])).toEqual([
      ["R2-1", 2, 3],
      ["R3-1", 3, 3],
    ]);
    expect(roadmap.checklist).toHaveLength(1);
    expect(roadmap.checklist[0].item_id).toBe("R1-1");
  });

  it("항목이 0개여도 빈 배열들과 메타데이터를 정상 반환한다", () => {
    const input: RoadmapInput = {
      requirements: [makeReq("R1", "필수", "누락")],
      items: [],
      weeks: 4,
      hours_per_week: 10,
      removed_total: 3,
    };

    expect(buildRoadmap(input)).toEqual({
      weeks: 4,
      hours_per_week: 10,
      scheduled: [],
      over_deadline: [],
      checklist: [],
      removed_total: 3,
    });
  });

  it("동점일 때 requirement_id 숫자 오름차순(R2 < R10) → item_id 오름차순으로 정렬한다", () => {
    const input: RoadmapInput = {
      requirements: [
        makeReq("R10", "필수", "부분충족"),
        makeReq("R2", "필수", "부분충족"),
        makeReq("R1", "필수", "충족"),
      ],
      items: [
        makeItem("R1-1", "R1", 4),
        makeItem("R10-1", "R10", 4),
        makeItem("R2-2", "R2", 4),
        makeItem("R2-1", "R2", 4),
      ],
      weeks: 4,
      hours_per_week: 10,
      removed_total: 0,
    };

    const roadmap = buildRoadmap(input);
    expect(roadmap.scheduled.map((s) => s.item_id)).toEqual([
      "R2-1",
      "R2-2",
      "R10-1",
      "R1-1",
    ]);
    expect(roadmap.scheduled[3].score).toBe(0);
  });

  it("요건 문장을 찾을 수 없는 항목은 버리지 않고 requirement_text를 빈 문자열로 둔다", () => {
    const input: RoadmapInput = {
      requirements: [makeReq("R1", "필수", "누락")],
      items: [makeItem("R1-1", "R1", 4), makeItem("R404-1", "R404", 4)],
      weeks: 4,
      hours_per_week: 10,
      removed_total: 0,
    };

    const roadmap = buildRoadmap(input);
    expect(roadmap.scheduled.map((s) => s.item_id)).toEqual(["R1-1", "R404-1"]);
    expect(roadmap.scheduled[1].requirement_text).toBe("");
    expect(roadmap.scheduled[1].score).toBe(0);
    expect(roadmap.checklist[1]).toEqual({
      item_id: "R404-1",
      text: "R404-1 완료 증빙",
      requirement_text: "",
    });
  });

  describe("입력 방어", () => {
    it("weeks가 0 이하이거나 유한한 숫자가 아니면 명확한 Error를 던진다", () => {
      expect(() =>
        buildRoadmap({
          requirements: [],
          items: [],
          weeks: 0,
          hours_per_week: 10,
          removed_total: 0,
        }),
      ).toThrowError(/weeks/);

      expect(() =>
        buildRoadmap({
          requirements: [],
          items: [],
          weeks: -2,
          hours_per_week: 10,
          removed_total: 0,
        }),
      ).toThrowError(/weeks/);
    });

    it("hours_per_week가 0 이하이면 명확한 Error를 던진다", () => {
      expect(() =>
        buildRoadmap({
          requirements: [],
          items: [],
          weeks: 4,
          hours_per_week: 0,
          removed_total: 0,
        }),
      ).toThrowError(/hours_per_week/);

      expect(() =>
        buildRoadmap({
          requirements: [],
          items: [],
          weeks: 4,
          hours_per_week: -5,
          removed_total: 0,
        }),
      ).toThrowError(/hours_per_week/);
    });

    it("항목의 est_hours가 음수이거나 NaN이면 명확한 Error를 던진다", () => {
      expect(() =>
        buildRoadmap({
          requirements: [makeReq("R1", "필수", "누락")],
          items: [makeItem("R1-1", "R1", -3)],
          weeks: 4,
          hours_per_week: 10,
          removed_total: 0,
        }),
      ).toThrowError(/est_hours/);

      expect(() =>
        buildRoadmap({
          requirements: [makeReq("R1", "필수", "누락")],
          items: [makeItem("R1-1", "R1", Number.NaN)],
          weeks: 4,
          hours_per_week: 10,
          removed_total: 0,
        }),
      ).toThrowError(/est_hours/);
    });

    it("removed_total이 음수이면 명확한 Error를 던진다", () => {
      expect(() =>
        buildRoadmap({
          requirements: [],
          items: [],
          weeks: 4,
          hours_per_week: 10,
          removed_total: -1,
        }),
      ).toThrowError(/removed_total/);
    });
  });
});
