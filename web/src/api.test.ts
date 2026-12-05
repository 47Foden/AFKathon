import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  analyze,
  plan,
  roadmap,
  setApiModeForTest,
  ApiClientError,
} from "./api";
import { mockAnalyze, mockPlans, mockRoadmap } from "./mocks/mockData";
import type { AnalyzeRequest, PlanRequest, RoadmapRequest } from "../../schema/api";

describe("api client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setApiModeForTest(null);
  });

  describe("mock mode", () => {
    beforeEach(() => {
      setApiModeForTest("mock");
    });

    it("analyze returns mockAnalyze", async () => {
      const req: AnalyzeRequest = {
        jds: ["test"],
        resume: "test",
        weeks: 10,
        hours_per_week: 5,
      };
      const res = await analyze(req);
      expect(res).toEqual(mockAnalyze);
      expect(res.source).toBe("cache");
    });

    it("plan returns mockPlans for requirement", async () => {
      const req: PlanRequest = {
        requirement_id: "R1",
        requirements: mockAnalyze.requirements,
        resume: "test",
      };
      const res = await plan(req);
      expect(res).toEqual(mockPlans["R1"]);
    });

    it("roadmap returns mockRoadmap", async () => {
      const req: RoadmapRequest = {
        requirements: mockAnalyze.requirements,
        items: [],
        weeks: 10,
        hours_per_week: 5,
        removed_total: 0,
      };
      const res = await roadmap(req);
      expect(res).toEqual(mockRoadmap);
    });
  });

  describe("real mode", () => {
    beforeEach(() => {
      setApiModeForTest("real");
    });

    it("fetches /api/analyze successfully", async () => {
      const fakeResponse = { requirements: [], source: "llm" };
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => fakeResponse,
      } as Response);

      const req: AnalyzeRequest = {
        jds: ["jd"],
        resume: "resume",
        weeks: 12,
        hours_per_week: 10,
      };

      const res = await analyze(req);
      expect(res).toEqual(fakeResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/analyze",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
        })
      );
    });

    it("handles ApiError response from server", async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({
          error: {
            code: "BAD_REQUEST",
            message: "JD 입력이 비어 있습니다.",
          },
        }),
      } as Response);

      const req: AnalyzeRequest = {
        jds: [],
        resume: "",
        weeks: 0,
        hours_per_week: 0,
      };

      await expect(analyze(req)).rejects.toThrow(ApiClientError);
      try {
        await analyze(req);
      } catch (err: any) {
        expect(err.code).toBe("BAD_REQUEST");
        expect(err.message).toBe("JD 입력이 비어 있습니다.");
      }
    });

    it("aborts when request times out", async () => {
      // Mock fetch to simulate AbortError when signal aborted
      global.fetch = vi.fn().mockImplementation((_url, options) => {
        return new Promise((_, reject) => {
          const signal: AbortSignal = options?.signal;
          if (signal) {
            signal.addEventListener("abort", () => {
              const err = new Error("The operation was aborted");
              err.name = "AbortError";
              reject(err);
            });
          }
        });
      });

      const req: AnalyzeRequest = {
        jds: ["jd"],
        resume: "resume",
        weeks: 12,
        hours_per_week: 10,
      };

      vi.useFakeTimers();
      const promise = analyze(req);
      vi.advanceTimersByTime(16000);
      vi.useRealTimers();

      await expect(promise).rejects.toThrow(ApiClientError);
      try {
        vi.useFakeTimers();
        const p2 = analyze(req);
        vi.advanceTimersByTime(16000);
        vi.useRealTimers();
        await p2;
      } catch (err: any) {
        expect(err.code).toBe("LLM_TIMEOUT");
      }
    });

    it("falls back to cache when sample: true even on error", async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error("Network failed"));

      const req: AnalyzeRequest = {
        jds: ["sample jd"],
        resume: "sample resume",
        weeks: 12,
        hours_per_week: 10,
        sample: true,
      };

      const res = await analyze(req);
      expect(res).toEqual(mockAnalyze);
    });
  });
});
