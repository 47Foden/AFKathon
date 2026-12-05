import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { SampleInput } from "../schema/api";
import type { AnalysisOutput, CatalogItem, ValidatedAnalysis } from "../schema/types";
import type { PathGuardGoldenOutput } from "./collect";
import { writeReportFile } from "./report";
import {
  NOT_MEASURED,
  type ChatGptGoldenOutput,
  type GoldenAnswer,
} from "./run-golden";

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

describe("eval/report", () => {
  it("결과 파일이 하나도 없어도 '측정 전' 칸이 있는 비교표 리포트를 생성한다", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-report-empty-"));
    try {
      const outputPath = path.join(tmpDir, "report.md");
      const { markdown } = writeReportFile({
        goldenDir: path.join(tmpDir, "golden"),
        catalogPath: path.join(tmpDir, "catalog.json"),
        pathguardDir: path.join(tmpDir, "outputs", "pathguard"),
        chatgptDir: path.join(tmpDir, "outputs", "chatgpt"),
        outputPath,
        now: new Date("2026-04-12T10:30:00.000Z"),
      });

      expect(fs.existsSync(outputPath)).toBe(true);
      expect(markdown).toContain("# PathGuard 평가 리포트");
      expect(markdown).toContain("| 지표 | PathGuard | ChatGPT | 목표 |");
      expect(markdown).toContain(
        `| 누락 탐지율 | ${NOT_MEASURED} | ${NOT_MEASURED} | ChatGPT 이상 |`,
      );
      expect(markdown).toContain(
        `| 근거 없는 항목 수 | ${NOT_MEASURED} | ${NOT_MEASURED} | 0건 |`,
      );
      expect(markdown).toContain(
        `| 실재하지 않는 자료 수 | ${NOT_MEASURED} | ${NOT_MEASURED} | 0건 |`,
      );
      expect(markdown).toContain(
        `| 함정 적발률 | ${NOT_MEASURED} | ${NOT_MEASURED} | 100% |`,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("픽스처 결과 파일을 넣으면 지표 표와 세트별 상세가 정확한 숫자로 채워진다", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-report-fixture-"));
    try {
      const goldenDir = path.join(tmpDir, "golden");
      const catalogPath = path.join(tmpDir, "catalog.json");
      const pathguardDir = path.join(tmpDir, "outputs", "pathguard");
      const chatgptDir = path.join(tmpDir, "outputs", "chatgpt");
      const outputPath = path.join(tmpDir, "report.md");

      const catalog: CatalogItem[] = [
        {
          resource_id: "C01",
          title: "Docker 입문",
          type: "공식 문서",
          url: "https://example.com/docker",
          tags: ["Docker"],
          est_hours: 4,
          checked_at: "2026-04-01",
        },
      ];
      writeJson(catalogPath, catalog);

      writeJson(path.join(goldenDir, "backend-1", "input.json"), {
        jds: ["Docker 배포 경험"],
        resume: "Java 학습 경험",
        weeks: 6,
        hours_per_week: 8,
      } satisfies SampleInput);

      writeJson(path.join(goldenDir, "backend-1", "answer.json"), {
        missing: ["Docker"],
        traps: [
          {
            requirement_text: "Docker 실무 운영",
            fake_quote: "Docker 클러스터를 2년 운영했다",
          },
        ],
      } satisfies GoldenAnswer);

      writeJson(path.join(pathguardDir, "backend-1.json"), {
        analyze: {
          source: "llm",
          requirements: [
            {
              requirement_id: "R1",
              text: "Docker 기반 컨테이너 배포 경험",
              type: "필수",
              verdict: "누락",
              evidence_quote: null,
              badge: "보완 필요",
              original_verdict: "누락",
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
                proof_of_skill: "Dockerfile 작성 및 컨테이너 실행 로그",
                est_hours: 4,
                why: "컨테이너 기초 보완",
                resource: catalog[0]!,
              },
            ],
            removed: { untraceable: 1, unknown_resource: 2 },
          },
        ],
      } satisfies PathGuardGoldenOutput);

      writeJson(path.join(chatgptDir, "backend-1.json"), {
        model: "ChatGPT (GPT-4o)",
        measured_at: "2026-04-12",
        detected_gaps: ["Docker 배포 경험"],
        items: [
          {
            title: "Docker 실습",
            linked_to_jd: true,
            resource_exists: true,
          },
          {
            title: "임의 추천 항목",
            linked_to_jd: false,
            resource_exists: false,
          },
        ],
        traps: [{ requirement_text: "Docker 실무 운영", caught: false }],
      } satisfies ChatGptGoldenOutput);

      const strictValidator = (output: AnalysisOutput): ValidatedAnalysis => ({
        requirements: output.requirements.map((r) => ({
          ...r,
          verdict: "부분충족",
          badge: "보완 필요",
          original_verdict: r.verdict,
          downgraded: true,
        })),
      });

      const { markdown } = writeReportFile({
        goldenDir,
        catalogPath,
        pathguardDir,
        chatgptDir,
        outputPath,
        validator: strictValidator,
        now: new Date("2026-04-12T10:30:00.000Z"),
      });

      expect(markdown).toContain(
        "| 누락 탐지율 | 100.0% (1/1) | 100.0% (1/1) | ChatGPT 이상 |",
      );
      expect(markdown).toContain("| 근거 없는 항목 수 | 0건 | 1건 | 0건 |");
      expect(markdown).toContain(
        "| 실재하지 않는 자료 수 | 0건 | 1건 | 0건 |",
      );
      expect(markdown).toContain(
        "| 함정 적발률 | 100.0% (1/1) | 0.0% (0/1) | 100% |",
      );
      expect(markdown).toContain("| backend-1 | PathGuard |");
      expect(markdown).toContain("| backend-1 | ChatGPT |");
      expect(markdown).toContain("V2 요건 미추적 1건, V3 미등록 자료 2건 제거");
      expect(markdown).toContain("ChatGPT (GPT-4o) / 2026-04-12");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
