import { describe, expect, it } from "vitest";
import type { AnalysisOutput } from "../schema/types";
import { validateAnalysis } from "./index";

describe("validateAnalysis (V1 기본 동작)", () => {
  const resume = "Spring Boot로 사내 REST API를 6개월간 개발하고 운영했습니다.";

  it("이력 원문의 부분 문자열이 일치하면 원문 근거 일치 배지를 부여하고 강등하지 않는다", () => {
    const input: AnalysisOutput = {
      requirements: [
        {
          requirement_id: "R1",
          text: "Spring Boot 기반 API 개발 경험",
          type: "필수",
          verdict: "충족",
          evidence_quote: "Spring Boot로 사내 REST API를 6개월간 개발하고 운영했습니다",
        },
      ],
    };

    const result = validateAnalysis(input, resume);
    expect(result.requirements[0]).toEqual({
      ...input.requirements[0],
      badge: "원문 근거 일치",
      original_verdict: "충족",
      downgraded: false,
    });
  });

  it("인용이 이력에 없으면 한 단계 강등하고 original_verdict와 downgraded를 기록한다", () => {
    const input: AnalysisOutput = {
      requirements: [
        {
          requirement_id: "R1",
          text: "Kubernetes 운영 경험",
          type: "필수",
          verdict: "충족",
          evidence_quote: "Kubernetes 클러스터를 직접 구축했습니다",
        },
        {
          requirement_id: "R2",
          text: "Kafka 경험",
          type: "우대",
          verdict: "부분충족",
          evidence_quote: "Kafka로 대용량 이벤트를 처리했습니다",
        },
      ],
    };

    const result = validateAnalysis(input, resume);
    expect(result.requirements[0]).toMatchObject({
      verdict: "부분충족",
      original_verdict: "충족",
      downgraded: true,
      badge: "보완 필요",
    });
    expect(result.requirements[1]).toMatchObject({
      verdict: "누락",
      original_verdict: "부분충족",
      downgraded: true,
      badge: "보완 필요",
    });
  });

  it("원래 누락 판정은 강등하지 않고 보완 필요 배지만 부여한다", () => {
    const input: AnalysisOutput = {
      requirements: [
        {
          requirement_id: "R3",
          text: "AWS 배포 경험",
          type: "필수",
          verdict: "누락",
          evidence_quote: null,
        },
      ],
    };

    const result = validateAnalysis(input, resume);
    expect(result.requirements[0]).toMatchObject({
      verdict: "누락",
      original_verdict: "누락",
      downgraded: false,
      badge: "보완 필요",
    });
  });
});
