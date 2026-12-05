// LLM 출력과 카탈로그의 런타임 검증 스키마 — 0단계 고정.
import { z } from "zod";

export const RequirementSchema = z.object({
  requirement_id: z.string().min(1),
  text: z.string().min(1),
  type: z.enum(["필수", "우대"]),
  verdict: z.enum(["충족", "부분충족", "누락"]),
  evidence_quote: z.string().nullable(),
});

export const AnalysisOutputSchema = z.object({
  requirements: z.array(RequirementSchema).min(1),
});

export const PlanItemSchema = z.object({
  item_id: z.string().min(1),
  requirement_id: z.string().min(1),
  resource_id: z.string().min(1),
  proof_of_skill: z.string().min(1),
  est_hours: z.number().positive(),
  why: z.string(),
});

export const PlanOutputSchema = z.object({
  plan_items: z.array(PlanItemSchema).max(3),
});

export const CatalogItemSchema = z.object({
  resource_id: z.string().min(1),
  title: z.string().min(1),
  type: z.enum(["강의", "책", "공식 문서", "실습"]),
  url: z.string().url(),
  tags: z.array(z.string()).min(1),
  est_hours: z.number().positive(),
  checked_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const CatalogSchema = z.array(CatalogItemSchema);
