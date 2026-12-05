import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { SampleInput } from "../schema/api";
import type { CatalogItem } from "../schema/types";
import { validateAnalysis } from "../validators/index";
import type { PathGuardGoldenOutput } from "./collect";
import {
  calcMissingDetectionRate,
  calcMissingDetectionRateFromTexts,
  calcTrapDetectionRate,
  calcUnknownResourceCount,
  calcUntraceableItemCount,
  type RateMetric,
} from "./metrics";
import {
  checkTraps,
  type GoldenTrap,
  type ValidateAnalysisFn,
} from "./trap-check";

export const NOT_MEASURED = "측정 전";

export interface GoldenAnswer {
  missing: string[];
  partial?: string[];
  traps?: GoldenTrap[];
}

export interface ChatGptPlanItem {
  title: string;
  jd_evidence?: string | null;
  linked_to_jd: boolean;
  resource_title?: string;
  resource_url?: string | null;
  resource_exists: boolean;
  note?: string;
}

export interface ChatGptTrapItem {
  requirement_text: string;
  caught: boolean;
}

export interface ChatGptGoldenOutput {
  model?: string;
  measured_at?: string;
  raw_response_file?: string;
  detected_gaps: string[];
  items: ChatGptPlanItem[];
  traps?: ChatGptTrapItem[];
}

export interface ToolMetrics {
  available: boolean;
  missingDetection: RateMetric | null;
  untraceableItems: number | null;
  unknownResources: number | null;
  trapDetection: RateMetric | null;
  totalPlanItems: number | null;
  removedByValidator?: {
    untraceable: number;
    unknown_resource: number;
  };
  model?: string;
  measuredAt?: string;
}

export interface SetEvaluation {
  setName: string;
  missingKeywordsCount: number;
  trapsCount: number;
  pathguard: ToolMetrics;
  chatgpt: ToolMetrics;
}

export interface AggregatedToolMetrics {
  measuredSets: number;
  missingDetection: RateMetric | null;
  untraceableItems: number | null;
  unknownResources: number | null;
  trapDetection: RateMetric | null;
  totalPlanItems: number | null;
}

export interface GoldenEvaluationResult {
  evaluatedAt: string;
  catalogLoaded: boolean;
  catalogCount: number;
  sets: SetEvaluation[];
  summary: {
    pathguard: AggregatedToolMetrics;
    chatgpt: AggregatedToolMetrics;
  };
}

export interface RunGoldenOptions {
  goldenDir?: string;
  catalogPath?: string;
  pathguardDir?: string;
  chatgptDir?: string;
  validator?: ValidateAnalysisFn;
  now?: Date;
}

function readJsonIfExists<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const content = fs.readFileSync(filePath, "utf-8");
  try {
    return JSON.parse(content) as T;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`JSON 파싱 오류 (${filePath}): ${detail}`);
  }
}

function discoverGoldenSets(goldenDir: string): string[] {
  if (!fs.existsSync(goldenDir)) {
    return [];
  }
  return fs
    .readdirSync(goldenDir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        fs.existsSync(path.join(goldenDir, entry.name, "answer.json")),
    )
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, "en"));
}

function aggregateRateMetrics(
  metrics: readonly (RateMetric | null)[],
): RateMetric | null {
  const present = metrics.filter((m): m is RateMetric => m !== null);
  if (present.length === 0) {
    return null;
  }
  const matched = present.reduce((sum, m) => sum + m.matched, 0);
  const total = present.reduce((sum, m) => sum + m.total, 0);
  return {
    matched,
    total,
    rate: total === 0 ? null : matched / total,
  };
}

function aggregateCounts(
  counts: readonly (number | null)[],
): number | null {
  const present = counts.filter((c): c is number => c !== null);
  if (present.length === 0) {
    return null;
  }
  return present.reduce((sum, c) => sum + c, 0);
}

function aggregateTool(toolMetrics: readonly ToolMetrics[]): AggregatedToolMetrics {
  return {
    measuredSets: toolMetrics.filter((m) => m.available).length,
    missingDetection: aggregateRateMetrics(
      toolMetrics.map((m) => m.missingDetection),
    ),
    untraceableItems: aggregateCounts(
      toolMetrics.map((m) => m.untraceableItems),
    ),
    unknownResources: aggregateCounts(
      toolMetrics.map((m) => m.unknownResources),
    ),
    trapDetection: aggregateRateMetrics(
      toolMetrics.map((m) => m.trapDetection),
    ),
    totalPlanItems: aggregateCounts(toolMetrics.map((m) => m.totalPlanItems)),
  };
}

