import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  AnalyzeResponse,
  PlanResponse,
  RoadmapResponse,
  SampleInput,
} from "../schema/api";
import type { CatalogItem } from "../schema/types";
import { CatalogSchema } from "../schema/zod";
import { buildRoadmap } from "../roadmap/index";
import { validateAnalysis, validatePlan } from "../validators/index";
import { createApp, type AppDeps, type SampleData } from "./app";
import { createGeminiLlmClient } from "./llm";

function readJsonIfExists<T>(filePath: string): T | undefined {
  if (!fs.existsSync(filePath)) {
    return undefined;
  }
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as T;
}

export function loadCatalog(dataDir: string): CatalogItem[] {
  const catalogPath = path.join(dataDir, "catalog.json");
  const raw = readJsonIfExists<unknown>(catalogPath);
  if (raw === undefined) {
    return [];
  }
  return CatalogSchema.parse(raw);
}

export function loadSampleData(dataDir: string): SampleData {
  const sampleDir = path.join(dataDir, "sample");
  return {
    input: readJsonIfExists<SampleInput>(path.join(sampleDir, "input.json")),
    analyze: readJsonIfExists<AnalyzeResponse>(path.join(sampleDir, "analyze.json")),
    plan: readJsonIfExists<Record<string, PlanResponse>>(path.join(sampleDir, "plan.json")),
    roadmap: readJsonIfExists<RoadmapResponse>(path.join(sampleDir, "roadmap.json")),
  };
}

export function loadRealDeps(dataDir: string): AppDeps {
  return {
    llm: createGeminiLlmClient(),
    catalog: loadCatalog(dataDir),
    validators: {
      validateAnalysis,
      validatePlan,
    },
    roadmap: {
      buildRoadmap,
    },
    sample: loadSampleData(dataDir),
  };
}

const currentFile = fileURLToPath(import.meta.url);
const defaultDataDir = path.resolve(path.dirname(currentFile), "..", "data");

export function startServer(port = Number(process.env.PORT) || 3001, dataDir = defaultDataDir) {
  const deps = loadRealDeps(dataDir);
  const app = createApp(deps);
  return app.listen(port, () => {
    console.log(`PathGuard server listening on http://localhost:${port}`);
  });
}

const isEntrypoint =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(currentFile);

if (isEntrypoint) {
  startServer();
}
