import type { RequestHandler } from "express";
import type { PlanResponse } from "../../schema/api";
import type { PlanItem } from "../../schema/types";
import { PlanOutputSchema } from "../../schema/zod";
import type { AppDeps, SampleData } from "../deps";
import { badRequest, internalError } from "../errors";
import { buildPlanPrompt } from "../prompts/plan";
import {
  isSampleRequest,
  parseBody,
  PlanRequestSchema,
  readSampleRequirementId,
  REQUIREMENTS_FALLBACK_MESSAGE,
} from "../requests";

/** data/sample/plan.json[requirement_id] 캐시 응답 (LLM 호출 없음) */
export function samplePlanResponse(
  sample: SampleData | undefined,
  requirementId: string,
): PlanResponse {
  if (!sample?.plan) {
    throw internalError("예시 학습 계획 데이터를 불러오지 못했습니다.");
  }
  const cached = Object.hasOwn(sample.plan, requirementId) ? sample.plan[requirementId] : undefined;
  if (!cached) {
    throw badRequest(
      "예시 데이터에는 이 요건의 학습 계획이 없습니다. 누락·부분충족 요건을 골라 주세요.",
    );
  }
  return { ...structuredClone(cached), source: "cache" };
}

/**
 * LLM이 낸 항목의 `item_id`를 `{대상 requirement_id}-{n}`으로 다시 매기고, 스키마 필드만 남긴다.
 * 항목의 `requirement_id`는 LLM이 낸 그대로 둔다. JD에 없는 요건을 가리키면 V2가 제거해야 하기 때문이다.
 * 제목·URL 같은 여분 필드는 여기서 버린다(자료 정보는 카탈로그에서만 가져온다).
 */
export function renumberPlanItems(items: PlanItem[], targetRequirementId: string): PlanItem[] {
  return items.map((item, idx) => ({
    item_id: `${targetRequirementId}-${idx + 1}`,
    requirement_id: item.requirement_id,
    resource_id: item.resource_id,
    proof_of_skill: item.proof_of_skill,
    est_hours: item.est_hours,
    why: item.why,
  }));
}

export function createPlanHandler(
  deps: Pick<AppDeps, "llm" | "validators" | "catalog" | "sample">,
): RequestHandler {
  return async (req, res) => {
    if (isSampleRequest(req.body)) {
      const requirementId = readSampleRequirementId(req.body);
      res.json(samplePlanResponse(deps.sample, requirementId));
      return;
    }

    const body = parseBody(PlanRequestSchema, req.body, REQUIREMENTS_FALLBACK_MESSAGE);
    const target = body.requirements.find((r) => r.requirement_id === body.requirement_id);
    if (!target) {
      throw badRequest("요청한 요건이 분석 결과에 없습니다. 갭 분석을 다시 실행해 주세요.");
    }
    if (target.verdict === "충족") {
      throw badRequest("이미 충족한 요건에는 학습 계획이 필요하지 않습니다.");
    }
    if (!deps.llm) {
      throw internalError("AI 학습 계획 기능이 설정되지 않았습니다.");
    }
    if (!deps.validators) {
      throw internalError("근거 검증기가 설정되지 않았습니다.");
    }
    const catalog = deps.catalog ?? [];
    if (catalog.length === 0) {
      throw internalError("자료 카탈로그를 불러오지 못했습니다.");
    }

    const output = await deps.llm.generateJson(
      buildPlanPrompt({ requirement: target, catalog, resume: body.resume }),
      PlanOutputSchema,
    );
    const items = renumberPlanItems(output.plan_items, target.requirement_id);
    const requirementIds = body.requirements.map((r) => r.requirement_id);
    const validated = deps.validators.validatePlan(items, requirementIds, catalog);

    const response: PlanResponse = {
      plan_items: validated.plan_items,
      removed: validated.removed,
      source: "llm",
    };
    res.json(response);
  };
}
