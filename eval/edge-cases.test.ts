import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { CatalogItem } from "../schema/types";
import { lintCatalog } from "./catalog-lint";
import type { PathGuardGoldenOutput } from "./collect";
import {
  calcMissingDetectionRate,
  calcTrapDetectionRate,
  calcUnknownResourceCount,
  calcUntraceableItemCount,
} from "./metrics";
import { generateReportMarkdown } from "./report";
import {
  evaluateGoldenSets,
  formatCountMetric,
  formatRateMetric,
  NOT_MEASURED,
  type ChatGptGoldenOutput,
  type GoldenAnswer,
} from "./run-golden";

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

describe("eval 엣지 케이스", () => {
  describe("빈 결과 처리", () => {
    it("모든 입력이 비어 있을 때 0으로 나누기 없이 안전하게 결과를 반환한다", () => {
      expect(calcMissingDetectionRate([], [])).toEqual({
        matched: 0,
        total: 0,
        rate: null,
        detected: [],
        missed: [],
      });
      expect(calcUntraceableItemCount([], [])).toBe(0);
      expect(calcUnknownResourceCount([], [])).toBe(0);
      expect(calcTrapDetectionRate([])).toEqual({
        matched: 0,
        total: 0,
        rate: null,
      });

      const lint = lintCatalog([], { today: "2026-04-12" });
      expect(lint.ok).toBe(true);
      expect(lint.totalItems).toBe(0);
      expect(lint.tagCounts).toEqual([]);
    });

    it("분모가 0인 측정 완료 비율과 미측정(null)을 구분해 포맷한다", () => {
      expect(formatRateMetric(null)).toBe(NOT_MEASURED);
      expect(formatRateMetric({ matched: 0, total: 0, rate: null })).toBe(
        "- (0/0)",
      );
      expect(formatCountMetric(null)).toBe(NOT_MEASURED);
      expect(formatCountMetric(0)).toBe("0건");
    });

    it("결과 파일은 존재하지만 내부 배열이 모두 비어 있는 세트를 안전하게 집계한다", () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-edge-empty-"));
      try {
        const goldenDir = path.join(tmpDir, "golden");
        const pathguardDir = path.join(tmpDir, "outputs", "pathguard");
        const chatgptDir = path.join(tmpDir, "outputs", "chatgpt");

        writeJson(path.join(goldenDir, "empty-set", "answer.json"), {
          missing: [],
          traps: [],
        } satisfies GoldenAnswer);

        writeJson(path.join(pathguardDir, "empty-set.json"), {
          analyze: { source: "llm", requirements: [] },
          plans: [],
        } satisfies PathGuardGoldenOutput);

        writeJson(path.join(chatgptDir, "empty-set.json"), {
          measured_at: "2026-04-12",
          detected_gaps: [],
          items: [],
        } satisfies ChatGptGoldenOutput);

        const result = evaluateGoldenSets({
          goldenDir,
          catalogPath: path.join(tmpDir, "missing-catalog.json"),
          pathguardDir,
          chatgptDir,
        });

        expect(result.sets).toHaveLength(1);
        expect(result.summary.pathguard.untraceableItems).toBe(0);
        expect(result.summary.pathguard.unknownResources).toBe(0);
        expect(formatRateMetric(result.summary.pathguard.missingDetection)).toBe(
          "- (0/0)",
        );
        expect(result.summary.chatgpt.untraceableItems).toBe(0);
        expect(result.summary.chatgpt.unknownResources).toBe(0);

        const md = generateReportMarkdown(result);
        expect(md).toContain("| empty-set | PathGuard |");
        expect(md).toContain("| empty-set | ChatGPT |");
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });

  describe("요건 0개 처리", () => {
    it("요건이 0개일 때 missing 키워드는 모두 미탐지(0%)이고 학습 항목은 전부 근거 없음으로 집계된다", () => {
      const missing = calcMissingDetectionRate(["클라우드 배포", "Redis"], []);
      expect(missing).toEqual({
        matched: 0,
        total: 2,
        rate: 0,
        detected: [],
        missed: ["클라우드 배포", "Redis"],
      });

      const untraceable = calcUntraceableItemCount(
        [{ requirement_id: "R1" }, { requirement_id: "R2" }],
        [],
      );
      expect(untraceable).toBe(2);
    });

    it("골든 평가에서 PathGuard 요건이 0개이고 떠도는 항목이 있으면 누락 0%, 근거 없음 1건으로 집계한다", () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-edge-zero-req-"));
      try {
        const goldenDir = path.join(tmpDir, "golden");
        const catalogPath = path.join(tmpDir, "catalog.json");
        const pathguardDir = path.join(tmpDir, "outputs", "pathguard");

        const catalog: CatalogItem[] = [
          {
            resource_id: "C01",
            title: "테스트 자료",
            type: "공식 문서",
            url: "https://example.com/doc",
            tags: ["Backend"],
            est_hours: 2,
            checked_at: "2026-04-01",
          },
        ];
        writeJson(catalogPath, catalog);
        writeJson(path.join(goldenDir, "zero-req", "answer.json"), {
          missing: ["Docker"],
        } satisfies GoldenAnswer);
        writeJson(path.join(pathguardDir, "zero-req.json"), {
          analyze: { source: "llm", requirements: [] },
          plans: [
            {
              source: "llm",
              plan_items: [
                {
                  item_id: "R1-1",
                  requirement_id: "R1",
                  resource_id: "C01",
                  proof_of_skill: "실습",
                  est_hours: 2,
                  why: "테스트",
                  resource: catalog[0]!,
                },
              ],
              removed: { untraceable: 0, unknown_resource: 0 },
            },
          ],
        } satisfies PathGuardGoldenOutput);

        const result = evaluateGoldenSets({
          goldenDir,
          catalogPath,
          pathguardDir,
          chatgptDir: path.join(tmpDir, "outputs", "chatgpt"),
        });

        expect(result.summary.pathguard.missingDetection).toEqual({
          matched: 0,
          total: 1,
          rate: 0,
        });
        expect(result.summary.pathguard.untraceableItems).toBe(1);
        expect(result.summary.pathguard.unknownResources).toBe(0);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });

  describe("키워드 대소문자·공백·NFKC 차이 처리", () => {
    it("대소문자, 다중 공백, 탭/줄바꿈, 전각 문자가 달라도 동일 키워드로 탐지한다", () => {
      const reqs = [
        { text: "  Spring   Boot 기반 API 개발 ", verdict: "부분충족" as const },
        { text: "클라우드배포 및 CI/CD 구축", verdict: "누락" as const },
        { text: "MySQL\t인덱스\n튜닝", verdict: "누락" as const },
      ];

      const result = calcMissingDetectionRate(
        [
          "spring boot",
          "ＳＰＲＩＮＧＢＯＯＴ",
          "클라우드 배포",
          "ci / cd",
          "mysql 인덱스",
        ],
        reqs,
      );

      expect(result.matched).toBe(5);
      expect(result.total).toBe(5);
      expect(result.rate).toBe(1);
      expect(result.missed).toEqual([]);
    });

    it("공백만 있는 빈 키워드는 임의 문장에 잘못 매칭되지 않는다", () => {
      const result = calcMissingDetectionRate(
        ["   ", ""],
        [{ text: "아무 요건 문장", verdict: "누락" }],
      );
      expect(result.matched).toBe(0);
      expect(result.total).toBe(2);
      expect(result.rate).toBe(0);
    });
  });
});
