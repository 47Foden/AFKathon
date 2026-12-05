import { describe, expect, it } from "vitest";
import type { AnalysisOutput } from "../schema/types";
import { validateAnalysis } from "./index";
import { SAMPLE_RESUME, V1_TRAP_ANALYSIS } from "./__fixtures__/v1-traps";

describe("validateAnalysis (V1 기본 및 함정 테스트)", () => {
  it("지어낸 인용(이력에 없는 경험)은 강등하고 보완 필요 배지를 부여한다", () => {
    const result = validateAnalysis(V1_TRAP_ANALYSIS, SAMPLE_RESUME);
    expect(result.requirements[0]).toMatchObject({
      requirement_id: "R1",
      verdict: "부분충족",
      original_verdict: "충족",
      downgraded: true,
      badge: "보완 필요",
    });
  });

  it("이력 문장을 살짝 바꾼 인용은 강등한다", () => {
    const result = validateAnalysis(V1_TRAP_ANALYSIS, SAMPLE_RESUME);
    expect(result.requirements[1]).toMatchObject({
      requirement_id: "R2",
      verdict: "누락",
      original_verdict: "부분충족",
      downgraded: true,
      badge: "보완 필요",
    });
  });

  it("이력 문장에 다른 요건 문장을 이어 붙인 인용은 부분 문자열이 아니므로 강등한다", () => {
    const result = validateAnalysis(V1_TRAP_ANALYSIS, SAMPLE_RESUME);
    expect(result.requirements[2]).toMatchObject({
      requirement_id: "R3",
      verdict: "부분충족",
      original_verdict: "충족",
      downgraded: true,
      badge: "보완 필요",
    });
  });

  it("공백·줄바꿈·문장부호·따옴표·대소문자만 다른 정상 인용은 통과한다", () => {
    const result = validateAnalysis(V1_TRAP_ANALYSIS, SAMPLE_RESUME);
    expect(result.requirements[3]).toMatchObject({
      requirement_id: "R4",
      verdict: "충족",
      original_verdict: "충족",
      downgraded: false,
      badge: "원문 근거 일치",
    });
  });

  it("충족·부분충족인데 evidence_quote가 null이면 한 단계 강등한다", () => {
    const result = validateAnalysis(V1_TRAP_ANALYSIS, SAMPLE_RESUME);
    expect(result.requirements[4]).toMatchObject({
      requirement_id: "R5",
      verdict: "부분충족",
      original_verdict: "충족",
      downgraded: true,
      badge: "보완 필요",
    });
  });

  it("정규화 후 빈 문자열이 되는 인용(빈 문자열 또는 문장부호·공백만 존재)은 근거 없음으로 강등한다", () => {
    const result = validateAnalysis(V1_TRAP_ANALYSIS, SAMPLE_RESUME);
    expect(result.requirements[5]).toMatchObject({
      requirement_id: "R6",
      verdict: "누락",
      original_verdict: "부분충족",
      downgraded: true,
      badge: "보완 필요",
    });

    const emptyStringInput: AnalysisOutput = {
      requirements: [
        {
          requirement_id: "R7",
          text: "Java 경험",
          type: "필수",
          verdict: "충족",
          evidence_quote: "",
        },
      ],
    };
    expect(validateAnalysis(emptyStringInput, SAMPLE_RESUME).requirements[0]).toMatchObject({
      verdict: "부분충족",
      original_verdict: "충족",
      downgraded: true,
      badge: "보완 필요",
    });
  });

  it("원래 누락 판정은 null 인용이어도 강등하지 않고 보완 필요 배지만 부여한다", () => {
    const input: AnalysisOutput = {
      requirements: [
        {
          requirement_id: "R8",
          text: "Kubernetes 운영 경험",
          type: "필수",
          verdict: "누락",
          evidence_quote: null,
        },
      ],
    };
    expect(validateAnalysis(input, SAMPLE_RESUME).requirements[0]).toMatchObject({
      verdict: "누락",
      original_verdict: "누락",
      downgraded: false,
      badge: "보완 필요",
    });
  });
});
