import type { RequestHandler } from "express";
import type { AnalyzeResponse } from "../../schema/api";
import type { AnalysisOutput } from "../../schema/types";
import { AnalysisOutputSchema } from "../../schema/zod";
import type { AppDeps, SampleData } from "../deps";
import { internalError } from "../errors";
import { buildAnalyzePrompt } from "../prompts/analyze";
import { AnalyzeRequestSchema, isSampleRequest, parseBody } from "../requests";

/** data/sample/analyze.json 캐시 응답 (LLM 호출 없음) */
export function sampleAnalyzeResponse(sample: SampleData | undefined): AnalyzeResponse {
  if (!sample?.analyze) {
    throw internalError("예시 분석 데이터를 불러오지 못했습니다.");
  }
  return { ...structuredClone(sample.analyze), source: "cache" };
}

/**
 * 요건 ID를 등장 순서대로 "R1", "R2" ... 로 다시 매긴다.
 * LLM이 ID를 중복·누락해도 요건 추적(V2)과 우선순위 정렬이 ID에 기대므로 코드가 고유성을 보장한다.
 */
export function renumberRequirements(output: AnalysisOutput): AnalysisOutput {
  return {
    requirements: output.requirements.map((r, idx) => ({
      requirement_id: `R${idx + 1}`,
      text: r.text,
      type: r.type,
      verdict: r.verdict,
      evidence_quote: r.evidence_quote,
    })),
  };
}

export function createAnalyzeHandler(
  deps: Pick<AppDeps, "llm" | "validators" | "sample">,
): RequestHandler {
  return async (req, res) => {
    if (isSampleRequest(req.body)) {
      res.json(sampleAnalyzeResponse(deps.sample));
      return;
    }

    const body = parseBody(AnalyzeRequestSchema, req.body);
    if (!deps.llm) {
      throw internalError("AI 분석 기능이 설정되지 않았습니다.");
    }
    if (!deps.validators) {
      throw internalError("근거 검증기가 설정되지 않았습니다.");
    }

    const output = await deps.llm.generateJson(
      buildAnalyzePrompt(body.jds, body.resume),
      AnalysisOutputSchema,
    );
    const validated = deps.validators.validateAnalysis(renumberRequirements(output), body.resume);

    const response: AnalyzeResponse = { requirements: validated.requirements, source: "llm" };
    res.json(response);
  };
}
