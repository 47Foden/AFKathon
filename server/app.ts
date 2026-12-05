import express, { type Express } from "express";
import type { AppDeps } from "./deps";
import { errorHandler, notFoundHandler } from "./errors";
import { createAnalyzeHandler } from "./routes/analyze";
import { createPlanHandler } from "./routes/plan";
import { createRoadmapHandler } from "./routes/roadmap";

export type { AppDeps, AppValidators, BuildRoadmapFn, RoadmapDep, SampleData } from "./deps";

/** JD 3개 + 이력 + 분석 결과를 넉넉히 담을 수 있는 크기 */
const JSON_BODY_LIMIT = "1mb";

export function createApp(deps: AppDeps = {}): Express {
  const app = express();

  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/analyze", createAnalyzeHandler(deps));
  app.post("/api/plan", createPlanHandler(deps));
  app.post("/api/roadmap", createRoadmapHandler(deps));

  // 모든 오류는 ApiError 형식 + 한국어 메시지로 끝난다.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
