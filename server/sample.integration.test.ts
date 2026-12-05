// 실제 data/ 폴더를 읽어 sample: true 요청이 캐시 파일 그대로 응답하는지 확인한다.
// 파일 내용과 비교만 하므로 data/sample/이 교체되어도 깨지지 않는다.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type { AnalyzeResponse, SampleInput } from "../schema/api";
import { createApp } from "./app";
import { loadRealDeps } from "./index";

const dataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "data");

function readSample<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(dataDir, "sample", name), "utf-8")) as T;
}

describe("sample: true with real data/sample files", () => {
  const deps = loadRealDeps(dataDir);
  const app = createApp(deps);
  const input = readSample<SampleInput>("input.json");

  it("loads the real catalog", () => {
    expect(deps.catalog?.length ?? 0).toBeGreaterThan(0);
  });

  it("POST /api/analyze answers with analyze.json", async () => {
    const expected = readSample<AnalyzeResponse>("analyze.json");

    const res = await request(app)
      .post("/api/analyze")
      .send({ ...input, sample: true });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...expected, source: "cache" });
  });
});
