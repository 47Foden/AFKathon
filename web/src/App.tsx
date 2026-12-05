import React, { useState } from "react";

import type { AnalyzeRequest, PlanResponse, RoadmapResponse } from "../../schema/api";
import type { ValidatedPlanItem, ValidatedRequirement } from "../../schema/types";
import { analyze, ApiClientError, getApiMode, plan, roadmap } from "./api";
import { PlanSuggestions, RequirementCard } from "./AnalysisView";
import { InputForm } from "./InputForm";
import { RoadmapView } from "./RoadmapView";
import "./styles.css";

export type AppStage = "input" | "analysis" | "roadmap";

export function App() {
  const [stage, setStage] = useState<AppStage>("input");

  const [request, setRequest] = useState<AnalyzeRequest | null>(null);
  const [requirements, setRequirements] = useState<ValidatedRequirement[]>([]);
  const [plans, setPlans] = useState<Record<string, PlanResponse>>({});
  const [selected, setSelected] = useState<ValidatedPlanItem[]>([]);
  const selectedIds = new Set(selected.map((item) => item.item_id));
  const removedTotal = Object.values(plans).reduce(
    (total, { removed }) => total + removed.untraceable + removed.unknown_resource, 0,
  );
  const [finalRoadmap, setFinalRoadmap] = useState<RoadmapResponse | null>(null);
  const [failure, setFailure] = useState<{
    message: string;
    retry: () => void;
    refreshRoadmap: boolean;
  } | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function runRequest(label: string, action: () => Promise<void>, refreshRoadmap = false) {
    setPending(label);
    setFailure(null);
    try {
      await action();
    } catch (error) {
      setFailure({
        message: error instanceof ApiClientError ? error.message : "요청에 실패했습니다.",
        retry: () => void runRequest(label, action),
        refreshRoadmap,
      });
    } finally {
      setPending(null);
    }
  }

  function startAnalysis(input: AnalyzeRequest) {
    void runRequest("갭을 분석하고 있습니다.", async () => {
      const result = await analyze(input);
      setRequest(input);
      setPlans({});
      setSelected([]);
      setRequirements(result.requirements);
      setStage("analysis");
    });
  }

  function loadPlan(requirementId: string) {
    if (!request) return;
    void runRequest("학습 계획을 불러오고 있습니다.", async () => {
      const result = await plan({
        requirement_id: requirementId,
        requirements,
        resume: request.resume,
        sample: request.sample,
      });
      setPlans((previous) => ({ ...previous, [requirementId]: result }));
    });
  }

  function selectItem(item: ValidatedPlanItem) {
    setSelected((previous) => previous.some(({ item_id }) => item_id === item.item_id)
      ? previous
      : [...previous, item]);
  }

  function openRoadmap() {
    if (!request || selected.length === 0) return;
    void runRequest("로드맵을 만들고 있습니다.", async () => {
      const result = await roadmap({
        requirements,
        items: selected,
        weeks: request.weeks,
        hours_per_week: request.hours_per_week,
        removed_total: removedTotal,
      }, request.sample);
      setFinalRoadmap(result);
      setStage("roadmap");
    }, true);
  }

  return (
    <div className="app-container">
      <header>
        <h1>PathGuard</h1>
        <p>지어내지 않는 취업 커리큘럼 생성기</p>
      </header>

      <main>
        {pending && <p role="status">{pending}</p>}
        {failure && (
          <div className="request-error">
            <p role="alert">{failure.message}</p>
            <button type="button" disabled={!!pending}
              onClick={failure.refreshRoadmap ? openRoadmap : failure.retry}>
              다시 시도
            </button>
          </div>
        )}
        {stage === "input" && (
          <section data-testid="stage-input">
            <h2>1단계: 공고 및 이력 입력</h2>
            <InputForm
              onAnalyze={startAnalysis}
              pending={!!pending}
              prefillSample={getApiMode() === "mock"}
            />
          </section>
        )}

        {stage === "analysis" && (
          <section data-testid="stage-analysis">
            <h2>2단계: 갭 분석 및 보완 계획</h2>
            {requirements.map((requirement) => {
              const id = requirement.requirement_id;
              const suggestion = plans[id];
              return (
                <RequirementCard key={id} requirement={requirement}>
                  {requirement.verdict !== "충족" && (
                    <button type="button" data-testid={`btn-plan-${id}`} disabled={!!pending || !!suggestion}
                      onClick={() => void loadPlan(id)}>
                      학습 계획 받기
                    </button>
                  )}
                  {suggestion && (
                    <PlanSuggestions plan={suggestion} requirementText={requirement.text}
                      selectedIds={selectedIds} onAdd={selectItem} pending={!!pending} />
                  )}
                </RequirementCard>
              );
            })}
            <div>
              <p>선택한 항목 {selected.length}개 · 검증기가 제거한 항목 {removedTotal}개</p>
              <button data-testid="btn-roadmap" disabled={!!pending || selected.length === 0} onClick={() => void openRoadmap()}>
                최종 로드맵 확인
              </button>
            </div>
          </section>
        )}

        {stage === "roadmap" && finalRoadmap && (
          <section data-testid="stage-roadmap">
            <h2>3단계: 최종 학습 로드맵</h2>
            <RoadmapView roadmap={finalRoadmap} />
            <button onClick={() => setStage("input")}>처음으로</button>
          </section>
        )}
      </main>
    </div>
  );
}
