import { GoogleGenAI } from "@google/genai";
import type { z } from "zod";

export type LlmErrorCode = "LLM_TIMEOUT" | "LLM_BAD_OUTPUT";

export class LlmError extends Error {
  readonly code: LlmErrorCode;

  constructor(code: LlmErrorCode, message?: string) {
    super(
      message ??
        (code === "LLM_TIMEOUT"
          ? "AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요."
          : "AI 응답 형식이 올바르지 않습니다. 다시 시도해 주세요."),
    );
    this.name = "LlmError";
    this.code = code;
  }
}

/** LLM 설정 문제(키 없음 등). 재시도해도 소용없으므로 바로 실패시키고 `INTERNAL`로 응답한다. */
export class LlmConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmConfigError";
  }
}

export const MISSING_KEY_MESSAGE =
  "AI 키(LLM_API_KEY)가 설정되지 않아 분석할 수 없습니다. '예시 공고·이력으로 체험하기'로 체험해 주세요.";

export interface LlmClient {
  generateJson<T>(prompt: string, schema: z.ZodType<T>): Promise<T>;
}

export interface RawLlmCaller {
  generateText(prompt: string, signal: AbortSignal): Promise<string>;
}

export interface RetryingLlmOptions {
  timeoutMs?: number;
  maxRetries?: number;
}

export const DEFAULT_LLM_TIMEOUT_MS = 15_000;
// gemini-2.5-flash는 신규 사용자에게 막혔고(404), gemini-3.5-flash는 분석 프롬프트에 약 30초가 걸려 15초 제한을 넘는다.
export const DEFAULT_LLM_MODEL = "gemini-3.5-flash-lite";

/**
 * 지정한 모델이 "사용 불가"(404)일 때 차례로 바꿔 쓸 모델. 모두 분석 프롬프트에 15초 안쪽으로 응답한다.
 * 배포 환경변수 LLM_MODEL이 막힌 모델을 가리켜도 서비스가 멈추지 않게 한다.
 */
export const FALLBACK_LLM_MODELS = [DEFAULT_LLM_MODEL, "gemini-3.1-flash-lite"];

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function isTimeoutError(err: unknown): boolean {
  if (err instanceof LlmError) {
    return err.code === "LLM_TIMEOUT";
  }
  if (err instanceof Error) {
    return err.name === "AbortError" || err.name === "TimeoutError";
  }
  return false;
}

