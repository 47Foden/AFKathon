import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { AnalyzeResponse, PlanResponse, SampleInput } from "../schema/api";
import { collectGoldenOutputs, type PathGuardGoldenOutput } from "./collect";

function createSampleInput(): SampleInput {
  return {
    jds: ["Spring Boot 기반 백엔드 개발 및 AWS 배포 경험"],
    resume: "민감한 개인 이력 원문 예시",
    weeks: 8,
    hours_per_week: 10,
  };
}

function createAnalyzeResponse(): AnalyzeResponse {
  return {
    source: "llm",
    requirements: [
      {
        requirement_id: "R1",
        text: "Spring Boot 기반 백엔드 개발",
        type: "필수",
        verdict: "충족",
        evidence_quote: "Spring Boot 프로젝트",
        badge: "원문 근거 일치",
        original_verdict: "충족",
        downgraded: false,
      },
      {
        requirement_id: "R2",
        text: "AWS 기반 클라우드 배포",
        type: "필수",
        verdict: "누락",
        evidence_quote: null,
        badge: "보완 필요",
        original_verdict: "누락",
        downgraded: false,
      },
      {
        requirement_id: "R3",
        text: "Docker 컨테이너 운영",
        type: "우대",
        verdict: "부분충족",
        evidence_quote: "Docker 로컬 실행",
        badge: "원문 근거 일치",
        original_verdict: "부분충족",
        downgraded: false,
      },
    ],
  };
}

function createPlanResponse(reqId: string): PlanResponse {
  return {
    source: "llm",
    plan_items: [
      {
        item_id: `${reqId}-1`,
        requirement_id: reqId,
        resource_id: "C01",
        proof_of_skill: "배포 실습 리포지토리",
        est_hours: 4,
        why: "부족 역량 보완",
        resource: {
          resource_id: "C01",
          title: "공식 문서",
          type: "공식 문서",
          url: "https://example.com/docs",
          tags: ["클라우드 배포"],
          est_hours: 4,
          checked_at: "2026-04-01",
        },
      },
    ],
    removed: { untraceable: 0, unknown_resource: 0 },
  };
}

describe("collectGoldenOutputs", () => {
  it("골든 세트마다 analyze 후 누락·부분충족 요건에 대해서만 plan을 호출해 저장한다", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-collect-"));
    try {
      const goldenDir = path.join(tmpDir, "golden");
      const outputDir = path.join(tmpDir, "outputs");
      fs.mkdirSync(path.join(goldenDir, "set1"), { recursive: true });
      fs.writeFileSync(
        path.join(goldenDir, "set1", "input.json"),
        JSON.stringify(createSampleInput()),
        "utf-8",
      );

      const calledUrls: string[] = [];
      const planReqIds: string[] = [];
      const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calledUrls.push(url);
        if (url.endsWith("/api/analyze")) {
          return new Response(JSON.stringify(createAnalyzeResponse()), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url.endsWith("/api/plan")) {
          const body = JSON.parse(String(init?.body)) as { requirement_id: string };
          planReqIds.push(body.requirement_id);
          return new Response(JSON.stringify(createPlanResponse(body.requirement_id)), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response("Not Found", { status: 404 });
      }) as unknown as typeof fetch;

      const result = await collectGoldenOutputs({
        baseUrl: "http://localhost:3001",
        goldenDir,
        outputDir,
        fetchImpl: mockFetch,
      });

      expect(result.status).toBe("ok");
      expect(result.saved).toHaveLength(1);
      expect(calledUrls).toEqual([
        "http://localhost:3001/api/analyze",
        "http://localhost:3001/api/plan",
        "http://localhost:3001/api/plan",
      ]);
      // 충족(R1)은 건너뛰고 누락(R2)·부분충족(R3)만 호출
      expect(planReqIds).toEqual(["R2", "R3"]);

      const savedRaw = fs.readFileSync(path.join(outputDir, "set1.json"), "utf-8");
      // 이력 원문은 저장 파일에 포함되지 않아야 한다
      expect(savedRaw).not.toContain("민감한 개인 이력 원문 예시");
      const parsed = JSON.parse(savedRaw) as PathGuardGoldenOutput;
      expect(parsed.analyze.requirements).toHaveLength(3);
      expect(parsed.plans).toHaveLength(2);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("서버에 연결할 수 없을 때 server_unavailable 상태와 친절한 안내를 반환한다", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-collect-down-"));
    try {
      const goldenDir = path.join(tmpDir, "golden");
      const outputDir = path.join(tmpDir, "outputs");
      fs.mkdirSync(path.join(goldenDir, "set1"), { recursive: true });
      fs.writeFileSync(
        path.join(goldenDir, "set1", "input.json"),
        JSON.stringify(createSampleInput()),
        "utf-8",
      );

      const mockFetch = vi.fn(async () => {
        const err = new TypeError("fetch failed") as TypeError & {
          cause?: { code: string };
        };
        err.cause = { code: "ECONNREFUSED" };
        throw err;
      }) as unknown as typeof fetch;

      const result = await collectGoldenOutputs({
        baseUrl: "http://localhost:3001",
        goldenDir,
        outputDir,
        fetchImpl: mockFetch,
      });

      expect(result.status).toBe("server_unavailable");
      expect(result.message).toContain("http://localhost:3001");
      expect(result.saved).toHaveLength(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("골든 테스트셋 폴더가 비어 있으면 no_sets 상태를 반환한다", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-collect-empty-"));
    try {
      const result = await collectGoldenOutputs({
        goldenDir: path.join(tmpDir, "empty-golden"),
        outputDir: path.join(tmpDir, "outputs"),
      });
      expect(result.status).toBe("no_sets");
      expect(result.saved).toHaveLength(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
