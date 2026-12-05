import type { RequestHandler } from "express";
import type { RoadmapResponse } from "../../schema/api";
import type { CatalogItem, RoadmapInput, ValidatedPlanItem } from "../../schema/types";
import type { AppDeps, BuildRoadmapFn, RoadmapDep, SampleData } from "../deps";
import { badRequest, internalError } from "../errors";
import {
  isSampleRequest,
  parseBody,
  ROADMAP_FALLBACK_MESSAGE,
  RoadmapRequestSchema,
  type ParsedRoadmapRequest,
} from "../requests";

export function resolveBuildRoadmap(dep: RoadmapDep | undefined): BuildRoadmapFn | undefined {
  if (!dep) return undefined;
  return typeof dep === "function" ? dep : dep.buildRoadmap;
}

/** data/sample/roadmap.json 캐시 응답 */
export function sampleRoadmapResponse(sample: SampleData | undefined): RoadmapResponse {
  if (!sample?.roadmap) {
    throw internalError("예시 로드맵 데이터를 불러오지 못했습니다.");
  }
  return structuredClone(sample.roadmap);
}

/**
 * 요청을 로드맵 엔진 입력으로 바꾼다.
 * - 같은 `item_id`가 여러 번 오면 처음 것만 쓴다.
 * - 항목의 `requirement_id`가 분석 결과에 없으면 거절한다(요건 추적성).
 * - `resource`는 클라이언트 값을 버리고 카탈로그에서 다시 붙인다. 카탈로그에 없으면 거절한다(자료 실재성).
 */
export function toRoadmapInput(body: ParsedRoadmapRequest, catalog: CatalogItem[]): RoadmapInput {
  if (body.items.length > 0 && catalog.length === 0) {
    throw internalError("자료 카탈로그를 불러오지 못했습니다.");
  }

  const requirementIds = new Set(body.requirements.map((r) => r.requirement_id));
  const catalogById = new Map(catalog.map((c) => [c.resource_id, c]));
  const seen = new Set<string>();
  const items: ValidatedPlanItem[] = [];

  for (const item of body.items) {
    if (seen.has(item.item_id)) continue;
    seen.add(item.item_id);

    if (!requirementIds.has(item.requirement_id)) {
      throw badRequest(
        "분석 결과에 없는 요건에 연결된 항목이 있습니다. 학습 계획을 다시 받아 주세요.",
      );
    }
    const resource = catalogById.get(item.resource_id);
    if (!resource) {
      throw badRequest("카탈로그에 없는 자료가 포함되어 있습니다. 학습 계획을 다시 받아 주세요.");
    }

    items.push({
      item_id: item.item_id,
      requirement_id: item.requirement_id,
      resource_id: item.resource_id,
      proof_of_skill: item.proof_of_skill,
      est_hours: item.est_hours,
      why: item.why,
      resource: structuredClone(resource),
    });
  }

  return {
    requirements: body.requirements,
    items,
    weeks: body.weeks,
    hours_per_week: body.hours_per_week,
    removed_total: body.removed_total,
  };
}

export function createRoadmapHandler(
  deps: Pick<AppDeps, "roadmap" | "catalog" | "sample">,
): RequestHandler {
  const buildRoadmap = resolveBuildRoadmap(deps.roadmap);

  function compute(rawBody: unknown): RoadmapResponse {
    const body = parseBody(RoadmapRequestSchema, rawBody, ROADMAP_FALLBACK_MESSAGE);
    if (!buildRoadmap) {
      throw internalError("로드맵 엔진이 설정되지 않았습니다.");
    }
    return buildRoadmap(toRoadmapInput(body, deps.catalog ?? []));
  }

  return (req, res) => {
    if (isSampleRequest(req.body)) {
      // 예시 플로우: 입력이 온전하면 규칙 엔진으로 계산하고(LLM 없음, 결정론적),
      // 입력이 없거나 계산 중 오류가 나면 data/sample/roadmap.json 캐시로 대체한다.
      try {
        res.json(compute(req.body));
      } catch (err) {
        if (!deps.sample?.roadmap) throw err;
        res.json(sampleRoadmapResponse(deps.sample));
      }
      return;
    }

    res.json(compute(req.body));
  };
}
