// 0단계 stub — 시그니처 고정. 구현은 에이전트 C가 채운다. A는 import해서 호출만 한다.
import type {
  AnalysisOutput,
  CatalogItem,
  PlanItem,
  ValidatedAnalysis,
  ValidatedPlan,
} from "../schema/types";

/** V1 원문 인용 일치 (stub: 검사 없이 통과) */
export function validateAnalysis(output: AnalysisOutput, _resumeText: string): ValidatedAnalysis {
  return {
    requirements: output.requirements.map((r) => ({
      ...r,
      badge: r.evidence_quote ? "원문 근거 일치" : "보완 필요",
      original_verdict: r.verdict,
      downgraded: false,
    })),
  };
}

/** V2 요건 추적성, V3 자료 실재성 (stub: V3만 단순 적용) */
export function validatePlan(
  items: PlanItem[],
  _requirementIds: string[],
  catalog: CatalogItem[],
): ValidatedPlan {
  const byId = new Map(catalog.map((c) => [c.resource_id, c]));
  const plan_items = items
    .filter((i) => byId.has(i.resource_id))
    .map((i) => ({ ...i, resource: byId.get(i.resource_id)! }));
  return {
    plan_items,
    removed: { untraceable: 0, unknown_resource: items.length - plan_items.length },
  };
}
