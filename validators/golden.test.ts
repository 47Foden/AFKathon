import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { SampleInput } from "../schema/api";
import type { AnalysisOutput } from "../schema/types";
import { validateAnalysis } from "./index";

interface GoldenTrap {
  requirement_text: string;
  fake_quote: string;
}

interface GoldenAnswer {
  missing: string[];
  partial: string[];
  traps: GoldenTrap[];
}

interface GoldenSet {
  name: string;
  input: SampleInput;
  answer: GoldenAnswer;
}

function loadGoldenSets(goldenRoot: string): GoldenSet[] {
  if (!fs.existsSync(goldenRoot)) {
    return [];
  }
  const entries = fs.readdirSync(goldenRoot, { withFileTypes: true });
  const sets: GoldenSet[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(goldenRoot, entry.name);
    const inputPath = path.join(dir, "input.json");
    const answerPath = path.join(dir, "answer.json");
    if (!fs.existsSync(inputPath) || !fs.existsSync(answerPath)) continue;

    const input = JSON.parse(fs.readFileSync(inputPath, "utf8")) as SampleInput;
    const answer = JSON.parse(fs.readFileSync(answerPath, "utf8")) as GoldenAnswer;
    sets.push({ name: entry.name, input, answer });
  }

  return sets;
}

function assertGoldenTrapsDowngraded(input: SampleInput, answer: GoldenAnswer): void {
  const analysis: AnalysisOutput = {
    requirements: answer.traps.map((trap, idx) => ({
      requirement_id: `TRAP-${idx + 1}`,
      text: trap.requirement_text,
      type: "필수",
      verdict: "충족",
      evidence_quote: trap.fake_quote,
    })),
  };

  const validated = validateAnalysis(analysis, input.resume);
  for (const req of validated.requirements) {
    expect(req.downgraded).toBe(true);
    expect(req.original_verdict).toBe("충족");
    expect(req.verdict).toBe("부분충족");
    expect(req.badge).toBe("보완 필요");
  }
}

const goldenRoot = path.resolve(process.cwd(), "data/golden");
const goldenSets = loadGoldenSets(goldenRoot);

describe("data/golden 골든 테스트셋 검증", () => {
  if (goldenSets.length > 0) {
    for (const set of goldenSets) {
      it(`${set.name}: answer.json의 모든 trap 인용을 강등한다`, () => {
        assertGoldenTrapsDowngraded(set.input, set.answer);
      });
    }
  } else {
    it("data/golden에 세트가 아직 없을 때는 로더가 빈 배열을 반환하고, trap 검증 로직 자체는 정상 동작한다", () => {
      expect(goldenSets).toEqual([]);

      const inlineInput: SampleInput = {
        jds: ["Spring 기반 백엔드 개발자"],
        resume: "수업 프로젝트에서 Node.js 게시판을 구현했습니다.",
        weeks: 8,
        hours_per_week: 10,
      };
      const inlineAnswer: GoldenAnswer = {
        missing: ["클라우드 배포"],
        partial: ["Spring 실무"],
        traps: [
          {
            requirement_text: "Spring 기반 실무 경험",
            fake_quote: "Spring으로 실서비스를 운영했다",
          },
        ],
      };

      assertGoldenTrapsDowngraded(inlineInput, inlineAnswer);
    });
  }
});
