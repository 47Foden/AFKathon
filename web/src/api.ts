import type {
  AnalyzeRequest,
  AnalyzeResponse,
  PlanRequest,
  PlanResponse,
  RoadmapRequest,
  RoadmapResponse,
  ApiError,
} from "../../schema/api";
import { buildRoadmap } from "../../roadmap";
import sampleAnalysis from "../../data/sample/analyze.json";
import samplePlans from "../../data/sample/plan.json";
import sampleRoadmap from "../../data/sample/roadmap.json";

const cachedAnalysis = sampleAnalysis as AnalyzeResponse;
const cachedPlans = new Map(Object.entries(samplePlans as Record<string, PlanResponse>));
const cachedRoadmap = sampleRoadmap as RoadmapResponse;

function cachedPlan(requirementId: string): PlanResponse {
  return cachedPlans.get(requirementId) ?? {
    source: "cache",
    removed: { untraceable: 0, unknown_resource: 0 },
    plan_items: [],
  };
}

export class ApiClientError extends Error {
  code: ApiError["error"]["code"];
  constructor(code: ApiError["error"]["code"], message: string) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
  }
}

let testModeOverride: "mock" | "real" | null = null;

export function setApiModeForTest(mode: "mock" | "real" | null) {
  testModeOverride = mode;
}

export function getApiMode(): "mock" | "real" {
  if (testModeOverride) return testModeOverride;
  if (typeof process !== "undefined" && process.env?.VITE_API_MODE) {
    return process.env.VITE_API_MODE === "mock" ? "mock" : "real";
  }
  if (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_MODE) {
    return import.meta.env.VITE_API_MODE === "mock" ? "mock" : "real";
  }
  return "real";
}

const TIMEOUT_MS = 15000;

async function requestWithTimeout<T>(
  url: string,
  body: unknown,
  timeoutMs: number = TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      if (data && typeof data === "object" && "error" in data) {
        const errObj = (data as ApiError).error;
        throw new ApiClientError(errObj.code, errObj.message);
      }
      throw new ApiClientError(
        "INTERNAL",
        `서버 오류가 발생했습니다. (HTTP ${res.status})`
      );
    }

    if (data && typeof data === "object" && "error" in data) {
      const errObj = (data as ApiError).error;
      throw new ApiClientError(errObj.code, errObj.message);
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new ApiClientError("LLM_BAD_OUTPUT", "서버 응답을 읽을 수 없습니다.");
    }
    return data as T;
  } catch (err: unknown) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    if (err && typeof err === "object" && "name" in err && (err as { name: string }).name === "AbortError") {
      throw new ApiClientError(
        "LLM_TIMEOUT",
        "서버 응답 시간이 초과되었습니다 (15초)."
      );
    }
    throw new ApiClientError(
      "INTERNAL",
      "서버에 연결할 수 없습니다. 연결 상태를 확인해 주세요."
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function analyze(req: AnalyzeRequest): Promise<AnalyzeResponse> {
  if (getApiMode() === "mock") {
    return cachedAnalysis;
  }

  try {
    return await requestWithTimeout<AnalyzeResponse>("/api/analyze", req);
  } catch (error) {
    if (req.sample) {
      return cachedAnalysis;
    }
    throw error;
  }
}

export async function plan(req: PlanRequest): Promise<PlanResponse> {
  if (getApiMode() === "mock") return cachedPlan(req.requirement_id);

  try {
    return await requestWithTimeout<PlanResponse>("/api/plan", req);
  } catch (error) {
    if (req.sample) return cachedPlan(req.requirement_id);
    throw error;
  }
}

const cachedRoadmapItems = [...cachedRoadmap.scheduled, ...cachedRoadmap.over_deadline];
const cachedPlanItems = new Map(
  [...cachedPlans.values()].flatMap((plan) => plan.plan_items).map((item) => [item.item_id, item]),
);

function sampleRoadmapFor(req: RoadmapRequest): RoadmapResponse {
  const selectedIds = new Set(req.items.map((item) => item.item_id));
  const matchesCache = req.weeks === cachedRoadmap.weeks
    && req.hours_per_week === cachedRoadmap.hours_per_week
    && req.removed_total === cachedRoadmap.removed_total
    && req.requirements === cachedAnalysis.requirements
    && req.items.length === cachedRoadmapItems.length
    && cachedRoadmapItems.every((item) => selectedIds.has(item.item_id))
    && req.items.every((item) => cachedPlanItems.get(item.item_id) === item);

  return matchesCache ? cachedRoadmap : buildRoadmap(req);
}

export async function roadmap(req: RoadmapRequest, sample = false): Promise<RoadmapResponse> {
  if (getApiMode() === "mock") return sampleRoadmapFor(req);

  try {
    return await requestWithTimeout<RoadmapResponse>("/api/roadmap", req);
  } catch (error) {
    if (sample) return sampleRoadmapFor(req);
    throw error;
  }
}