export function evaluateGoldenSets(
  options: RunGoldenOptions = {},
): GoldenEvaluationResult {
  const goldenDir =
    options.goldenDir ?? path.resolve(process.cwd(), "data", "golden");
  const catalogPath =
    options.catalogPath ?? path.resolve(process.cwd(), "data", "catalog.json");
  const pathguardDir =
    options.pathguardDir ??
    path.resolve(process.cwd(), "eval", "outputs", "pathguard");
  const chatgptDir =
    options.chatgptDir ??
    path.resolve(process.cwd(), "eval", "outputs", "chatgpt");
  const validator = options.validator ?? validateAnalysis;
  const evaluatedAt = (options.now ?? new Date()).toISOString();

  const catalog = readJsonIfExists<CatalogItem[]>(catalogPath);
  const catalogLoaded = Array.isArray(catalog);

  const setNames = discoverGoldenSets(goldenDir);
  const sets: SetEvaluation[] = [];

  for (const setName of setNames) {
    const answerPath = path.join(goldenDir, setName, "answer.json");
    const inputPath = path.join(goldenDir, setName, "input.json");
    const answer = readJsonIfExists<GoldenAnswer>(answerPath);
    if (!answer) {
      continue;
    }

    const input = readJsonIfExists<SampleInput>(inputPath);
    const missingKeywords = Array.isArray(answer.missing) ? answer.missing : [];
    const traps = Array.isArray(answer.traps) ? answer.traps : [];

    // 1) PathGuard 결과 평가
    const pgOutput = readJsonIfExists<PathGuardGoldenOutput>(
      path.join(pathguardDir, `${setName}.json`),
    );

    const trapDetectionPg: RateMetric | null =
      input && traps.length > 0
        ? checkTraps(traps, input.resume, validator).summary
        : null;

    let pathguardMetrics: ToolMetrics;
    if (pgOutput) {
      const requirements = pgOutput.analyze?.requirements ?? [];
      const plans = pgOutput.plans ?? [];
      const allPlanItems = plans.flatMap((p) => p.plan_items ?? []);
      const requirementIds = requirements.map((r) => r.requirement_id);

      const removedUntraceable = plans.reduce(
        (sum, p) => sum + (p.removed?.untraceable ?? 0),
        0,
      );
      const removedUnknownResource = plans.reduce(
        (sum, p) => sum + (p.removed?.unknown_resource ?? 0),
        0,
      );

      const unknownResources = catalogLoaded
        ? calcUnknownResourceCount(allPlanItems, catalog)
        : allPlanItems.length === 0
          ? 0
          : null;

      pathguardMetrics = {
        available: true,
        missingDetection: calcMissingDetectionRate(missingKeywords, requirements),
        untraceableItems: calcUntraceableItemCount(allPlanItems, requirementIds),
        unknownResources,
        trapDetection: trapDetectionPg,
        totalPlanItems: allPlanItems.length,
        removedByValidator: {
          untraceable: removedUntraceable,
          unknown_resource: removedUnknownResource,
        },
      };
    } else {
      pathguardMetrics = {
        available: false,
        missingDetection: null,
        untraceableItems: null,
        unknownResources: null,
        trapDetection: trapDetectionPg,
        totalPlanItems: null,
      };
    }

    // 2) ChatGPT 결과 평가
    const gptOutput = readJsonIfExists<ChatGptGoldenOutput>(
      path.join(chatgptDir, `${setName}.json`),
    );

    let chatgptMetrics: ToolMetrics;
    if (gptOutput) {
      const detectedGaps = Array.isArray(gptOutput.detected_gaps)
        ? gptOutput.detected_gaps
        : [];
      const items = Array.isArray(gptOutput.items) ? gptOutput.items : [];
      const gptTraps = Array.isArray(gptOutput.traps) ? gptOutput.traps : [];

      chatgptMetrics = {
        available: true,
        missingDetection: calcMissingDetectionRateFromTexts(
          missingKeywords,
          detectedGaps,
        ),
        untraceableItems: items.filter((item) => !item.linked_to_jd).length,
        unknownResources: items.filter((item) => !item.resource_exists).length,
        trapDetection:
          gptTraps.length > 0
            ? calcTrapDetectionRate(
                gptTraps.map((t) => ({ downgraded: Boolean(t.caught) })),
              )
            : null,
        totalPlanItems: items.length,
        model: gptOutput.model,
        measuredAt: gptOutput.measured_at,
      };
    } else {
      chatgptMetrics = {
        available: false,
        missingDetection: null,
        untraceableItems: null,
        unknownResources: null,
        trapDetection: null,
        totalPlanItems: null,
      };
    }

    sets.push({
      setName,
      missingKeywordsCount: missingKeywords.length,
      trapsCount: traps.length,
      pathguard: pathguardMetrics,
      chatgpt: chatgptMetrics,
    });
  }

  return {
    evaluatedAt,
    catalogLoaded,
    catalogCount: catalogLoaded ? catalog.length : 0,
    sets,
    summary: {
      pathguard: aggregateTool(sets.map((s) => s.pathguard)),
      chatgpt: aggregateTool(sets.map((s) => s.chatgpt)),
    },
  };
}