async function runWithTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new LlmError("LLM_TIMEOUT"));
    }, timeoutMs);
  });

  try {
    return await Promise.race([fn(controller.signal), timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export function createRetryingLlmClient(
  caller: RawLlmCaller,
  options: RetryingLlmOptions = {},
): LlmClient {
  const timeoutMs = options.timeoutMs ?? DEFAULT_LLM_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? 1;

  return {
    async generateJson<T>(prompt: string, schema: z.ZodType<T>): Promise<T> {
      let lastCode: LlmErrorCode = "LLM_BAD_OUTPUT";

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const rawText = await runWithTimeout(
            (signal) => caller.generateText(prompt, signal),
            timeoutMs,
          );
          const cleaned = stripJsonFence(rawText);
          let parsedJson: unknown;
          try {
            parsedJson = JSON.parse(cleaned);
          } catch {
            throw new LlmError("LLM_BAD_OUTPUT");
          }
          const result = schema.safeParse(parsedJson);
          if (!result.success) {
            throw new LlmError("LLM_BAD_OUTPUT");
          }
          return result.data;
        } catch (err) {
          lastCode = isTimeoutError(err) ? "LLM_TIMEOUT" : "LLM_BAD_OUTPUT";
        }
      }

      throw new LlmError(lastCode);
    },
  };
}

/** 모델 하나에 프롬프트를 보내고 응답 텍스트를 돌려준다 (테스트에서 가짜로 바꿔 끼운다) */
export type GenerateFn = (
  model: string,
  prompt: string,
  signal: AbortSignal,
  apiKey: string,
) => Promise<string>;

export interface GeminiLlmOptions extends RetryingLlmOptions {
  apiKey?: string;
  model?: string;
  /** 테스트용: 실제 Gemini 호출 대신 쓸 함수 */
  generate?: GenerateFn;
  /** 로그 출력 (기본 console.error). 상태 코드·모델 이름만 넘긴다. */
  log?: (line: string) => void;
}

/** API 오류에서 HTTP 상태 코드와 상태 이름(NOT_FOUND 등)만 꺼낸다. 메시지 본문은 쓰지 않는다. */
export function describeApiFailure(err: unknown): { status?: number; reason?: string } {
  if (typeof err !== "object" || err === null) return {};
  const status = typeof (err as { status?: unknown }).status === "number"
    ? (err as { status: number }).status
    : undefined;
  const message = err instanceof Error ? err.message : "";
  const reason = message.match(/"status"\s*:\s*"([A-Z_]+)"/)?.[1];
  return { status, reason };
}

/** 모델이 없거나 이 계정에 막힌 경우 (다른 모델로 바꾸면 해결되는 오류) */
export function isModelUnavailable(err: unknown): boolean {
  const { status, reason } = describeApiFailure(err);
  if (status === 404 || reason === "NOT_FOUND") return true;
  // 키·권한·할당량 오류(401/403/429 등)는 모델을 바꿔도 해결되지 않는다.
  if (status !== undefined && status !== 400) return false;
  const message = err instanceof Error ? err.message : "";
  return /no longer available|is not found for API version|not supported for generateContent/i.test(
    message,
  );
}

/** 지정 모델 → 기본 모델 → 예비 모델 순서, 중복 제거 */
export function modelCandidates(preferred: string | undefined): string[] {
  const list = [preferred, ...FALLBACK_LLM_MODELS].filter(
    (m): m is string => typeof m === "string" && m.trim().length > 0,
  );
  return [...new Set(list.map((m) => m.trim()))];
}

function createGoogleGenerate(): GenerateFn {
  let cachedAi: GoogleGenAI | undefined;
  let cachedKey: string | undefined;
  return async (model, prompt, signal, apiKey) => {
    if (!cachedAi || cachedKey !== apiKey) {
      cachedAi = new GoogleGenAI({ apiKey });
      cachedKey = apiKey;
    }
    const response = await cachedAi.models.generateContent({
      model,
      contents: prompt,
      config: {
        abortSignal: signal,
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });
    return response.text ?? "";
  };
}

export function createGeminiLlmClient(options: GeminiLlmOptions = {}): LlmClient {
  const generate = options.generate ?? createGoogleGenerate();
  const log = options.log ?? ((line: string) => console.error(line));
  const candidates = modelCandidates(options.model ?? process.env.LLM_MODEL);
  // 사용 불가로 확인된 모델은 건너뛴다. 한 번 바꾸면 이후 요청도 바꾼 모델을 쓴다.
  let activeIndex = 0;

  const caller: RawLlmCaller = {
    async generateText(prompt: string, signal: AbortSignal): Promise<string> {
      const apiKey = options.apiKey ?? process.env.LLM_API_KEY;
      if (!apiKey) {
        throw new LlmConfigError(MISSING_KEY_MESSAGE);
      }
      for (;;) {
        const model = candidates[activeIndex];
        try {
          return await generate(model, prompt, signal, apiKey);
        } catch (err) {
          if (isTimeoutError(err) || signal.aborted) {
            throw err;
          }
          const { status, reason } = describeApiFailure(err);
          const detail = `HTTP ${status ?? "?"}${reason ? ` ${reason}` : ""}`;
          if (isModelUnavailable(err) && activeIndex < candidates.length - 1) {
            activeIndex += 1;
            log(`[llm] 모델 ${model} 사용 불가(${detail}) → ${candidates[activeIndex]}로 전환`);
            continue;
          }
          log(`[llm] 모델 ${model} 호출 실패(${detail})`);
          throw err;
        }
      }
    },
  };

  const retrying = createRetryingLlmClient(caller, {
    timeoutMs: options.timeoutMs,
    maxRetries: options.maxRetries,
  });

  return {
    async generateJson<T>(prompt: string, schema: z.ZodType<T>): Promise<T> {
      if (!(options.apiKey ?? process.env.LLM_API_KEY)) {
        throw new LlmConfigError(MISSING_KEY_MESSAGE);
      }
      return retrying.generateJson(prompt, schema);
    },
  };
}
