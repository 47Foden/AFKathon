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

/** V2 요건 추적성, V3 자료 실재성 검증 */
export function validatePlan(
  items: PlanItem[],
  requirementIds: string[],
  catalog: CatalogItem[],
): ValidatedPlan {
  const validReqIds = new Set(requirementIds);
  const catalogById = new Map(catalog.map((c) => [c.resource_id, c]));

  const plan_items: ValidatedPlan["plan_items"] = [];
  let untraceable = 0;
  let unknown_resource = 0;

  for (const item of items) {
    if (!validReqIds.has(item.requirement_id)) {
      untraceable += 1;
      continue;
    }

    const resource = catalogById.get(item.resource_id);
    if (!resource) {
      unknown_resource += 1;
      continue;
    }

    // 입력 객체에 title·url 등 여분 필드가 섞여 있어도 스키마 필드만 복사한다.
    plan_items.push({
      item_id: item.item_id,
      requirement_id: item.requirement_id,
      resource_id: item.resource_id,
      proof_of_skill: item.proof_of_skill,
      est_hours: item.est_hours,
      why: item.why,
      resource,
    });
  }

  return {
    plan_items,
    removed: { untraceable, unknown_resource },
  };
}
