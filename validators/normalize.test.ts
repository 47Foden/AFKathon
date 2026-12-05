import { describe, expect, it } from "vitest";
import { normalizeText } from "./normalize";

describe("normalizeText", () => {
  it("전각 영문·숫자·기호·공백을 반각 기준으로 통일한다 (NFKC)", () => {
    expect(normalizeText("Ｓｐｒｉｎｇ　Ｂｏｏｔ　３．２")).toBe("springboot32");
    expect(normalizeText("（주）패스가드")).toBe("주패스가드");
  });

  it("연속 공백과 줄바꿈을 모두 제거한다", () => {
    expect(normalizeText("Spring   Boot\n\t기반   API\r\n개발")).toBe("springboot기반api개발");
  });

  it("다양한 따옴표 종류를 모두 제거한다", () => {
    expect(normalizeText(`"Spring" 'Boot' “API” ‘개발’ ` + "`JWT`" + ` 「경험」 『운영』`)).toBe(
      "springbootapi개발jwt경험운영",
    );
  });

  it("마침표·쉼표·괄호 등 문장부호를 제거한다", () => {
    expect(normalizeText("API(REST), 서버 개발. [팀 프로젝트] {백엔드}; 경험!")).toBe(
      "apirest서버개발팀프로젝트백엔드경험",
    );
  });

  it("영문 대소문자를 소문자로 통일한다", () => {
    expect(normalizeText("Java, Spring Boot, MySQL, AWS EC2")).toBe("javaspringbootmysqlawsec2");
  });

  it("문장부호·공백만 있는 입력은 빈 문자열이 된다", () => {
    expect(normalizeText("  ... ,, () \"\" \n\t ")).toBe("");
  });
});
