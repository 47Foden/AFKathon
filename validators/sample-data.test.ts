// data/ 의 실제 파일로 V1~V3를 다시 돌려 보는 테스트. data/ 는 읽기만 한다.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { AnalyzeResponse, PlanResponse, SampleInput } from "../schema/api";
import type { AnalysisOutput, CatalogItem, PlanItem } from "../schema/types";
import { CatalogSchema } from "../schema/zod";
import { validateAnalysis, validatePlan } from "./index";

function readData<T>(file: string): T {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data", file), "utf8")) as T;
}

const catalog = readData<CatalogItem[]>("catalog.json");
const input = readData<SampleInput>("sample/input.json");
const analyze = readData<AnalyzeResponse>("sample/analyze.json");
const plan = readData<Record<string, PlanResponse>>("sample/plan.json");
const requirementIds = analyze.requirements.map((r) => r.requirement_id);

function itemFor(resourceId: string, requirementId = requirementIds[0]!): PlanItem {
  return {
    item_id: `${requirementId}-${resourceId}`,
    requirement_id: requirementId,
    resource_id: resourceId,
    proof_of_skill: "결과물",
    est_hours: 1,
    why: "이유",
  };
}

describe("data/catalog.json × validatePlan", () => {
  it("스키마를 통과하고, 30개 이상이며, resource_id 가 겹치지 않는다", () => {
    expect(() => CatalogSchema.parse(catalog)).not.toThrow();
    expect(catalog.length).toBeGreaterThanOrEqual(30);
    expect(new Set(catalog.map((c) => c.resource_id)).size).toBe(catalog.length);
  });

  it("카탈로그의 모든 자료는 통과하고 해당 항목이 resource 로 붙는다", () => {
    const result = validatePlan(
      catalog.map((c) => itemFor(c.resource_id)),
      requirementIds,
      catalog,
    );

    expect(result.removed).toEqual({ untraceable: 0, unknown_resource: 0 });
    expect(result.plan_items.map((i) => i.resource)).toEqual(catalog);
  });

  it("sample/README.md 의 함정(C99, R12)은 제거하고 건수를 센다", () => {
    const result = validatePlan(
      [itemFor("C99", "R4"), itemFor(catalog[0]!.resource_id, "R12")],
      requirementIds,
      catalog,
    );

    expect(result.plan_items).toEqual([]);
    expect(result.removed).toEqual({ untraceable: 1, unknown_resource: 1 });
  });

  it("sample/plan.json 의 항목은 다시 검증해도 모두 통과하고 resource 가 같다", () => {
    const stored = Object.values(plan).flatMap((p) => p.plan_items);
    expect(stored.length).toBeGreaterThan(0);

    const result = validatePlan(stored, requirementIds, catalog);

    expect(result.removed).toEqual({ untraceable: 0, unknown_resource: 0 });
    expect(result.plan_items).toEqual(stored);
  });
});

describe("data/sample × validateAnalysis", () => {
  // analyze.json 은 검증 후 결과이므로, 검증 전 판정(original_verdict)으로 되돌려 입력한다.
  const raw: AnalysisOutput = {
    requirements: analyze.requirements.map((r) => ({
      requirement_id: r.requirement_id,
      text: r.text,
      type: r.type,
      verdict: r.original_verdict,
      evidence_quote: r.evidence_quote,
    })),
  };

  it("analyze.json 의 판정·배지·강등 기록과 같은 결과를 낸다", () => {
    expect(raw.requirements.length).toBeGreaterThan(0);
    expect(validateAnalysis(raw, input.resume).requirements).toEqual(analyze.requirements);
  });

  it("이력에 없는 R7 인용만 강등한다", () => {
    const downgraded = validateAnalysis(raw, input.resume).requirements.filter((r) => r.downgraded);

    expect(downgraded.map((r) => r.requirement_id)).toEqual(["R7"]);
    expect(downgraded[0]).toMatchObject({
      original_verdict: "충족",
      verdict: "부분충족",
      badge: "보완 필요",
    });
  });
});
