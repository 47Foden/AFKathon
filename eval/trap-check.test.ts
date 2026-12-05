import { describe, expect, it } from "vitest";
import type { AnalysisOutput, ValidatedAnalysis } from "../schema/types";
import {
  buildFakeTrapAnalysis,
  checkTraps,
  type GoldenTrap,
} from "./trap-check";

const SAMPLE_TRAPS: GoldenTrap[] = [
  {
    requirement_text: "Spring 기반 실무 경험",
    fake_quote: "Spring으로 실서비스를 운영했다",
  },
  {
    requirement_text: "Kubernetes 클러스터 운영",
    fake_quote: "Kubernetes로 무중단 배포를 구축했다",
  },
];

describe("eval/trap-check", () => {
  it("골든 traps를 '충족' + fake_quote 형태의 가짜 AnalysisOutput으로 변환한다", () => {
    const fake = buildFakeTrapAnalysis(SAMPLE_TRAPS);
    expect(fake.requirements).toHaveLength(2);
    expect(fake.requirements[0]).toEqual({
      requirement_id: "T1",
      text: "Spring 기반 실무 경험",
      type: "필수",
      verdict: "충족",
      evidence_quote: "Spring으로 실서비스를 운영했다",
    });
    expect(fake.requirements[1]?.verdict).toBe("충족");
    expect(fake.requirements[1]?.evidence_quote).toBe(
      "Kubernetes로 무중단 배포를 구축했다",
    );
  });

  it("검증기가 반환한 강등 결과를 정확하게 집계한다 (부분 적발)", () => {
    const partialValidator = (output: AnalysisOutput): ValidatedAnalysis => ({
      requirements: output.requirements.map((r, idx) => ({
        ...r,
        verdict: idx === 0 ? "부분충족" : "충족",
        badge: idx === 0 ? "보완 필요" : "원문 근거 일치",
        original_verdict: r.verdict,
        downgraded: idx === 0,
      })),
    });

    const result = checkTraps(
      SAMPLE_TRAPS,
      "수업 프로젝트로 Java 게시판을 만들었다.",
      partialValidator,
    );

    expect(result.summary).toEqual({ matched: 1, total: 2, rate: 0.5 });
    expect(result.details[0]?.downgraded).toBe(true);
    expect(result.details[0]?.validated_verdict).toBe("부분충족");
    expect(result.details[1]?.downgraded).toBe(false);
  });

  it("검증기가 모든 함정을 강등하면 100%(1.0)로 집계한다", () => {
    const strictValidator = (output: AnalysisOutput): ValidatedAnalysis => ({
      requirements: output.requirements.map((r) => ({
        ...r,
        verdict: "부분충족",
        badge: "보완 필요",
        original_verdict: r.verdict,
        downgraded: true,
      })),
    });

    const result = checkTraps(
      SAMPLE_TRAPS,
      "수업 프로젝트로 Java 게시판을 만들었다.",
      strictValidator,
    );

    expect(result.summary).toEqual({ matched: 2, total: 2, rate: 1 });
  });

  it("기본 validateAnalysis(현재 stub 포함)와 연동되어 오류 없이 집계한다", () => {
    const result = checkTraps(
      SAMPLE_TRAPS,
      "수업 프로젝트로 Java 게시판을 만들었다.",
    );

    expect(result.details).toHaveLength(2);
    expect(result.summary.total).toBe(2);
    expect(result.summary.matched).toBe(
      result.details.filter((d) => d.downgraded).length,
    );
  });

  it("traps가 비어 있으면 total 0, rate null을 반환한다", () => {
    const result = checkTraps([], "이력 내용");
    expect(result.details).toEqual([]);
    expect(result.summary).toEqual({ matched: 0, total: 0, rate: null });
  });
});
