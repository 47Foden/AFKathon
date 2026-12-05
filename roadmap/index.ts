// 0단계 stub — 시그니처 고정. 구현은 에이전트 C가 채운다. A는 import해서 호출만 한다.
import type { Roadmap, RoadmapInput, RoadmapItem } from "../schema/types";

/** 규칙 기반 주차 배치 (stub: 모두 1주차에 배치) */
export function buildRoadmap(input: RoadmapInput): Roadmap {
  const reqById = new Map(input.requirements.map((r) => [r.requirement_id, r]));
  const scheduled: RoadmapItem[] = input.items.map((i) => {
    const r = reqById.get(i.requirement_id);
    return {
      ...i,
      requirement_text: r?.text ?? "",
      requirement_type: r?.type ?? "우대",
      score: 0,
      start_week: 1,
      end_week: 1,
    };
  });
  return {
    weeks: input.weeks,
    hours_per_week: input.hours_per_week,
    scheduled,
    over_deadline: [],
    checklist: scheduled.map((s) => ({
      item_id: s.item_id,
      text: s.proof_of_skill,
      requirement_text: s.requirement_text,
    })),
    removed_total: input.removed_total,
  };
}
