import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  analyze,
  plan,
  roadmap,
  setApiModeForTest,
  ApiClientError,
} from "./api";
import sampleInput from "../../data/sample/input.json";
import sampleAnalysis from "../../data/sample/analyze.json";
import samplePlans from "../../data/sample/plan.json";
import sampleRoadmap from "../../data/sample/roadmap.json";
import type { AnalyzeResponse, PlanResponse } from "../../schema/api";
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

    it("analyze returns sampleAnalysis", async () => {
      const req: AnalyzeRequest = sampleInput;
      const res = await analyze(req);
      expect(res).toEqual(sampleAnalysis);
      expect(res.source).toBe("cache");
    });

    it("plan returns samplePlans for requirement", async () => {
      const req: PlanRequest = {
        requirement_id: "R2",
        requirements: (sampleAnalysis as AnalyzeResponse).requirements,
        resume: "test",
      };
      const res = await plan(req);
      expect(res).toEqual(samplePlans.R2);
    });

    it("uses the sample roadmap for the complete sample selection", async () => {
      const { requirements } = await analyze(sampleInput);
      const plans = await Promise.all(Object.keys(samplePlans).map((requirement_id) =>
        plan({ requirement_id, requirements, resume: sampleInput.resume }),
      ));
      expect(await roadmap({
        requirements,
        items: plans.flatMap((result) => result.plan_items),
        weeks: sampleInput.weeks,
        hours_per_week: sampleInput.hours_per_week,
        removed_total: sampleRoadmap.removed_total,
      })).toEqual(sampleRoadmap);
    });

    it("schedules only the selected sample items and uses the session removal count", async () => {
      const { requirements } = await analyze(sampleInput);
      const [selected] = (samplePlans.R2 as PlanResponse).plan_items;
      const result = await roadmap({
        requirements, items: [selected], weeks: 24, hours_per_week: 10, removed_total: 1,
      });
      expect(result.scheduled.map((item) => item.item_id)).toEqual([selected.item_id]);
      expect(result.over_deadline).toEqual([]);
      expect(result.removed_total).toBe(1);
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
        ...sampleInput,
        sample: true,
      };

      const res = await analyze(req);
      expect(res).toEqual(sampleAnalysis);
    });
  });
});
