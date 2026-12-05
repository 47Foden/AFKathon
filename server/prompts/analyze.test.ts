import { describe, expect, it } from "vitest";
import { buildAnalyzePrompt } from "./analyze";

describe("buildAnalyzePrompt", () => {
  it("includes all JDs, resume, and mandatory grounding constraints", () => {
    const prompt = buildAnalyzePrompt(
      ["자격요건: Java/Spring 실무 경험\n우대사항: Docker 사용 경험", "필수: SQL 활용 능력"],
      "컴퓨터공학과 졸업. 수업에서 Spring으로 게시판을 구현했다.",
    );

    expect(prompt).toContain("[채용공고 1]");
    expect(prompt).toContain("[채용공고 2]");
    expect(prompt).toContain("Java/Spring 실무 경험");
    expect(prompt).toContain("SQL 활용 능력");
    expect(prompt).toContain("수업에서 Spring으로 게시판을 구현했다.");

    expect(prompt).toContain('"필수"');
    expect(prompt).toContain('"우대"');
    expect(prompt).toContain('"충족"');
    expect(prompt).toContain('"부분충족"');
    expect(prompt).toContain('"누락"');
    expect(prompt).toContain("그대로 복사");
    expect(prompt).toContain("null");
    expect(prompt).toContain("JD 밖의 회사 정보");
    expect(prompt).toContain("JSON만 출력");
  });
});
