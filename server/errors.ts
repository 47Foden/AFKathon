import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ApiError } from "../schema/api";
import { LlmError } from "./llm";

export type ApiErrorCode = ApiError["error"]["code"];

/** 코드별 기본 한국어 안내 문구 */
export const DEFAULT_ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  BAD_REQUEST: "요청 형식이 올바르지 않습니다. 입력 내용을 확인해 주세요.",
  LLM_TIMEOUT: "AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.",
  LLM_BAD_OUTPUT: "AI 응답 형식이 올바르지 않습니다. 다시 시도해 주세요.",
  INTERNAL: "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
};

const DEFAULT_STATUS: Record<ApiErrorCode, number> = {
  BAD_REQUEST: 400,
  LLM_TIMEOUT: 504,
  LLM_BAD_OUTPUT: 502,
  INTERNAL: 500,
};

/** 라우트에서 던지는 오류. 메시지는 사용자에게 그대로 보여 줄 한국어 문구여야 한다. */
export class HttpError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(code: ApiErrorCode, message?: string, status?: number) {
    super(message ?? DEFAULT_ERROR_MESSAGES[code]);
    this.name = "HttpError";
    this.code = code;
    this.status = status ?? DEFAULT_STATUS[code];
  }
}

export function badRequest(message?: string): HttpError {
  return new HttpError("BAD_REQUEST", message);
}

export function internalError(message?: string): HttpError {
  return new HttpError("INTERNAL", message);
}

export function apiErrorBody(code: ApiErrorCode, message?: string): ApiError {
  return { error: { code, message: message ?? DEFAULT_ERROR_MESSAGES[code] } };
}

interface BodyParserError {
  type: string;
  status: number;
}

function isBodyParserError(err: unknown): err is BodyParserError {
  return (
    typeof err === "object" &&
    err !== null &&
    typeof (err as { type?: unknown }).type === "string" &&
    typeof (err as { status?: unknown }).status === "number"
  );
}

/**
 * 어떤 예외든 `ApiError` 형식과 HTTP 상태 코드로 바꾼다.
 * 알 수 없는 예외의 메시지는 내부 정보(이력 일부 등)를 담을 수 있으므로 사용자에게 내보내지 않는다.
 */
export function toApiError(err: unknown): { status: number; body: ApiError } {
  if (err instanceof HttpError) {
    return { status: err.status, body: apiErrorBody(err.code, err.message) };
  }
  if (err instanceof LlmError) {
    return { status: DEFAULT_STATUS[err.code], body: apiErrorBody(err.code) };
  }
  if (isBodyParserError(err) && err.status >= 400 && err.status < 500) {
    let message = DEFAULT_ERROR_MESSAGES.BAD_REQUEST;
    if (err.type === "entity.parse.failed") {
      message = "요청 본문이 올바른 JSON 형식이 아닙니다.";
    } else if (err.type === "entity.too.large") {
      message = "요청 본문이 너무 큽니다. 입력 내용을 줄여 주세요.";
    }
    return { status: err.status, body: apiErrorBody("BAD_REQUEST", message) };
  }
  return { status: 500, body: apiErrorBody("INTERNAL") };
}

/**
 * 공통 오류 미들웨어. 로그에는 오류 종류만 남기고 요청 바디·이력·예외 메시지는 남기지 않는다.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const { status, body } = toApiError(err);
  if (status >= 500) {
    const kind = err instanceof Error ? err.name : typeof err;
    console.error(`[api] ${body.error.code} (${kind})`);
  }
  res.status(status).json(body);
};

/** 정의되지 않은 /api 경로 */
export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json(apiErrorBody("BAD_REQUEST", "존재하지 않는 API 경로입니다."));
};
