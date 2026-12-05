// PathGuard API 계약 — 0단계 고정.
import type {
  RemovedCounts,
  Roadmap,
  RoadmapInput,
  ValidatedPlanItem,
  ValidatedRequirement,
} from "./types";

export type Source = "llm" | "cache";

export interface AnalyzeRequest {
  jds: string[]; // 1~3개
  resume: string;
  weeks: number;
  hours_per_week: number;
  sample?: boolean; // true면 data/sample 캐시로 응답 (LLM 호출 없음)
}

export interface AnalyzeResponse {
  requirements: ValidatedRequirement[];
  source: Source;
}

export interface PlanRequest {
  requirement_id: string;
  requirements: ValidatedRequirement[]; // 분석 결과 전체 (서버는 상태를 저장하지 않는다)
  resume: string;
  sample?: boolean;
}

export interface PlanResponse {
  plan_items: ValidatedPlanItem[];
  removed: RemovedCounts;
  source: Source;
}

export type RoadmapRequest = RoadmapInput;
export type RoadmapResponse = Roadmap;

export interface ApiError {
  error: {
    code: "BAD_REQUEST" | "LLM_TIMEOUT" | "LLM_BAD_OUTPUT" | "INTERNAL";
    message: string; // 사용자에게 보여줄 한국어 안내
  };
}

export interface SampleInput {
  jds: string[];
  resume: string;
  weeks: number;
  hours_per_week: number;
}

/**
 * data/sample/ 파일 구성 (0단계 고정, 사람이 작성)
 *   input.json    : SampleInput
 *   analyze.json  : AnalyzeResponse (source: "cache")
 *   plan.json     : Record<requirement_id, PlanResponse>  — 누락·부분충족 요건마다 하나
 *   roadmap.json  : RoadmapResponse — plan.json의 항목을 모두 추가했을 때의 결과
 */
