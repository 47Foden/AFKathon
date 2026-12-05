// 0단계 stub — 시그니처 고정. 구현은 에이전트 C가 채운다. A는 import해서 호출만 한다.
import type { ChecklistEntry, Roadmap, RoadmapInput, RoadmapItem } from "../schema/types";
import { compareRoadmapOrder, computePriorityScore } from "./score";

/** 규칙 기반 주차 배치: 결정론적 우선순위 정렬 후 연속 시간축에 배치한다. */
export function buildRoadmap(input: RoadmapInput): Roadmap {
  const reqById = new Map(input.requirements.map((r) => [r.requirement_id, r]));

  const scoredItems: RoadmapItem[] = input.items.map((item) => {
    const req = reqById.get(item.requirement_id);
    const requirement_text = req?.text ?? "";
    const requirement_type = req?.type ?? "우대";
    const score = req ? computePriorityScore(req.type, req.verdict) : 0;

    return {
      ...item,
      requirement_text,
      requirement_type,
      score,
      start_week: 1,
      end_week: 1,
    };
  });

  scoredItems.sort(compareRoadmapOrder);

  const scheduled: RoadmapItem[] = [];
  const over_deadline: RoadmapItem[] = [];
  let cursorHours = 0;

  for (const item of scoredItems) {
    const startHours = cursorHours;
    const endHours = cursorHours + item.est_hours;
    cursorHours = endHours;

    const start_week = Math.floor(startHours / input.hours_per_week) + 1;
    const end_week =
      item.est_hours === 0
        ? start_week
        : Math.floor((endHours - 0.0001) / input.hours_per_week) + 1;

    const placed: RoadmapItem = {
      ...item,
      start_week,
      end_week,
    };

    if (end_week > input.weeks) {
      over_deadline.push(placed);
    } else {
      scheduled.push(placed);
    }
  }

  const checklist: ChecklistEntry[] = scheduled.map((s) => ({
    item_id: s.item_id,
    text: s.proof_of_skill,
    requirement_text: s.requirement_text,
  }));

  return {
    weeks: input.weeks,
    hours_per_week: input.hours_per_week,
    scheduled,
    over_deadline,
    checklist,
    removed_total: input.removed_total,
  };
}
