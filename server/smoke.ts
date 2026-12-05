// 실제 LLM으로 analyze → plan → roadmap을 한 바퀴 돌려 보는 스모크 스크립트.
//   npm run smoke:server
// LLM_API_KEY가 없으면 "키 없음, 건너뜀"을 출력하고 종료 코드 0으로 끝난다.
// 이력 원문과 근거 인용(이력 문장)은 출력하지 않는다. 요건 문장(JD)·판정·자료 제목만 출력한다.
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  AnalyzeRequest,
  AnalyzeResponse,
  ApiError,
  PlanRequest,
  PlanResponse,
  RoadmapRequest,
  RoadmapResponse,
} from "../schema/api";
import { createApp } from "./app";
import type { AppDeps } from "./deps";
import { loadRealDeps } from "./index";

export const SKIP_MESSAGE = "키 없음, 건너뜀";

export interface SmokeOptions {
  env?: NodeJS.ProcessEnv;
  dataDir?: string;
  /** 테스트용: 실제 의존성 대신 쓸 의존성 */
  deps?: AppDeps;
  log?: (line: string) => void;
}

class SmokeStepError extends Error {
  constructor(step: string, status: number, body: unknown) {
    const apiError = (body as Partial<ApiError> | null)?.error;
    super(
      apiError
        ? `${step} 실패 (HTTP ${status}, ${apiError.code}): ${apiError.message}`
        : `${step} 실패 (HTTP ${status})`,
    );
    this.name = "SmokeStepError";
  }
}

async function postJson<T>(baseUrl: string, route: string, body: unknown, step: string): Promise<T> {
  const res = await fetch(`${baseUrl}${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw new SmokeStepError(step, res.status, data);
  }
  return data as T;
}

const currentFile = fileURLToPath(import.meta.url);
const defaultDataDir = path.resolve(path.dirname(currentFile), "..", "data");

export async function runSmoke(options: SmokeOptions = {}): Promise<number> {
  const env = options.env ?? process.env;
  const log = options.log ?? ((line: string) => console.log(line));

  if (!env.LLM_API_KEY) {
    log(SKIP_MESSAGE);
    return 0;
  }

  const deps = options.deps ?? loadRealDeps(options.dataDir ?? defaultDataDir);
  const input = deps.sample?.input;
  if (!input) {
    log("data/sample/input.json을 찾을 수 없어 스모크 테스트를 진행할 수 없습니다.");
    return 1;
  }

  const server = createApp(deps).listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    log(`[1/3] 갭 분석 (JD ${input.jds.length}개, LLM 호출)`);
    const analyzeReq: AnalyzeRequest = {
      jds: input.jds,
      resume: input.resume,
      weeks: input.weeks,
      hours_per_week: input.hours_per_week,
    };
    const analysis = await postJson<AnalyzeResponse>(baseUrl, "/api/analyze", analyzeReq, "갭 분석");
    const count = (verdict: string) =>
      analysis.requirements.filter((r) => r.verdict === verdict).length;
    const downgraded = analysis.requirements.filter((r) => r.downgraded).length;
    log(
      `  요건 ${analysis.requirements.length}개 — 충족 ${count("충족")}, 부분충족 ${count("부분충족")}, 누락 ${count("누락")} (V1 강등 ${downgraded}개, source=${analysis.source})`,
    );
    for (const r of analysis.requirements) {
      log(`  ${r.requirement_id} [${r.type}] ${r.verdict} · ${r.badge} — ${r.text}`);
    }

    const target =
      analysis.requirements.find((r) => r.verdict === "누락") ??
      analysis.requirements.find((r) => r.verdict === "부분충족");

    let plan: PlanResponse = {
      plan_items: [],
      removed: { untraceable: 0, unknown_resource: 0 },
      source: "llm",
    };
    if (target) {
      log(`[2/3] 학습 계획 (${target.requirement_id}, LLM 호출)`);
      const planReq: PlanRequest = {
        requirement_id: target.requirement_id,
        requirements: analysis.requirements,
        resume: input.resume,
      };
      plan = await postJson<PlanResponse>(baseUrl, "/api/plan", planReq, "학습 계획");
      log(
        `  항목 ${plan.plan_items.length}개 (V2 제거 ${plan.removed.untraceable}, V3 제거 ${plan.removed.unknown_resource})`,
      );
      for (const item of plan.plan_items) {
        log(`  ${item.item_id} ${item.resource.title} · ${item.est_hours}시간 → ${item.proof_of_skill}`);
      }
    } else {
      log("[2/3] 학습 계획 건너뜀 — 누락·부분충족 요건이 없습니다.");
    }

    log("[3/3] 로드맵 (규칙 기반, LLM 없음)");
    const roadmapReq: RoadmapRequest = {
      requirements: analysis.requirements,
      items: plan.plan_items,
      weeks: input.weeks,
      hours_per_week: input.hours_per_week,
      removed_total: plan.removed.untraceable + plan.removed.unknown_resource,
    };
    const roadmap = await postJson<RoadmapResponse>(baseUrl, "/api/roadmap", roadmapReq, "로드맵");
    log(
      `  ${roadmap.weeks}주 × 주당 ${roadmap.hours_per_week}시간 — 배치 ${roadmap.scheduled.length}개, 기간 초과 ${roadmap.over_deadline.length}개, 체크리스트 ${roadmap.checklist.length}개, 검증기 제거 ${roadmap.removed_total}개`,
    );
    for (const item of roadmap.scheduled) {
      log(`  ${item.start_week}~${item.end_week}주차 ${item.item_id} (점수 ${item.score})`);
    }

    log("스모크 테스트 완료");
    return 0;
  } catch (err) {
    log(err instanceof SmokeStepError ? err.message : "스모크 테스트 중 알 수 없는 오류가 발생했습니다.");
    return 1;
  } finally {
    server.close();
  }
}

const isEntrypoint =
  typeof process.argv[1] === "string" && path.resolve(process.argv[1]) === path.resolve(currentFile);

if (isEntrypoint) {
  runSmoke().then((code) => {
    process.exitCode = code;
  });
}
