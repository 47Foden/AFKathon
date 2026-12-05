import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  AnalyzeRequest,
  AnalyzeResponse,
  ApiError,
  PlanRequest,
  PlanResponse,
  SampleInput,
} from "../schema/api";

export interface PathGuardGoldenOutput {
  analyze: AnalyzeResponse;
  plans: PlanResponse[];
}

export interface CollectSetSummary {
  setName: string;
  outputPath: string;
  requirementsCount: number;
  plansCount: number;
}

export interface CollectSetError {
  setName: string;
  message: string;
}

export interface CollectResult {
  status: "ok" | "no_sets" | "server_unavailable" | "partial_error";
  message: string;
  saved: CollectSetSummary[];
  errors: CollectSetError[];
}

export interface CollectOptions {
  baseUrl?: string;
  goldenDir?: string;
  outputDir?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export const DEFAULT_SERVER_URL = "http://localhost:3001";

export function listGoldenSetNames(goldenDir: string): string[] {
  if (!fs.existsSync(goldenDir)) {
    return [];
  }
  const entries = fs.readdirSync(goldenDir, { withFileTypes: true });
  return entries
    .filter(
      (entry) =>
        entry.isDirectory() &&
        fs.existsSync(path.join(goldenDir, entry.name, "input.json")),
    )
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, "en"));
}

function isConnectionError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const cause = (err as Error & { cause?: unknown }).cause;
  const code =
    cause && typeof cause === "object" && "code" in cause
      ? String((cause as { code?: unknown }).code)
      : "";
  if (
    code === "ECONNREFUSED" ||
    code === "ECONNRESET" ||
    code === "ENOTFOUND" ||
    code === "EHOSTUNREACH" ||
    code === "ETIMEDOUT"
  ) {
    return true;
  }
  const msg = err.message.toLowerCase();
  return (
    msg.includes("econnrefused") ||
    msg.includes("fetch failed") ||
    msg.includes("network") ||
    msg.includes("failed to fetch")
  );
}

async function postJson<TReq, TRes>(
  url: string,
  body: TReq,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<TRes> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errBody = (await res.json()) as Partial<ApiError>;
        if (errBody?.error?.message) {
          detail = `${detail} (${errBody.error.code ?? "ERROR"}): ${errBody.error.message}`;
        }
      } catch {
        // 응답 본문이 JSON이 아니면 상태 코드만 사용
      }
      throw new Error(detail);
    }
    return (await res.json()) as TRes;
  } finally {
    clearTimeout(timer);
  }
}

