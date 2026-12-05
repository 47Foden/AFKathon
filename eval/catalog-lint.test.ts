import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { CatalogItem } from "../schema/types";
import {
  formatCatalogLintReport,
  lintCatalog,
  lintCatalogFile,
} from "./catalog-lint";

const VALID_CATALOG: CatalogItem[] = [
  {
    resource_id: "C01",
    title: "Spring Boot 공식 가이드",
    type: "공식 문서",
    url: "https://spring.io/guides",
    tags: ["Spring", "Java"],
    est_hours: 6,
    checked_at: "2026-04-01",
  },
  {
    resource_id: "C02",
    title: "Docker 공식 입문 실습",
    type: "실습",
    url: "https://docs.docker.com/get-started/",
    tags: ["Docker", "클라우드 배포"],
    est_hours: 4,
    checked_at: "2026-04-02",
  },
  {
    resource_id: "C03",
    title: "Spring Security 아키텍처",
    type: "공식 문서",
    url: "https://docs.spring.io/spring-security/reference/",
    tags: ["Spring", "인증/인가"],
    est_hours: 5,
    checked_at: "2026-04-03",
  },
];

describe("lintCatalog", () => {
  it("유효한 카탈로그 픽스처를 통과시키고 태그별 자료 수를 집계한다", () => {
    const result = lintCatalog(VALID_CATALOG, { today: "2026-04-10" });

    expect(result.ok).toBe(true);
    expect(result.totalItems).toBe(3);
    expect(result.issues).toHaveLength(0);
    expect(result.tagCounts).toEqual([
      { tag: "Spring", count: 2 },
      { tag: "인증/인가", count: 1 },
      { tag: "클라우드 배포", count: 1 },
      { tag: "Docker", count: 1 },
      { tag: "Java", count: 1 },
    ]);

    const report = formatCatalogLintReport(result);
    expect(report).toContain("| 상태 | PASS |");
    expect(report).toContain("| Spring | 2 |");
  });

  it("resource_id 중복을 검출한다", () => {
    const duplicated = [
      VALID_CATALOG[0],
      { ...VALID_CATALOG[1], resource_id: "C01" },
    ];
    const result = lintCatalog(duplicated, { today: "2026-04-10" });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.rule === "DUPLICATE_ID" && i.resourceId === "C01")).toBe(
      true,
    );
  });

  it("http:// 등 https://로 시작하지 않는 URL을 검출한다", () => {
    const insecure = [
      { ...VALID_CATALOG[0], url: "http://example.com/guide" },
    ];
    const result = lintCatalog(insecure, { today: "2026-04-10" });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.rule === "HTTPS_URL")).toBe(true);
  });

  it("checked_at이 미래 날짜인 항목을 검출한다", () => {
    const future = [
      { ...VALID_CATALOG[0], checked_at: "2026-04-11" },
    ];
    const result = lintCatalog(future, { today: "2026-04-10" });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.rule === "FUTURE_DATE")).toBe(true);
  });

  it("존재하지 않는 달력 날짜(예: 2026-02-30)를 검출한다", () => {
    const invalidDate = [
      { ...VALID_CATALOG[0], checked_at: "2026-02-30" },
    ];
    const result = lintCatalog(invalidDate, { today: "2026-04-10" });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.rule === "INVALID_DATE")).toBe(true);
  });

  it("CatalogSchema 위반(필수 필드 누락, 잘못된 type, 음수 est_hours 등)을 검출한다", () => {
    const invalidSchema = [
      {
        resource_id: "C99",
        title: "",
        type: "유튜브",
        url: "not-a-url",
        tags: [],
        est_hours: -2,
        checked_at: "2026/04/01",
      },
    ];
    const result = lintCatalog(invalidSchema, { today: "2026-04-10" });

    expect(result.ok).toBe(false);
    expect(result.issues.filter((i) => i.rule === "SCHEMA").length).toBeGreaterThanOrEqual(5);

    const report = formatCatalogLintReport(result);
    expect(report).toContain("| 상태 | FAIL |");
    expect(report).toContain("## 발견된 문제");
  });

  it("파일이 없거나 JSON이 깨진 경우 FILE_ERROR를 반환한다", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "catalog-lint-"));
    try {
      const missing = lintCatalogFile(path.join(tmpDir, "missing.json"), {
        today: "2026-04-10",
      });
      expect(missing.ok).toBe(false);
      expect(missing.issues[0]?.rule).toBe("FILE_ERROR");

      const brokenPath = path.join(tmpDir, "broken.json");
      fs.writeFileSync(brokenPath, "{ invalid json", "utf-8");
      const broken = lintCatalogFile(brokenPath, { today: "2026-04-10" });
      expect(broken.ok).toBe(false);
      expect(broken.issues[0]?.rule).toBe("FILE_ERROR");

      const validPath = path.join(tmpDir, "valid.json");
      fs.writeFileSync(validPath, JSON.stringify(VALID_CATALOG), "utf-8");
      const valid = lintCatalogFile(validPath, { today: "2026-04-10" });
      expect(valid.ok).toBe(true);
      expect(valid.totalItems).toBe(3);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
