import React, { useState } from "react";

import type { AnalyzeRequest, PlanResponse, RoadmapResponse } from "../../schema/api";
import type { ValidatedPlanItem, ValidatedRequirement } from "../../schema/types";
import { analyze, plan, roadmap } from "./api";
import { PlanSuggestions, RequirementCard } from "./AnalysisView";
import { InputForm } from "./InputForm";
import { RoadmapView } from "./RoadmapView";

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
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function startAnalysis(input: AnalyzeRequest) {
    setPending(true);
    setError("");
    try {
      const result = await analyze(input);
      setRequest(input);
      setPlans({});
      setSelected([]);
      setRequirements(result.requirements);
      setStage("analysis");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "갭 분석에 실패했습니다.");
    } finally {
      setPending(false);
    }
  }

  async function loadPlan(requirementId: string) {
    if (!request) return;
    setPending(true);
    setError("");
    try {
      const result = await plan({
        requirement_id: requirementId,
        requirements,
        resume: request.resume,
        sample: request.sample,
      });
      setPlans((previous) => ({ ...previous, [requirementId]: result }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "학습 계획을 불러오지 못했습니다.");
    } finally {
      setPending(false);
    }
  }

  function selectItem(item: ValidatedPlanItem) {
    setSelected((previous) => previous.some(({ item_id }) => item_id === item.item_id)
      ? previous
      : [...previous, item]);
  }

  async function openRoadmap() {
    if (!request || selected.length === 0) return;
    setPending(true);
    setError("");
    try {
      const result = await roadmap({
        requirements,
        items: selected,
        weeks: request.weeks,
        hours_per_week: request.hours_per_week,
        removed_total: removedTotal,
      }, request.sample);
      setFinalRoadmap(result);
      setStage("roadmap");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "로드맵을 불러오지 못했습니다.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="app-container" style={{ fontFamily: "sans-serif", padding: "1rem" }}>
      <header>
        <h1>PathGuard</h1>
        <p>지어내지 않는 취업 커리큘럼 생성기</p>
      </header>

      <main>
        {error && <p role="alert">{error}</p>}
        {stage === "input" && (
          <section data-testid="stage-input">
            <h2>1단계: 공고 및 이력 입력</h2>
            <InputForm onAnalyze={startAnalysis} pending={pending} />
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
                    <button type="button" data-testid={`btn-plan-${id}`} disabled={pending || !!suggestion}
                      onClick={() => void loadPlan(id)}>
                      학습 계획 받기
                    </button>
                  )}
                  {suggestion && (
                    <PlanSuggestions plan={suggestion} requirementText={requirement.text}
                      selectedIds={selectedIds} onAdd={selectItem} pending={pending} />
                  )}
                </RequirementCard>
              );
            })}
            <div>
              <p>선택한 항목 {selected.length}개 · 검증기가 제거한 항목 {removedTotal}개</p>
              <button data-testid="btn-roadmap" disabled={pending || selected.length === 0} onClick={() => void openRoadmap()}>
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
