# TODO — 에이전트 A (위에서부터 하나씩)

- [x] `server/app.ts`: `createApp(deps)`로 Express 앱 생성, JSON 바디 파서, `GET /api/health` → `{ ok: true }`. supertest로 테스트
- [x] `server/index.ts`: 실제 의존성(LLM, `data/catalog.json`, validators, roadmap, `data/sample/*`)을 넣어 포트 3001로 실행
- [x] `server/llm.ts`: `LlmClient` 인터페이스(`generateJson(prompt, schema)`)와 `@google/genai` 구현. 15초 타임아웃, 스키마 실패·타임아웃 시 1회 재시도, 최종 실패 시 `LlmError(code)`. 재시도·타임아웃·스키마 실패를 가짜 클라이언트로 테스트
- [ ] `server/prompts/analyze.ts`: JD에서 요건을 뽑아 `필수`/`우대`로 나누고, 이력과 대조해 판정하는 프롬프트. JSON만 출력, `evidence_quote`는 이력 문장을 **그대로 복사**(요약 금지), 근거가 없으면 `null`, JD 밖 회사 정보 금지. 프롬프트 생성 함수 단위 테스트
- [ ] `POST /api/analyze`: 요청 검증(JD 1~3개, 빈 이력 거절 → `BAD_REQUEST`) → `sample`이면 캐시 → 아니면 LLM → `AnalysisOutputSchema` → `validateAnalysis` → `AnalyzeResponse`
- [ ] `server/prompts/plan.ts`: 요건 하나와 카탈로그 목록(`resource_id`, `title`, `tags`, `est_hours`)을 주고 1~3개 학습 항목을 고르게 하는 프롬프트. `resource_id`는 목록 안에서만, 제목·URL 출력 금지, `proof_of_skill`은 지원서에 쓸 수 있는 결과물로
- [ ] `POST /api/plan`: `sample`이면 `data/sample/plan.json[requirement_id]` → 아니면 LLM → `PlanOutputSchema` → `item_id`를 `{requirement_id}-{n}`으로 다시 매김 → `validatePlan(items, requirementIds, catalog)` → `PlanResponse`. 대상 요건이 `충족`이면 `BAD_REQUEST`
- [ ] `POST /api/roadmap`: `buildRoadmap(input)` 결과 반환 (LLM 없음). 입력 검증(주·시간이 양수)
- [ ] 오류 응답 통일: 모든 오류는 `ApiError` 형식 + 한국어 메시지. `sample` 요청 중 예외가 나면 캐시로 대체
- [ ] 이력 비저장 점검: 로그에 요청 바디·이력 원문을 출력하지 않는지 테스트로 확인
- [ ] `server/smoke.ts`: `LLM_API_KEY`가 있으면 `data/sample/input.json`으로 analyze → 첫 누락 요건 plan → roadmap을 실제 호출해 결과 요약 출력, 없으면 "키 없음, 건너뜀" 출력 후 종료 코드 0
- [ ] 정리: 테스트 보강(경계값, 잘못된 JSON 바디), `server/README.md`에 실행 방법과 환경변수 정리
