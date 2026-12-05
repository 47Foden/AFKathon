import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../app";
import {
  createFakeBuildRoadmap,
  createFakeLlm,
  makePlanItem,
  makeSampleData,
  TEST_CATALOG,
  TEST_REQUIREMENTS,
  TEST_ROADMAP_RESPONSE,
} from "../test-helpers";

const items = [
  makePlanItem({ item_id: "R2-1", requirement_id: "R2", resource: TEST_CATALOG[1] }),
  makePlanItem({ item_id: "R3-1", requirement_id: "R3", resource: TEST_CATALOG[2], est_hours: 12 }),
];

const validBody = {
  requirements: TEST_REQUIREMENTS,
  items,
  weeks: 24,
  hours_per_week: 10,
  removed_total: 2,
};

function makeApp() {
  const buildRoadmap = createFakeBuildRoadmap();
  const llm = createFakeLlm([]);
  const app = createApp({
    llm,
    roadmap: { buildRoadmap },
    catalog: TEST_CATALOG,
    sample: makeSampleData(),
  });
  return { app, buildRoadmap, llm };
}

describe("POST /api/roadmap", () => {
  it("passes the input to buildRoadmap and returns its result without calling the LLM", async () => {
    const { app, buildRoadmap, llm } = makeApp();

    const res = await request(app).post("/api/roadmap").send(validBody);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      weeks: 24,
      hours_per_week: 10,
      scheduled: [],
      over_deadline: [],
      checklist: [],
      removed_total: 2,
    });
    expect(buildRoadmap).toHaveBeenCalledTimes(1);
    expect(buildRoadmap.mock.calls[0][0]).toEqual(validBody);
    expect(llm.generateJson).not.toHaveBeenCalled();
  });

  it("accepts a plain function as the roadmap dependency", async () => {
    const buildRoadmap = createFakeBuildRoadmap();
    const app = createApp({ roadmap: buildRoadmap, catalog: TEST_CATALOG });

    const res = await request(app).post("/api/roadmap").send(validBody);

    expect(res.status).toBe(200);
    expect(buildRoadmap).toHaveBeenCalledTimes(1);
  });

  it("replaces client-sent resource data with the catalog entry", async () => {
    const { app, buildRoadmap } = makeApp();
    const forged = {
      ...items[0],
      resource: { ...TEST_CATALOG[1], title: "가짜 제목", url: "https://forged.example.com" },
    };

    const res = await request(app)
      .post("/api/roadmap")
      .send({ ...validBody, items: [forged] });

    expect(res.status).toBe(200);
    const passed = buildRoadmap.mock.calls[0][0];
    expect(passed.items[0].resource).toEqual(TEST_CATALOG[1]);
  });

  it("fills resource from the catalog when the client omits it", async () => {
    const { app, buildRoadmap } = makeApp();
    const { resource: _omit, ...withoutResource } = items[1];

    const res = await request(app)
      .post("/api/roadmap")
      .send({ ...validBody, items: [withoutResource] });

    expect(res.status).toBe(200);
    expect(buildRoadmap.mock.calls[0][0].items[0].resource).toEqual(TEST_CATALOG[2]);
  });

  it("drops duplicated item_id, keeping the first occurrence", async () => {
    const { app, buildRoadmap } = makeApp();

    const res = await request(app)
      .post("/api/roadmap")
      .send({ ...validBody, items: [items[0], { ...items[0], est_hours: 99 }, items[1]] });

    expect(res.status).toBe(200);
    const passed = buildRoadmap.mock.calls[0][0];
    expect(passed.items.map((i: { item_id: string }) => i.item_id)).toEqual(["R2-1", "R3-1"]);
    expect(passed.items[0].est_hours).toBe(6);
  });

  it("defaults removed_total to 0 and allows an empty item list", async () => {
    const { app, buildRoadmap } = makeApp();

    const res = await request(app)
      .post("/api/roadmap")
      .send({ requirements: TEST_REQUIREMENTS, items: [], weeks: 4, hours_per_week: 5 });

    expect(res.status).toBe(200);
    expect(buildRoadmap.mock.calls[0][0].removed_total).toBe(0);
  });

  const invalid: Array<[string, unknown]> = [
    ["weeks zero", { ...validBody, weeks: 0 }],
    ["weeks negative", { ...validBody, weeks: -3 }],
    ["weeks fractional", { ...validBody, weeks: 2.5 }],
    ["weeks missing", { ...validBody, weeks: undefined }],
    ["weeks as string", { ...validBody, weeks: "24" }],
    ["hours zero", { ...validBody, hours_per_week: 0 }],
    ["hours negative", { ...validBody, hours_per_week: -1 }],
    ["hours over 168", { ...validBody, hours_per_week: 200 }],
    ["removed_total negative", { ...validBody, removed_total: -1 }],
    ["items missing", { ...validBody, items: undefined }],
    ["item with non-positive est_hours", { ...validBody, items: [{ ...items[0], est_hours: 0 }] }],
    ["requirements missing", { ...validBody, requirements: undefined }],
    ["item linked to unknown requirement", { ...validBody, items: [{ ...items[0], requirement_id: "R99" }] }],
    ["item with unknown resource", { ...validBody, items: [{ ...items[0], resource_id: "C99" }] }],
  ];

  it.each(invalid)("rejects %s with BAD_REQUEST", async (_name, body) => {
    const { app, buildRoadmap } = makeApp();

    const res = await request(app).post("/api/roadmap").send(body as object);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
    expect(res.body.error.message).toMatch(/[가-힣]/);
    expect(buildRoadmap).not.toHaveBeenCalled();
  });

  it("returns INTERNAL when the roadmap engine is not configured", async () => {
    const app = createApp({ catalog: TEST_CATALOG });

    const res = await request(app).post("/api/roadmap").send(validBody);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
  });

  it("returns INTERNAL when items are sent but the catalog is empty", async () => {
    const buildRoadmap = createFakeBuildRoadmap();
    const app = createApp({ roadmap: buildRoadmap, catalog: [] });

    const res = await request(app).post("/api/roadmap").send(validBody);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
    expect(buildRoadmap).not.toHaveBeenCalled();
  });

  it("hides engine exceptions behind a generic INTERNAL message", async () => {
    const buildRoadmap = vi.fn(() => {
      throw new Error("engine exploded");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp({ roadmap: buildRoadmap, catalog: TEST_CATALOG });

    const res = await request(app).post("/api/roadmap").send(validBody);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
    expect(JSON.stringify(res.body)).not.toContain("exploded");
    errorSpy.mockRestore();
  });
});