export async function collectGoldenOutputs(
  options: CollectOptions = {},
): Promise<CollectResult> {
  const baseUrl = (options.baseUrl ?? process.env.PATHGUARD_SERVER_URL ?? DEFAULT_SERVER_URL).replace(
    /\/+$/,
    "",
  );
  const goldenDir =
    options.goldenDir ?? path.resolve(process.cwd(), "data", "golden");
  const outputDir =
    options.outputDir ??
    path.resolve(process.cwd(), "eval", "outputs", "pathguard");
  const fetchImpl = options.fetchImpl ?? fetch;
  // 서버 LLM 타임아웃(15초) + 1회 재시도(15초) + 여유(10초)
  const timeoutMs = options.timeoutMs ?? 40_000;

  const setNames = listGoldenSetNames(goldenDir);
  if (setNames.length === 0) {
    return {
      status: "no_sets",
      message: `수집할 골든 테스트셋이 없습니다 (${goldenDir}). data/golden/<세트이름>/input.json을 준비한 뒤 다시 실행해 주세요.`,
      saved: [],
      errors: [],
    };
  }

  const saved: CollectSetSummary[] = [];
  const errors: CollectSetError[] = [];

  for (const setName of setNames) {
    const inputPath = path.join(goldenDir, setName, "input.json");
    let input: SampleInput;
    try {
      input = JSON.parse(fs.readFileSync(inputPath, "utf-8")) as SampleInput;
    } catch (err) {
      errors.push({
        setName,
        message: `input.json 읽기 실패: ${err instanceof Error ? err.message : String(err)}`,
      });
      continue;
    }

    const analyzeReq: AnalyzeRequest = {
      jds: input.jds,
      resume: input.resume,
      weeks: input.weeks,
      hours_per_week: input.hours_per_week,
    };

    let analyze: AnalyzeResponse;
    try {
      analyze = await postJson<AnalyzeRequest, AnalyzeResponse>(
        `${baseUrl}/api/analyze`,
        analyzeReq,
        fetchImpl,
        timeoutMs,
      );
    } catch (err) {
      if (isConnectionError(err)) {
        return {
          status: "server_unavailable",
          message: `PathGuard 서버(${baseUrl})에 연결할 수 없습니다. 'npm run dev:server'로 서버를 실행한 뒤 다시 시도해 주세요.`,
          saved,
          errors,
        };
      }
      errors.push({
        setName,
        message: `/api/analyze 호출 실패: ${err instanceof Error ? err.message : String(err)}`,
      });
      continue;
    }

    const targetReqs = analyze.requirements.filter(
      (r) => r.verdict === "누락" || r.verdict === "부분충족",
    );

    const plans: PlanResponse[] = [];
    let planFailed = false;

    for (const req of targetReqs) {
      const planReq: PlanRequest = {
        requirement_id: req.requirement_id,
        requirements: analyze.requirements,
        resume: input.resume,
      };
      try {
        const plan = await postJson<PlanRequest, PlanResponse>(
          `${baseUrl}/api/plan`,
          planReq,
          fetchImpl,
          timeoutMs,
        );
        plans.push(plan);
      } catch (err) {
        if (isConnectionError(err)) {
          return {
            status: "server_unavailable",
            message: `PathGuard 서버(${baseUrl})와의 연결이 끊겼습니다. 서버 상태를 확인한 뒤 다시 시도해 주세요.`,
            saved,
            errors,
          };
        }
        errors.push({
          setName,
          message: `/api/plan(${req.requirement_id}) 호출 실패: ${err instanceof Error ? err.message : String(err)}`,
        });
        planFailed = true;
        break;
      }
    }

    if (planFailed) {
      continue;
    }

    fs.mkdirSync(outputDir, { recursive: true });
    const outputPath = path.join(outputDir, `${setName}.json`);
    const payload: PathGuardGoldenOutput = { analyze, plans };
    fs.writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`, "utf-8");

    saved.push({
      setName,
      outputPath,
      requirementsCount: analyze.requirements.length,
      plansCount: plans.length,
    });
  }

  if (errors.length > 0) {
    return {
      status: "partial_error",
      message: `수집 완료: 성공 ${saved.length}건, 실패 ${errors.length}건`,
      saved,
      errors,
    };
  }

  return {
    status: "ok",
    message: `골든 테스트셋 ${saved.length}건 수집을 완료했습니다.`,
    saved,
    errors: [],
  };
}

function isDirectRun(metaUrl: string): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  const a = path.resolve(entry);
  const b = path.resolve(fileURLToPath(metaUrl));
  return process.platform === "win32"
    ? a.toLowerCase() === b.toLowerCase()
    : a === b;
}

if (isDirectRun(import.meta.url)) {
  collectGoldenOutputs()
    .then((result) => {
      console.log(result.message);
      for (const item of result.saved) {
        console.log(
          `- ${item.setName}: 요건 ${item.requirementsCount}건, 학습 계획 ${item.plansCount}건 → ${item.outputPath}`,
        );
      }
      for (const err of result.errors) {
        console.warn(`- [실패] ${err.setName}: ${err.message}`);
      }
      // 서버가 실행 중이 아닐 때도 종료 코드 0으로 친절하게 종료
      process.exitCode = 0;
    })
    .catch((err) => {
      console.error(
        `수집 중 예기치 못한 오류: ${err instanceof Error ? err.message : String(err)}`,
      );
      process.exitCode = 0;
    });
}
