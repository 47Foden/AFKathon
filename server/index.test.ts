import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { loadRealDeps } from "./index";

describe("loadRealDeps", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("returns empty catalog and undefined sample fields when files are missing", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pathguard-data-"));
    tempDirs.push(tmp);

    const deps = loadRealDeps(tmp);
    expect(deps.catalog).toEqual([]);
    expect(deps.sample).toEqual({
      input: undefined,
      analyze: undefined,
      plan: undefined,
      roadmap: undefined,
    });
    expect(typeof deps.llm?.generateJson).toBe("function");
    expect(typeof deps.validators?.validateAnalysis).toBe("function");
    expect(typeof deps.validators?.validatePlan).toBe("function");
    expect(deps.roadmap).toBeDefined();

    const app = createApp(deps);
    return request(app)
      .get("/api/health")
      .expect(200)
      .expect({ ok: true });
  });

  it("loads and validates catalog.json and sample JSON files when present", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pathguard-data-"));
    tempDirs.push(tmp);
    fs.mkdirSync(path.join(tmp, "sample"), { recursive: true });

    fs.writeFileSync(
      path.join(tmp, "catalog.json"),
      JSON.stringify([
        {
          resource_id: "C01",
          title: "Spring Boot 공식 문서",
          type: "공식 문서",
          url: "https://spring.io/projects/spring-boot",
          tags: ["Spring"],
          est_hours: 4,
          checked_at: "2026-12-01",
        },
      ]),
    );
    fs.writeFileSync(
      path.join(tmp, "sample", "input.json"),
      JSON.stringify({
        jds: ["백엔드 개발자"],
        resume: "Java 학습",
        weeks: 4,
        hours_per_week: 10,
      }),
    );

    const deps = loadRealDeps(tmp);
    expect(deps.catalog).toHaveLength(1);
    expect(deps.catalog?.[0].resource_id).toBe("C01");
    expect(deps.sample?.input?.weeks).toBe(4);
  });
});
