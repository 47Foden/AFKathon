import { z } from "zod";
import { PlanItemSchema, RequirementSchema } from "../schema/zod";
import { badRequest } from "./errors";

/** 요청 바디 검증 실패 시 기본 안내 문구 */
const FALLBACK_MESSAGE = "요청 형식이 올바르지 않습니다. 입력 내용을 확인해 주세요.";

/** 분석 결과(requirements)가 깨져 있을 때 안내 문구 */
export const REQUIREMENTS_FALLBACK_MESSAGE =
  "분석 결과(requirements) 형식이 올바르지 않습니다. 갭 분석을 다시 실행해 주세요.";

export const isNotBlank = (value: string) => value.trim().length > 0;

/** 검증(V1)을 거친 요건. 클라이언트가 분석 결과를 그대로 다시 보낸다. */
export const ValidatedRequirementSchema = RequirementSchema.extend({
  badge: z.enum(["원문 근거 일치", "보완 필요"]),
  original_verdict: z.enum(["충족", "부분충족", "누락"]),
  downgraded: z.boolean(),
});

const weeksField = z
  .number({ error: "남은 기간(주)은 숫자로 입력해 주세요." })
  .int({ error: "남은 기간(주)은 정수로 입력해 주세요." })
  .positive({ error: "남은 기간(주)은 1주 이상이어야 합니다." });

const hoursPerWeekField = z
  .number({ error: "주당 학습 시간은 숫자로 입력해 주세요." })
  .positive({ error: "주당 학습 시간은 0보다 커야 합니다." })
  .max(168, { error: "주당 학습 시간은 168시간을 넘을 수 없습니다." });

const sampleField = z.boolean({ error: "sample 값은 true 또는 false여야 합니다." }).optional();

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
    weeks: weeksField.optional(),
    hours_per_week: hoursPerWeekField.optional(),
    sample: sampleField,
  },
  { error: "요청 본문은 JSON 객체여야 합니다." },
);

export type ParsedAnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

const requirementIdField = z
  .string({ error: "학습 계획을 받을 요건(requirement_id)을 지정해 주세요." })
  .refine(isNotBlank, { error: "학습 계획을 받을 요건(requirement_id)을 지정해 주세요." });

export const PlanRequestSchema = z.object(
  {
    requirement_id: requirementIdField,
    requirements: z
      .array(ValidatedRequirementSchema, { error: "분석 결과(requirements)를 함께 보내 주세요." })
      .min(1, { error: "분석 결과(requirements)가 비어 있습니다. 갭 분석을 먼저 실행해 주세요." }),
    resume: z.string({ error: "이력(resume)을 함께 보내 주세요." }),
    sample: sampleField,
  },
  { error: "요청 본문은 JSON 객체여야 합니다." },
);

export type ParsedPlanRequest = z.infer<typeof PlanRequestSchema>;

/**
 * 로드맵에 넣을 항목. `resource`는 클라이언트 값을 믿지 않고 서버가 카탈로그에서 다시 붙이므로 형식을 묻지 않는다.
 */
export const RoadmapItemRequestSchema = PlanItemSchema.extend({
  resource: z.unknown().optional(),
});

export const RoadmapRequestSchema = z.object(
  {
    requirements: z.array(ValidatedRequirementSchema, {
      error: "분석 결과(requirements)를 함께 보내 주세요.",
    }),
    items: z.array(RoadmapItemRequestSchema, {
      error: "로드맵에 넣을 항목(items)을 목록으로 보내 주세요.",
    }),
    weeks: weeksField,
    hours_per_week: hoursPerWeekField,
    removed_total: z
      .number({ error: "제거 건수(removed_total)는 숫자여야 합니다." })
      .int({ error: "제거 건수(removed_total)는 정수여야 합니다." })
      .nonnegative({ error: "제거 건수(removed_total)는 0 이상이어야 합니다." })
      .default(0),
    sample: sampleField,
  },
  { error: "요청 본문은 JSON 객체여야 합니다." },
);

export type ParsedRoadmapRequest = z.infer<typeof RoadmapRequestSchema>;

/** 로드맵 항목이 깨져 있을 때 안내 문구 */
export const ROADMAP_FALLBACK_MESSAGE =
  "로드맵 요청 형식이 올바르지 않습니다. 학습 계획을 다시 받아 로드맵에 추가해 주세요.";

/** sample 요청에서 requirement_id만 꺼낸다 */
export function readSampleRequirementId(body: unknown): string {
  const raw = (body as { requirement_id?: unknown }).requirement_id;
  return parseBody(requirementIdField, raw);
}

/**
 * 스키마로 요청 바디를 검증한다. 실패하면 첫 번째 문제를 한국어 문구로 담아 `BAD_REQUEST`를 던진다.
 * 오류 메시지에 입력값 자체는 넣지 않는다(이력 원문이 응답·로그로 새지 않도록).
 * `fallbackMessage`는 스키마에 따로 문구를 달지 않은 깊은 필드가 틀렸을 때 쓰인다.
 */
export function parseBody<T>(
  schema: z.ZodType<T>,
  body: unknown,
  fallbackMessage: string = FALLBACK_MESSAGE,
): T {
  const result = schema.safeParse(body, { error: () => fallbackMessage });
  if (!result.success) {
    const first = result.error.issues[0];
    throw badRequest(first?.message || fallbackMessage);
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
