import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  AnalyzeResponse,
  PlanResponse,
  RoadmapResponse,
  SampleInput,
} from "../schema/api";
import { z } from "zod";
import type { CatalogItem } from "../schema/types";
import { CatalogItemSchema, CatalogSchema, PlanItemSchema } from "../schema/zod";
import { buildRoadmap } from "../roadmap/index";
import { validateAnalysis, validatePlan } from "../validators/index";
import { createApp, type AppDeps, type SampleData } from "./app";
import { createGeminiLlmClient } from "./llm";
import { ValidatedRequirementSchema } from "./requests";

/**
 * JSON 파일을 읽는다. 없거나 깨져 있으면 undefined.
 * 파일 하나가 깨져도 서버 전체가 죽지 않도록 하고, 로그에는 파일 이름만 남긴다.
 */
function readJsonIfExists<T>(filePath: string): T | undefined {
  if (!fs.existsSync(filePath)) {
    return undefined;
  }
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    console.error(`[data] ${path.basename(filePath)} 파일을 읽지 못했습니다(JSON 형식 확인 필요).`);
    return undefined;
  }
}

/**
 * data/catalog.json을 읽어 스키마로 검증한다.
 * 형식이 틀리면 빈 카탈로그로 시작한다. 그러면 학습 계획은 `INTERNAL`로 거절되고(자료를 지어내지 않음),
 * 예시 플로우는 캐시로 계속 동작한다.
 */
export function loadCatalog(dataDir: string): CatalogItem[] {
  const catalogPath = path.join(dataDir, "catalog.json");
  const raw = readJsonIfExists<unknown>(catalogPath);
  if (raw === undefined) {
    return [];
  }
  const result = CatalogSchema.safeParse(raw);
  if (!result.success) {
    console.error(
      `[data] catalog.json 형식이 올바르지 않습니다(문제 ${result.error.issues.length}건). 빈 카탈로그로 시작합니다.`,
    );
    return [];
  }
  return result.data;
}

// 캐시 파일 형식 점검용 스키마. 통과하면 원본 값을 그대로 쓴다.
const SampleInputShape = z.object({
  jds: z.array(z.string()),
  resume: z.string(),
  weeks: z.number(),
  hours_per_week: z.number(),
});
const SampleAnalyzeShape = z.object({ requirements: z.array(ValidatedRequirementSchema) });
const SamplePlanShape = z.record(
  z.string(),
  z.object({
    plan_items: z.array(PlanItemSchema.extend({ resource: CatalogItemSchema })),
    removed: z.object({ untraceable: z.number(), unknown_resource: z.number() }),
  }),
);
const SampleRoadmapShape = z.object({
  weeks: z.number(),
  hours_per_week: z.number(),
  scheduled: z.array(z.unknown()),
  over_deadline: z.array(z.unknown()),
  checklist: z.array(z.unknown()),
  removed_total: z.number(),
});

function readSampleFile<T>(sampleDir: string, fileName: string, shape: z.ZodType): T | undefined {
  const raw = readJsonIfExists<unknown>(path.join(sampleDir, fileName));
  if (raw === undefined) {
    return undefined;
  }
  if (!shape.safeParse(raw).success) {
    console.error(`[data] sample/${fileName} 형식이 올바르지 않아 사용하지 않습니다.`);
    return undefined;
  }
  return raw as T;
}

export function loadSampleData(dataDir: string): SampleData {
  const sampleDir = path.join(dataDir, "sample");
  return {
    input: readSampleFile<SampleInput>(sampleDir, "input.json", SampleInputShape),
    analyze: readSampleFile<AnalyzeResponse>(sampleDir, "analyze.json", SampleAnalyzeShape),
    plan: readSampleFile<Record<string, PlanResponse>>(sampleDir, "plan.json", SamplePlanShape),
    roadmap: readSampleFile<RoadmapResponse>(sampleDir, "roadmap.json", SampleRoadmapShape),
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
