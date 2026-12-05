import type {
  AnalyzeResponse,
  PlanResponse,
  RoadmapResponse,
  SampleInput,
} from "../schema/api";
import type {
  AnalysisOutput,
  CatalogItem,
  PlanItem,
  Roadmap,
  RoadmapInput,
  ValidatedAnalysis,
  ValidatedPlan,
} from "../schema/types";
import type { LlmClient } from "./llm";

/** data/sample/ 캐시. 파일이 없으면 해당 필드가 비어 있다. */
export interface SampleData {
  input?: SampleInput;
  analyze?: AnalyzeResponse;
  plan?: Record<string, PlanResponse>;
  roadmap?: RoadmapResponse;
}

export interface AppValidators {
  validateAnalysis: (output: AnalysisOutput, resumeText: string) => ValidatedAnalysis;
  validatePlan: (
    items: PlanItem[],
    requirementIds: string[],
    catalog: CatalogItem[],
  ) => ValidatedPlan;
}

export type BuildRoadmapFn = (input: RoadmapInput) => Roadmap;

export type RoadmapDep = BuildRoadmapFn | { buildRoadmap: BuildRoadmapFn };

export interface AppDeps {
  llm?: LlmClient;
  catalog?: CatalogItem[];
  validators?: AppValidators;
  roadmap?: RoadmapDep;
  sample?: SampleData;
}
