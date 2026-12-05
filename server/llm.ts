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
export const DEFAULT_LLM_MODEL = "gemini-2.5-flash";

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

export interface GeminiLlmOptions extends RetryingLlmOptions {
  apiKey?: string;
  model?: string;
}

export function createGeminiLlmClient(options: GeminiLlmOptions = {}): LlmClient {
  let cachedAi: GoogleGenAI | undefined;

  const caller: RawLlmCaller = {
    async generateText(prompt: string, signal: AbortSignal): Promise<string> {
      const apiKey = options.apiKey ?? process.env.LLM_API_KEY;
      if (!apiKey) {
        throw new LlmError("LLM_BAD_OUTPUT", "LLM_API_KEY가 설정되지 않았습니다.");
      }
      if (!cachedAi) {
        cachedAi = new GoogleGenAI({ apiKey });
      }
      const model = options.model ?? (process.env.LLM_MODEL || DEFAULT_LLM_MODEL);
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
    },
  };

  return createRetryingLlmClient(caller, {
    timeoutMs: options.timeoutMs,
    maxRetries: options.maxRetries,
  });
}
