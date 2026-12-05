import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { SampleInput } from "../schema/api";
import type { AnalysisOutput, CatalogItem, ValidatedAnalysis } from "../schema/types";
import type { PathGuardGoldenOutput } from "./collect";
import {
  evaluateGoldenSets,
  formatCountMetric,
  formatGoldenConsoleSummary,
  formatRateMetric,
  NOT_MEASURED,
  type ChatGptGoldenOutput,
  type GoldenAnswer,
} from "./run-golden";

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

describe("eval/run-golden", () => {
  it("골든 세트와 결과 파일이 하나도 없으면 모든 지표가 '측정 전'으로 표시된다", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-golden-empty-"));
    try {
      const result = evaluateGoldenSets({
        goldenDir: path.join(tmpDir, "golden"),
        catalogPath: path.join(tmpDir, "catalog.json"),
        pathguardDir: path.join(tmpDir, "outputs", "pathguard"),
        chatgptDir: path.join(tmpDir, "outputs", "chatgpt"),
        now: new Date("2026-04-12T10:00:00.000Z"),
      });

      expect(result.sets).toHaveLength(0);
      expect(result.summary.pathguard.missingDetection).toBeNull();
      expect(result.summary.pathguard.untraceableItems).toBeNull();
      expect(result.summary.pathguard.unknownResources).toBeNull();
      expect(result.summary.pathguard.trapDetection).toBeNull();
      expect(result.summary.chatgpt.missingDetection).toBeNull();

      const summary = formatGoldenConsoleSummary(result);
      expect(summary).toContain(`| 누락 탐지율 | ${NOT_MEASURED} | ${NOT_MEASURED} |`);
      expect(summary).toContain(`| 근거 없는 항목 수 | ${NOT_MEASURED} | ${NOT_MEASURED} |`);
      expect(summary).toContain(`| 실재하지 않는 자료 수 | ${NOT_MEASURED} | ${NOT_MEASURED} |`);
      expect(summary).toContain(`| 함정 적발률 | ${NOT_MEASURED} | ${NOT_MEASURED} |`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("픽스처 결과 파일을 넣으면 PathGuard와 ChatGPT 지표를 정확히 계산한다", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-golden-fixture-"));
    try {
      const goldenDir = path.join(tmpDir, "golden");
      const catalogPath = path.join(tmpDir, "catalog.json");
      const pathguardDir = path.join(tmpDir, "outputs", "pathguard");
      const chatgptDir = path.join(tmpDir, "outputs", "chatgpt");

      const catalog: CatalogItem[] = [
        {
          resource_id: "C01",
          title: "클라우드 배포 가이드",
          type: "공식 문서",
          url: "https://example.com/cloud",
          tags: ["클라우드 배포"],
          est_hours: 4,
          checked_at: "2026-04-01",
        },
        {
          resource_id: "C02",
          title: "Redis 공식 가이드",
          type: "공식 문서",
          url: "https://example.com/redis",
          tags: ["Redis"],
          est_hours: 3,
          checked_at: "2026-04-01",
        },
      ];
      writeJson(catalogPath, catalog);

      const input: SampleInput = {
        jds: ["클라우드 배포 경험 및 Redis 캐시 설계"],
        resume: "Java Spring 프로젝트 경험",
        weeks: 8,
        hours_per_week: 10,
      };
      const answer: GoldenAnswer = {
        missing: ["클라우드 배포", "Redis"],
        partial: ["Spring 실무"],
        traps: [
          {
            requirement_text: "Spring 기반 실무 경험",
            fake_quote: "Spring으로 실서비스를 운영했다",
          },
        ],
      };
      writeJson(path.join(goldenDir, "set1", "input.json"), input);
      writeJson(path.join(goldenDir, "set1", "answer.json"), answer);

      const pgOutput: PathGuardGoldenOutput = {
        analyze: {
          source: "llm",
          requirements: [
            {
              requirement_id: "R1",
              text: "AWS 기반 클라우드 배포 경험",
              type: "필수",
              verdict: "누락",
              evidence_quote: null,
              badge: "보완 필요",
              original_verdict: "누락",
              downgraded: false,
            },
            {
              requirement_id: "R2",
              text: "Redis 캐시 설계 및 운영",
              type: "우대",
              verdict: "부분충족",
              evidence_quote: "캐시 개념 학습",
              badge: "원문 근거 일치",
              original_verdict: "부분충족",
              downgraded: false,
            },
          ],
        },
        plans: [
          {
            source: "llm",
            plan_items: [
              {
                item_id: "R1-1",
                requirement_id: "R1",
                resource_id: "C01",
                proof_of_skill: "배포 스크립트 작성",
                est_hours: 4,
                why: "클라우드 배포 보완",
                resource: catalog[0]!,
              },
            ],
            removed: { untraceable: 0, unknown_resource: 0 },
          },
          {
            source: "llm",
            plan_items: [
              {
                item_id: "R2-1",
                requirement_id: "R2",
                resource_id: "C02",
                proof_of_skill: "Redis 캐시 적용 PR",
                est_hours: 3,
                why: "캐시 실무 보완",
                resource: catalog[1]!,
              },
            ],
            removed: { untraceable: 0, unknown_resource: 1 },
          },
        ],
      };
      writeJson(path.join(pathguardDir, "set1.json"), pgOutput);

      const gptOutput: ChatGptGoldenOutput = {
        model: "ChatGPT (GPT-4o)",
        measured_at: "2026-04-12",
        detected_gaps: ["AWS 클라우드 배포 경험"],
        items: [
          {
            title: "클라우드 배포",
            jd_evidence: "클라우드 배포 경험",
            linked_to_jd: true,
            resource_url: "https://example.com/cloud",
            resource_exists: true,
          },
          {
            title: "GraphQL 입문",
            jd_evidence: null,
            linked_to_jd: false,
            resource_url: "https://example.com/404",
            resource_exists: false,
          },
        ],
        traps: [{ requirement_text: "Spring 기반 실무 경험", caught: false }],
      };
      writeJson(path.join(chatgptDir, "set1.json"), gptOutput);

      const strictValidator = (output: AnalysisOutput): ValidatedAnalysis => ({
        requirements: output.requirements.map((r) => ({
          ...r,
          verdict: "부분충족",
          badge: "보완 필요",
          original_verdict: r.verdict,
          downgraded: true,
        })),
      });

      const result = evaluateGoldenSets({
        goldenDir,
        catalogPath,
        pathguardDir,
        chatgptDir,
        validator: strictValidator,
        now: new Date("2026-04-12T10:00:00.000Z"),
      });

      expect(result.sets).toHaveLength(1);
      expect(formatRateMetric(result.summary.pathguard.missingDetection)).toBe(
        "100.0% (2/2)",
      );
      expect(formatCountMetric(result.summary.pathguard.untraceableItems)).toBe(
        "0건",
      );
      expect(formatCountMetric(result.summary.pathguard.unknownResources)).toBe(
        "0건",
      );
      expect(formatRateMetric(result.summary.pathguard.trapDetection)).toBe(
        "100.0% (1/1)",
      );

      expect(formatRateMetric(result.summary.chatgpt.missingDetection)).toBe(
        "50.0% (1/2)",
      );
      expect(formatCountMetric(result.summary.chatgpt.untraceableItems)).toBe(
        "1건",
      );
      expect(formatCountMetric(result.summary.chatgpt.unknownResources)).toBe(
        "1건",
      );
      expect(formatRateMetric(result.summary.chatgpt.trapDetection)).toBe(
        "0.0% (0/1)",
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("한쪽 도구 결과 파일만 있으면 없는 쪽만 '측정 전'으로 표시한다", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-golden-partial-"));
    try {
      const goldenDir = path.join(tmpDir, "golden");
      const chatgptDir = path.join(tmpDir, "outputs", "chatgpt");

      writeJson(path.join(goldenDir, "set1", "answer.json"), {
        missing: ["클라우드 배포"],
      } satisfies GoldenAnswer);

      writeJson(path.join(chatgptDir, "set1.json"), {
        measured_at: "2026-04-12",
        detected_gaps: ["클라우드 배포 경험"],
        items: [{ title: "배포 실습", linked_to_jd: true, resource_exists: true }],
      } satisfies ChatGptGoldenOutput);

      const result = evaluateGoldenSets({
        goldenDir,
        catalogPath: path.join(tmpDir, "missing-catalog.json"),
        pathguardDir: path.join(tmpDir, "outputs", "pathguard"),
        chatgptDir,
      });

      expect(result.sets).toHaveLength(1);
      expect(result.sets[0]?.pathguard.available).toBe(false);
      expect(formatRateMetric(result.summary.pathguard.missingDetection)).toBe(
        NOT_MEASURED,
      );
      expect(result.sets[0]?.chatgpt.available).toBe(true);
      expect(formatRateMetric(result.summary.chatgpt.missingDetection)).toBe(
        "100.0% (1/1)",
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
