import { describe, expect, it } from "vitest";
import { TEST_CATALOG, TEST_REQUIREMENTS } from "../test-helpers";
import { buildPlanPrompt, toPromptCatalogLine } from "./plan";

const missingReq = TEST_REQUIREMENTS[1]; // R2, 누락
const partialReq = TEST_REQUIREMENTS[2]; // R3, 부분충족

describe("buildPlanPrompt", () => {
  it("includes the target requirement and fixed grounding rules", () => {
    const prompt = buildPlanPrompt({ requirement: missingReq, catalog: TEST_CATALOG });

    expect(prompt).toContain("requirement_id: R2");
    expect(prompt).toContain(missingReq.text);
    expect(prompt).toContain("현재 판정: 누락");
    expect(prompt).toContain('"requirement_id": "R2"');
    expect(prompt).toContain('"R2-1"');

    expect(prompt).toContain("1~3개");
    expect(prompt).toContain("resource_id 중에서만");
    expect(prompt).toContain("제목·URL");
    expect(prompt).toContain("proof_of_skill");
    expect(prompt).toContain("지원서");
    expect(prompt).toContain("JD 밖의 회사 정보");
    expect(prompt).toContain("JSON만 출력");
  });

  it("lists every catalog item with only resource_id, title, tags, est_hours", () => {
    const prompt = buildPlanPrompt({ requirement: missingReq, catalog: TEST_CATALOG });

    for (const item of TEST_CATALOG) {
      expect(prompt).toContain(toPromptCatalogLine(item));
      expect(prompt).not.toContain(item.url);
      expect(prompt).not.toContain(item.checked_at);
    }
    expect(JSON.parse(toPromptCatalogLine(TEST_CATALOG[0]))).toEqual({
      resource_id: "C01",
      title: TEST_CATALOG[0].title,
      tags: TEST_CATALOG[0].tags,
      est_hours: TEST_CATALOG[0].est_hours,
    });
  });

  it("guides partial requirements to build on the existing evidence quote", () => {
    const prompt = buildPlanPrompt({ requirement: partialReq, catalog: TEST_CATALOG });

    expect(prompt).toContain("현재 판정: 부분충족");
    expect(prompt).toContain(`현재 근거(이력 인용): ${partialReq.evidence_quote}`);
    expect(prompt).toContain("깊이·규모·실무 맥락");
  });

  it("shows (없음) when there is no evidence quote", () => {
    const prompt = buildPlanPrompt({ requirement: missingReq, catalog: TEST_CATALOG });
    expect(prompt).toContain("현재 근거(이력 인용): (없음)");
  });

  it("adds the resume only when it is not blank", () => {
    const withResume = buildPlanPrompt({
      requirement: missingReq,
      catalog: TEST_CATALOG,
      resume: "  Java로 콘솔 프로그램을 만들었다.  ",
    });
    expect(withResume).toContain("## 지원자 이력");
    expect(withResume).toContain("Java로 콘솔 프로그램을 만들었다.");

    const blank = buildPlanPrompt({ requirement: missingReq, catalog: TEST_CATALOG, resume: "   " });
    expect(blank).not.toContain("## 지원자 이력");
  });

  it("tells the model to return an empty list instead of inventing resources", () => {
    const prompt = buildPlanPrompt({ requirement: missingReq, catalog: [] });
    expect(prompt).toContain("(자료 목록이 비어 있음)");
    expect(prompt).toContain("빈 배열");
  });

  it("is deterministic for the same input", () => {
    const a = buildPlanPrompt({ requirement: missingReq, catalog: TEST_CATALOG, resume: "이력" });
    const b = buildPlanPrompt({ requirement: missingReq, catalog: TEST_CATALOG, resume: "이력" });
    expect(a).toBe(b);
  });
});
