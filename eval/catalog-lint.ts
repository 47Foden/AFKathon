import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CatalogSchema } from "../schema/zod";

export type CatalogIssueRule =
  | "SCHEMA"
  | "DUPLICATE_ID"
  | "HTTPS_URL"
  | "FUTURE_DATE"
  | "INVALID_DATE"
  | "FILE_ERROR";

export interface CatalogLintIssue {
  index: number | null;
  resourceId: string | null;
  rule: CatalogIssueRule;
  message: string;
}

export interface TagCount {
  tag: string;
  count: number;
}

export interface CatalogLintResult {
  ok: boolean;
  totalItems: number;
  issues: CatalogLintIssue[];
  tagCounts: TagCount[];
  checkedDate: string;
}

export function getTodayDateString(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [yStr, mStr, dStr] = dateStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function lintCatalog(
  raw: unknown,
  options?: { today?: string },
): CatalogLintResult {
  const today = options?.today ?? getTodayDateString();
  const issues: CatalogLintIssue[] = [];
  const tagMap = new Map<string, number>();

  const parsed = CatalogSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const firstPath = issue.path[0];
      const index = typeof firstPath === "number" ? firstPath : null;
      let resourceId: string | null = null;
      if (index !== null && Array.isArray(raw)) {
        const entry = raw[index];
        if (entry && typeof entry === "object" && "resource_id" in entry) {
          const rid = (entry as Record<string, unknown>).resource_id;
          if (typeof rid === "string" && rid.length > 0) {
            resourceId = rid;
          }
        }
      }
      const fieldPath = issue.path.length > 0 ? issue.path.join(".") : "(root)";
      issues.push({
        index,
        resourceId,
        rule: "SCHEMA",
        message: `${fieldPath}: ${issue.message}`,
      });
    }
  }

  if (!Array.isArray(raw)) {
    return {
      ok: false,
      totalItems: 0,
      issues,
      tagCounts: [],
      checkedDate: today,
    };
  }

  const seenIds = new Map<string, number>();

  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") {
      return;
    }
    const item = entry as Record<string, unknown>;
    const resourceId =
      typeof item.resource_id === "string" && item.resource_id.length > 0
        ? item.resource_id
        : null;

    if (resourceId !== null) {
      const firstIndex = seenIds.get(resourceId);
      if (firstIndex !== undefined) {
        issues.push({
          index,
          resourceId,
          rule: "DUPLICATE_ID",
          message: `resource_id '${resourceId}' 중복 (최초 위치: #${firstIndex})`,
        });
      } else {
        seenIds.set(resourceId, index);
      }
    }

    if (typeof item.url === "string" && !item.url.startsWith("https://")) {
      issues.push({
        index,
        resourceId,
        rule: "HTTPS_URL",
        message: `URL은 https://로 시작해야 합니다: ${item.url}`,
      });
    }

    if (typeof item.checked_at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.checked_at)) {
      if (!isValidCalendarDate(item.checked_at)) {
        issues.push({
          index,
          resourceId,
          rule: "INVALID_DATE",
          message: `유효하지 않은 날짜입니다: ${item.checked_at}`,
        });
      } else if (item.checked_at > today) {
        issues.push({
          index,
          resourceId,
          rule: "FUTURE_DATE",
          message: `checked_at(${item.checked_at})이 미래 날짜입니다 (기준일: ${today})`,
        });
      }
    }

    if (Array.isArray(item.tags)) {
      for (const tag of item.tags) {
        if (typeof tag === "string" && tag.trim().length > 0) {
          const normalized = tag.trim();
          tagMap.set(normalized, (tagMap.get(normalized) ?? 0) + 1);
        }
      }
    }
  });

  const tagCounts: TagCount[] = Array.from(tagMap.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "ko"));

  return {
    ok: issues.length === 0,
    totalItems: raw.length,
    issues,
    tagCounts,
    checkedDate: today,
  };
}

export function lintCatalogFile(
  filePath: string,
  options?: { today?: string },
): CatalogLintResult {
  const today = options?.today ?? getTodayDateString();
  if (!fs.existsSync(filePath)) {
    return {
      ok: false,
      totalItems: 0,
      issues: [
        {
          index: null,
          resourceId: null,
          rule: "FILE_ERROR",
          message: `카탈로그 파일을 찾을 수 없습니다: ${filePath}`,
        },
      ],
      tagCounts: [],
      checkedDate: today,
    };
  }

  let parsedJson: unknown;
  try {
    const content = fs.readFileSync(filePath, "utf-8");
    parsedJson = JSON.parse(content);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      totalItems: 0,
      issues: [
        {
          index: null,
          resourceId: null,
          rule: "FILE_ERROR",
          message: `JSON 파싱 오류: ${message}`,
        },
      ],
      tagCounts: [],
      checkedDate: today,
    };
  }

  return lintCatalog(parsedJson, { today });
}

export function formatCatalogLintReport(result: CatalogLintResult): string {
  const lines: string[] = [];
  lines.push("# Catalog Lint 결과");
  lines.push("");
  lines.push("| 항목 | 값 |");
  lines.push("| --- | --- |");
  lines.push(`| 상태 | ${result.ok ? "PASS" : "FAIL"} |`);
  lines.push(`| 총 자료 수 | ${result.totalItems} |`);
  lines.push(`| 오류 수 | ${result.issues.length} |`);
  lines.push(`| 기준일 | ${result.checkedDate} |`);
  lines.push("");

  lines.push("## 태그별 자료 수");
  lines.push("");
  if (result.tagCounts.length === 0) {
    lines.push("(태그 없음)");
  } else {
    lines.push("| 태그 | 자료 수 |");
    lines.push("| --- | ---: |");
    for (const { tag, count } of result.tagCounts) {
      lines.push(`| ${tag} | ${count} |`);
    }
  }

  if (result.issues.length > 0) {
    lines.push("");
    lines.push("## 발견된 문제");
    lines.push("");
    lines.push("| 위치 | resource_id | 규칙 | 설명 |");
    lines.push("| --- | --- | --- | --- |");
    for (const issue of result.issues) {
      const pos = issue.index === null ? "-" : `#${issue.index}`;
      const rid = issue.resourceId ?? "-";
      lines.push(`| ${pos} | ${rid} | ${issue.rule} | ${issue.message} |`);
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
  const targetPath = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.resolve(process.cwd(), "data", "catalog.json");
  const result = lintCatalogFile(targetPath);
  console.log(formatCatalogLintReport(result));
  if (!result.ok) {
    process.exitCode = 1;
  }
}
