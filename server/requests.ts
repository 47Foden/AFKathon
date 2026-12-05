import { z } from "zod";
import { badRequest } from "./errors";

/** 요청 바디 검증 실패 시 기본 안내 문구 */
const FALLBACK_MESSAGE = "요청 형식이 올바르지 않습니다. 입력 내용을 확인해 주세요.";

const isNotBlank = (value: string) => value.trim().length > 0;

export const AnalyzeRequestSchema = z.object(
  {
    jds: z
      .array(
        z
          .string({ error: "채용공고는 글자로 입력해 주세요." })
          .refine(isNotBlank, { error: "비어 있는 채용공고가 있습니다. 내용을 입력해 주세요." }),
        { error: "채용공고(jds)를 목록으로 보내 주세요." },
      )
      .min(1, { error: "채용공고를 1개 이상 입력해 주세요." })
      .max(3, { error: "채용공고는 최대 3개까지 입력할 수 있습니다." }),
    resume: z
      .string({ error: "이력을 입력해 주세요." })
      .refine(isNotBlank, { error: "이력을 입력해 주세요." }),
    weeks: z
      .number({ error: "남은 기간(주)은 숫자로 입력해 주세요." })
      .int({ error: "남은 기간(주)은 정수로 입력해 주세요." })
      .positive({ error: "남은 기간(주)은 1주 이상이어야 합니다." })
      .optional(),
    hours_per_week: z
      .number({ error: "주당 학습 시간은 숫자로 입력해 주세요." })
      .positive({ error: "주당 학습 시간은 0보다 커야 합니다." })
      .max(168, { error: "주당 학습 시간은 168시간을 넘을 수 없습니다." })
      .optional(),
    sample: z.boolean({ error: "sample 값은 true 또는 false여야 합니다." }).optional(),
  },
  { error: "요청 본문은 JSON 객체여야 합니다." },
);

export type ParsedAnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

/**
 * 스키마로 요청 바디를 검증한다. 실패하면 첫 번째 문제를 한국어 문구로 담아 `BAD_REQUEST`를 던진다.
 * 오류 메시지에 입력값 자체는 넣지 않는다(이력 원문이 응답·로그로 새지 않도록).
 */
export function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body, { error: () => FALLBACK_MESSAGE });
  if (!result.success) {
    const first = result.error.issues[0];
    throw badRequest(first?.message || FALLBACK_MESSAGE);
  }
  return result.data;
}

/** `sample: true` 인지 바디 형식과 무관하게 판단한다 */
export function isSampleRequest(body: unknown): boolean {
  return (
    typeof body === "object" &&
    body !== null &&
    (body as { sample?: unknown }).sample === true
  );
}
