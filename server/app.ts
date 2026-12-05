import express, { type Express } from "express";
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

export interface AppDeps {
  llm?: LlmClient;
  catalog?: CatalogItem[];
  validators?: AppValidators;
  roadmap?: ((input: RoadmapInput) => Roadmap) | { buildRoadmap: (input: RoadmapInput) => Roadmap };
  sample?: SampleData;
}

export function createApp(_deps: AppDeps = {}): Express {
  const app = express();

  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  return app;
}
