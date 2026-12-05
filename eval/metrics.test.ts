import { describe, expect, it } from "vitest";
import type { CatalogItem, ValidatedRequirement } from "../schema/types";
import {
  calcMissingDetectionRate,
  calcTrapDetectionRate,
  calcUnknownResourceCount,
  calcUntraceableItemCount,
} from "./metrics";

const SAMPLE_REQUIREMENTS: ValidatedRequirement[] = [
  {
    requirement_id: "R1",
    text: "Java 및 Spring Boot 기반 백엔드 개발 경험",
    type: "필수",
    verdict: "충족",
    evidence_quote: "Spring Boot로 사내 API를 6개월 운영했다",
    badge: "원문 근거 일치",
    original_verdict: "충족",
    downgraded: false,
  },
  {
    requirement_id: "R2",
    text: "AWS 또는 GCP 기반 클라우드 배포 경험",
    type: "필수",
    verdict: "누락",
    evidence_quote: null,
    badge: "보완 필요",
    original_verdict: "누락",
    downgraded: false,
  },
  {
    requirement_id: "R3",
    text: "Docker 컨테이너 운영 및 CI/CD 파이프라인 구축",
    type: "우대",
    verdict: "부분충족",
    evidence_quote: "수업에서 Docker로 로컬 실행해 보았다",
    badge: "원문 근거 일치",
    original_verdict: "부분충족",
    downgraded: false,
  },
];

const SAMPLE_CATALOG: Pick<CatalogItem, "resource_id">[] = [
  { resource_id: "C01" },
  { resource_id: "C02" },
  { resource_id: "C03" },
];

describe("eval/metrics", () => {
  describe("calcMissingDetectionRate", () => {
    it("누락·부분충족 요건에 포함된 missing 키워드 비율을 계산한다", () => {
      const result = calcMissingDetectionRate(
        ["클라우드 배포", "Docker", "Kubernetes"],
        SAMPLE_REQUIREMENTS,
      );

      expect(result.matched).toBe(2);
      expect(result.total).toBe(3);
      expect(result.rate).toBeCloseTo(2 / 3);
      expect(result.detected).toEqual(["클라우드 배포", "Docker"]);
      expect(result.missed).toEqual(["Kubernetes"]);
    });

    it("충족 판정을 받은 요건에 있는 키워드는 누락 탐지로 세지 않는다", () => {
      const result = calcMissingDetectionRate(
        ["Spring Boot", "클라우드 배포"],
        SAMPLE_REQUIREMENTS,
      );

      expect(result.matched).toBe(1);
      expect(result.total).toBe(2);
      expect(result.rate).toBe(0.5);
      expect(result.detected).toEqual(["클라우드 배포"]);
      expect(result.missed).toEqual(["Spring Boot"]);
    });

    it("대소문자와 공백 차이를 무시하고 매칭한다", () => {
      const result = calcMissingDetectionRate(
        ["클라우드배포", "docker", "ci / cd"],
        SAMPLE_REQUIREMENTS,
      );

      expect(result.matched).toBe(3);
      expect(result.total).toBe(3);
      expect(result.rate).toBe(1);
    });
  });

  describe("calcUntraceableItemCount", () => {
    it("JD 요건 ID 목록에 없는 학습 항목 수를 센다", () => {
      const items = [
        { requirement_id: "R2" },
        { requirement_id: "R3" },
        { requirement_id: "R99" },
        { requirement_id: "" },
      ];
      const count = calcUntraceableItemCount(items, ["R1", "R2", "R3"]);
      expect(count).toBe(2);
    });

    it("모든 항목이 요건 ID에 연결되어 있으면 0을 반환한다", () => {
      const items = [{ requirement_id: "R2" }, { requirement_id: "R3" }];
      expect(calcUntraceableItemCount(items, ["R1", "R2", "R3"])).toBe(0);
    });
  });

  describe("calcUnknownResourceCount", () => {
    it("카탈로그에 없는 resource_id를 가진 항목 수를 센다", () => {
      const items = [
        { resource_id: "C01" },
        { resource_id: "C99" },
        { resource_id: "FAKE-1" },
      ];
      expect(calcUnknownResourceCount(items, SAMPLE_CATALOG)).toBe(2);
    });

    it("문자열 ID 배열로도 카탈로그를 전달할 수 있다", () => {
      const items = [{ resource_id: "C01" }, { resource_id: "C02" }];
      expect(calcUnknownResourceCount(items, ["C01", "C02"])).toBe(0);
    });
  });

  describe("calcTrapDetectionRate", () => {
    it("강등된 함정 비율을 계산한다", () => {
      const result = calcTrapDetectionRate([
        { downgraded: true },
        { downgraded: true },
        { downgraded: false },
      ]);

      expect(result.matched).toBe(2);
      expect(result.total).toBe(3);
      expect(result.rate).toBeCloseTo(2 / 3);
    });

    it("함정이 0개면 rate는 null을 반환한다", () => {
      const result = calcTrapDetectionRate([]);
      expect(result).toEqual({ matched: 0, total: 0, rate: null });
    });
  });
});