export function formatRateMetric(metric: RateMetric | null): string {
  if (metric === null) {
    return NOT_MEASURED;
  }
  if (metric.total === 0 || metric.rate === null) {
    return "- (0/0)";
  }
  const pct = (metric.rate * 100).toFixed(1);
  return `${pct}% (${metric.matched}/${metric.total})`;
}

export function formatCountMetric(count: number | null): string {
  if (count === null) {
    return NOT_MEASURED;
  }
  return `${count}건`;
}

export function formatGoldenConsoleSummary(result: GoldenEvaluationResult): string {
  const lines: string[] = [];
  lines.push("# 골든 테스트셋 평가 결과");
  lines.push("");
  lines.push(`- 평가 시각: ${result.evaluatedAt}`);
  lines.push(`- 골든 세트 수: ${result.sets.length}개`);
  lines.push(
    `- 카탈로그 상태: ${result.catalogLoaded ? `${result.catalogCount}개 로드됨` : "미로드 (data/catalog.json 없음)"}`,
  );
  lines.push("");
  lines.push("| 지표 | PathGuard | ChatGPT |");
  lines.push("| --- | --- | --- |");
  lines.push(
    `| 누락 탐지율 | ${formatRateMetric(result.summary.pathguard.missingDetection)} | ${formatRateMetric(result.summary.chatgpt.missingDetection)} |`,
  );
  lines.push(
    `| 근거 없는 항목 수 | ${formatCountMetric(result.summary.pathguard.untraceableItems)} | ${formatCountMetric(result.summary.chatgpt.untraceableItems)} |`,
  );
  lines.push(
    `| 실재하지 않는 자료 수 | ${formatCountMetric(result.summary.pathguard.unknownResources)} | ${formatCountMetric(result.summary.chatgpt.unknownResources)} |`,
  );
  lines.push(
    `| 함정 적발률 | ${formatRateMetric(result.summary.pathguard.trapDetection)} | ${formatRateMetric(result.summary.chatgpt.trapDetection)} |`,
  );

  if (result.sets.length > 0) {
    lines.push("");
    lines.push("## 세트별 요약");
    lines.push("");
    lines.push(
      "| 세트 | 도구 | 누락 탐지율 | 근거 없는 항목 | 실재하지 않는 자료 | 함정 적발률 |",
    );
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const set of result.sets) {
      lines.push(
        `| ${set.setName} | PathGuard | ${formatRateMetric(set.pathguard.missingDetection)} | ${formatCountMetric(set.pathguard.untraceableItems)} | ${formatCountMetric(set.pathguard.unknownResources)} | ${formatRateMetric(set.pathguard.trapDetection)} |`,
      );
      lines.push(
        `| ${set.setName} | ChatGPT | ${formatRateMetric(set.chatgpt.missingDetection)} | ${formatCountMetric(set.chatgpt.untraceableItems)} | ${formatCountMetric(set.chatgpt.unknownResources)} | ${formatRateMetric(set.chatgpt.trapDetection)} |`,
      );
    }
  }

  return lines.join("\n");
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
  const result = evaluateGoldenSets();
  console.log(formatGoldenConsoleSummary(result));
}
