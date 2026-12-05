import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  evaluateGoldenSets,
  formatCountMetric,
  formatRateMetric,
  NOT_MEASURED,
  type GoldenEvaluationResult,
  type RunGoldenOptions,
} from "./run-golden";

export interface ReportOptions extends RunGoldenOptions {
  outputPath?: string;
}

export interface GeneratedReport {
  result: GoldenEvaluationResult;
  reportPath: string;
  markdown: string;
}

function formatDisplayTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mi = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

export function generateReportMarkdown(result: GoldenEvaluationResult): string {
  const lines: string[] = [];
  const measuredTime = formatDisplayTimestamp(result.evaluatedAt);

  lines.push("# PathGuard 평가 리포트");
  lines.push("");
  lines.push(`- **측정 일시**: ${measuredTime}`);
  lines.push(
    `- **평가 범위**: 골든 세트 ${result.sets.length}개 (PathGuard ${result.summary.pathguard.measuredSets}개 · ChatGPT ${result.summary.chatgpt.measuredSets}개 측정)`,
  );
  lines.push(
    `- **카탈로그**: ${result.catalogLoaded ? `${result.catalogCount}개 항목 검증 기준` : "미로드 (`data/catalog.json` 없음)"}`,
  );
  lines.push("");

  lines.push("## 핵심 지표 비교 (발표 슬라이드용)");
  lines.push("");
  lines.push("| 지표 | PathGuard | ChatGPT | 목표 |");
  lines.push("| --- | :---: | :---: | --- |");
  lines.push(
    `| 누락 탐지율 | ${formatRateMetric(result.summary.pathguard.missingDetection)} | ${formatRateMetric(result.summary.chatgpt.missingDetection)} | ChatGPT 이상 |`,
  );
  lines.push(
    `| 근거 없는 항목 수 | ${formatCountMetric(result.summary.pathguard.untraceableItems)} | ${formatCountMetric(result.summary.chatgpt.untraceableItems)} | 0건 |`,
  );
  lines.push(
    `| 실재하지 않는 자료 수 | ${formatCountMetric(result.summary.pathguard.unknownResources)} | ${formatCountMetric(result.summary.chatgpt.unknownResources)} | 0건 |`,
  );
  lines.push(
    `| 함정 적발률 | ${formatRateMetric(result.summary.pathguard.trapDetection)} | ${formatRateMetric(result.summary.chatgpt.trapDetection)} | 100% |`,
  );
  lines.push(
    `| 소요 시간 (현장 테스트) | ${NOT_MEASURED} (\`eval/field-test.md\`) | ${NOT_MEASURED} (\`eval/field-test.md\`) | ChatGPT 대비 단축 |`,
  );
  lines.push("");

  lines.push("## 세트별 상세");
  lines.push("");
  if (result.sets.length === 0) {
    lines.push(
      `현재 등록된 골든 테스트셋이 없어 모든 지표가 **${NOT_MEASURED}** 상태입니다.`,
    );
    lines.push(
      "`data/golden/<세트이름>/`와 결과 파일(`eval/outputs/pathguard/`, `eval/outputs/chatgpt/`)을 준비한 뒤 `npm run eval:report`를 다시 실행하세요.",
    );
  } else {
    lines.push(
      "| 세트 | 도구 | 누락 탐지율 | 근거 없는 항목 | 실재하지 않는 자료 | 함정 적발률 | 추천 항목 수 |",
    );
    lines.push("| --- | --- | :---: | :---: | :---: | :---: | :---: |");
    for (const set of result.sets) {
      const pgItems =
        set.pathguard.totalPlanItems === null
          ? NOT_MEASURED
          : `${set.pathguard.totalPlanItems}개`;
      const gptItems =
        set.chatgpt.totalPlanItems === null
          ? NOT_MEASURED
          : `${set.chatgpt.totalPlanItems}개`;

      lines.push(
        `| ${set.setName} | PathGuard | ${formatRateMetric(set.pathguard.missingDetection)} | ${formatCountMetric(set.pathguard.untraceableItems)} | ${formatCountMetric(set.pathguard.unknownResources)} | ${formatRateMetric(set.pathguard.trapDetection)} | ${pgItems} |`,
      );
      lines.push(
        `| ${set.setName} | ChatGPT | ${formatRateMetric(set.chatgpt.missingDetection)} | ${formatCountMetric(set.chatgpt.untraceableItems)} | ${formatCountMetric(set.chatgpt.unknownResources)} | ${formatRateMetric(set.chatgpt.trapDetection)} | ${gptItems} |`,
      );
    }

    const detailNotes: string[] = [];
    for (const set of result.sets) {
      if (set.pathguard.removedByValidator) {
        const { untraceable, unknown_resource } =
          set.pathguard.removedByValidator;
        if (untraceable > 0 || unknown_resource > 0) {
          detailNotes.push(
            `- **${set.setName} (PathGuard 검증기 사전 차단)**: V2 요건 미추적 ${untraceable}건, V3 미등록 자료 ${unknown_resource}건 제거`,
          );
        }
      }
      if (set.chatgpt.available && (set.chatgpt.model || set.chatgpt.measuredAt)) {
        const meta = [set.chatgpt.model, set.chatgpt.measuredAt]
          .filter(Boolean)
          .join(" / ");
        detailNotes.push(`- **${set.setName} (ChatGPT 측정 정보)**: ${meta}`);
      }
    }

    if (detailNotes.length > 0) {
      lines.push("");
      lines.push("### 비고");
      lines.push("");
      lines.push(...detailNotes);
    }
  }

  lines.push("");
  return lines.join("\n");
}

export function writeReportFile(options: ReportOptions = {}): GeneratedReport {
  const outputPath =
    options.outputPath ?? path.resolve(process.cwd(), "eval", "report.md");
  const result = evaluateGoldenSets(options);
  const markdown = generateReportMarkdown(result);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, markdown, "utf-8");
  return { result, reportPath: outputPath, markdown };
}

function isDirectRun(metaUrl: string): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  const a = path.resolve(entry);
  const b = path.resolve(fileURLToPath(metaUrl));
  return process.platform === "win32"
    ? a.toLowerCase() === b.toLowerCase()
    : a === b;
}

if (isDirectRun(import.meta.url)) {
  const { reportPath, result } = writeReportFile();
  console.log(
    `리포트를 생성했습니다: ${reportPath} (골든 세트 ${result.sets.length}개)`,
  );
}