describe("POST /api/roadmap — sample: true", () => {
  it("answers with data/sample/roadmap.json when only sample: true is sent", async () => {
    const { app, buildRoadmap } = makeApp();

    const res = await request(app).post("/api/roadmap").send({ sample: true });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(TEST_ROADMAP_RESPONSE);
    expect(buildRoadmap).not.toHaveBeenCalled();
  });

  it("computes with the rule engine when the sample input is complete (reflects the user's picks)", async () => {
    const { app, buildRoadmap } = makeApp();

    const res = await request(app)
      .post("/api/roadmap")
      .send({ ...validBody, sample: true });

    expect(res.status).toBe(200);
    expect(buildRoadmap).toHaveBeenCalledTimes(1);
    expect(res.body.removed_total).toBe(2);
  });

  it("falls back to the cache when the engine throws on a sample request", async () => {
    const buildRoadmap = vi.fn(() => {
      throw new Error("engine exploded");
    });
    const app = createApp({
      roadmap: buildRoadmap,
      catalog: TEST_CATALOG,
      sample: makeSampleData(),
    });

    const res = await request(app)
      .post("/api/roadmap")
      .send({ ...validBody, sample: true });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(TEST_ROADMAP_RESPONSE);
  });

  it("falls back to the cache when a sample request has invalid input", async () => {
    const { app } = makeApp();

    const res = await request(app)
      .post("/api/roadmap")
      .send({ ...validBody, weeks: 0, sample: true });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(TEST_ROADMAP_RESPONSE);
  });

  it("reports the original error when there is no roadmap cache", async () => {
    const app = createApp({
      roadmap: createFakeBuildRoadmap(),
      catalog: TEST_CATALOG,
      sample: makeSampleData({ roadmap: undefined }),
    });

    const res = await request(app).post("/api/roadmap").send({ sample: true });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
  });
});
