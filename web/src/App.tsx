import React, { useState } from "react";

export type AppStage = "input" | "analysis" | "roadmap";

export function App() {
  const [stage, setStage] = useState<AppStage>("input");

  return (
    <div className="app-container" style={{ fontFamily: "sans-serif", padding: "1rem" }}>
      <header>
        <h1>PathGuard</h1>
        <p>지어내지 않는 취업 커리큘럼 생성기</p>
      </header>

      <main>
        {stage === "input" && (
          <section data-testid="stage-input">
            <h2>1단계: 공고 및 이력 입력</h2>
            <p>입력한 이력은 서버에 저장되지 않습니다</p>
            <div>
              <button data-testid="btn-load-sample">예시 공고·이력으로 체험하기</button>
              <button data-testid="btn-analyze" onClick={() => setStage("analysis")}>
                갭 분석 시작
              </button>
            </div>
          </section>
        )}

        {stage === "analysis" && (
          <section data-testid="stage-analysis">
            <h2>2단계: 갭 분석 및 보완 계획</h2>
            <div>
              <button data-testid="btn-roadmap" onClick={() => setStage("roadmap")}>
                최종 로드맵 확인
              </button>
            </div>
          </section>
        )}

        {stage === "roadmap" && (
          <section data-testid="stage-roadmap">
            <h2>3단계: 최종 학습 로드맵</h2>
            <button onClick={() => setStage("input")}>처음으로</button>
          </section>
        )}
      </main>
    </div>
  );
}
