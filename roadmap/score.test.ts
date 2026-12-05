import { describe, expect, it } from "vitest";
import {
  compareRequirementId,
  compareRoadmapOrder,
  computePriorityScore,
  type ScoredEntry,
} from "./score";

describe("computePriorityScore", () => {
  it("유형 가중치(필수 3, 우대 1) × 판정 가중치(누락 2, 부분충족 1)를 계산한다", () => {
    expect(computePriorityScore("필수", "누락")).toBe(6);
    expect(computePriorityScore("필수", "부분충족")).toBe(3);
    expect(computePriorityScore("우대", "누락")).toBe(2);
    expect(computePriorityScore("우대", "부분충족")).toBe(1);
  });

  it("판정이 충족인 경우 점수는 0이다", () => {
    expect(computePriorityScore("필수", "충족")).toBe(0);
    expect(computePriorityScore("우대", "충족")).toBe(0);
  });
});

describe("compareRequirementId", () => {
  it("숫자 기준으로 정렬해 R2가 R10보다 앞에 온다", () => {
    const ids = ["R10", "R2", "R1", "R20", "R3"];
    expect([...ids].sort(compareRequirementId)).toEqual(["R1", "R2", "R3", "R10", "R20"]);
  });

  it("접두사가 다르면 코드포인트 순으로 정렬한다", () => {
    const ids = ["B2", "A10", "A2"];
    expect([...ids].sort(compareRequirementId)).toEqual(["A2", "A10", "B2"]);
  });
});

describe("compareRoadmapOrder", () => {
  it("점수 내림차순 → requirement_id 숫자 오름차순 → item_id 오름차순으로 정렬한다", () => {
    const entries: ScoredEntry[] = [
      { score: 0, requirement_id: "R1", item_id: "R1-1" },
      { score: 3, requirement_id: "R10", item_id: "R10-1" },
      { score: 3, requirement_id: "R2", item_id: "R2-2" },
      { score: 3, requirement_id: "R2", item_id: "R2-1" },
      { score: 6, requirement_id: "R5", item_id: "R5-1" },
    ];

    expect([...entries].sort(compareRoadmapOrder)).toEqual([
      { score: 6, requirement_id: "R5", item_id: "R5-1" },
      { score: 3, requirement_id: "R2", item_id: "R2-1" },
      { score: 3, requirement_id: "R2", item_id: "R2-2" },
      { score: 3, requirement_id: "R10", item_id: "R10-1" },
      { score: 0, requirement_id: "R1", item_id: "R1-1" },
    ]);
  });
});
