import type {
  AnalysisOutput,
  Badge,
  ValidatedAnalysis,
  Verdict,
} from "../schema/types";
import { validateAnalysis } from "../validators/index";
import { calcTrapDetectionRate, type RateMetric } from "./metrics";

export interface GoldenTrap {
  requirement_text: string;
  fake_quote: string;
}

export interface TrapCheckDetail {
  requirement_id: string;
  requirement_text: string;
  fake_quote: string;
  original_verdict: Verdict;
  validated_verdict: Verdict;
  badge: Badge;
  downgraded: boolean;
}

export interface TrapCheckResult {
  details: TrapCheckDetail[];
  summary: RateMetric;
}

export type ValidateAnalysisFn = (
  output: AnalysisOutput,
  resumeText: string,
) => ValidatedAnalysis;

/**
 * 골든 answer.traps로 가짜 LLM 출력(해당 요건을 '충족' + fake_quote)을 만들어
 * validateAnalysis에 넣고 강등 여부를 집계한다.
 */
export function buildFakeTrapAnalysis(traps: readonly GoldenTrap[]): AnalysisOutput {
  return {
    requirements: traps.map((trap, index) => ({
      requirement_id: `T${index + 1}`,
      text: trap.requirement_text,
      type: "필수",
      verdict: "충족",
      evidence_quote: trap.fake_quote,
    })),
  };
}

export function checkTraps(
  traps: readonly GoldenTrap[],
  resumeText: string,
  validator: ValidateAnalysisFn = validateAnalysis,
): TrapCheckResult {
  if (traps.length === 0) {
    return {
      details: [],
      summary: calcTrapDetectionRate([]),
    };
  }

  const fakeOutput = buildFakeTrapAnalysis(traps);
  const validated = validator(fakeOutput, resumeText);

  const details: TrapCheckDetail[] = validated.requirements.map((req, index) => ({
    requirement_id: req.requirement_id,
    requirement_text: req.text,
    fake_quote: traps[index]?.fake_quote ?? req.evidence_quote ?? "",
    original_verdict: req.original_verdict,
    validated_verdict: req.verdict,
    badge: req.badge,
    downgraded: req.downgraded,
  }));

  return {
    details,
    summary: calcTrapDetectionRate(details),
  };
}
