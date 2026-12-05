// 0단계 stub — 시그니처 고정. 구현은 에이전트 C가 채운다. A는 import해서 호출만 한다.
import type {
  AnalysisOutput,
  CatalogItem,
  PlanItem,
  ValidatedAnalysis,
  ValidatedPlan,
  ValidatedRequirement,
  Verdict,
} from "../schema/types";
import { normalizeText } from "./normalize";

function downgradeVerdict(verdict: Verdict): Verdict {
  if (verdict === "충족") return "부분충족";
  if (verdict === "부분충족") return "누락";
  return "누락";
}

/** V1 원문 인용 일치 검증 */
export function validateAnalysis(output: AnalysisOutput, resumeText: string): ValidatedAnalysis {
  const normalizedResume = normalizeText(resumeText);

  const requirements: ValidatedRequirement[] = output.requirements.map((r) => {
    const original_verdict = r.verdict;

    if (r.verdict === "누락") {
      return {
        requirement_id: r.requirement_id,
        text: r.text,
        type: r.type,
        verdict: "누락",
        evidence_quote: r.evidence_quote,
        badge: "보완 필요",
        original_verdict,
        downgraded: false,
      };
    }

    const normalizedQuote = r.evidence_quote !== null ? normalizeText(r.evidence_quote) : "";
    const matched = normalizedQuote.length > 0 && normalizedResume.includes(normalizedQuote);

    if (matched) {
      return {
        requirement_id: r.requirement_id,
        text: r.text,
        type: r.type,
        verdict: r.verdict,
        evidence_quote: r.evidence_quote,
        badge: "원문 근거 일치",
        original_verdict,
        downgraded: false,
      };
    }

    return {
      requirement_id: r.requirement_id,
      text: r.text,
      type: r.type,
      verdict: downgradeVerdict(r.verdict),
      evidence_quote: r.evidence_quote,
      badge: "보완 필요",
      original_verdict,
      downgraded: true,
    };
  });

  return { requirements };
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
