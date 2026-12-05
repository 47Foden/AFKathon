DONE

# NOTES — 에이전트 D

<!-- 에이전트가 매 반복마다 배운 점, 판단 이유, BLOCKED 항목을 한두 줄씩 덧붙인다. 모두 끝나면 맨 위에 DONE -->
- [catalog-lint] `CatalogSchema` 검증 외에 `resource_id` 중복, `https://` 접두사, 달력 유효성 및 미래 날짜(`checked_at`) 검사를 추가했고, 파일 미존재/JSON 오류 시에도 표 형식과 종료 코드 1로 반환하도록 구현.
- [git-push] BLOCKED: `git push -u origin AgentD` — `47Foden/AFKathon.git`에 대해 현재 로컬 계정(`Gutives`)에 쓰기 권한 없음(HTTP 403). 로컬 `AgentD` 브랜치에 항목별 커밋을 유지하며 작업 계속 진행.
- [metrics] `eval/metrics.ts`에 4개 핵심 지표 순수 함수 구현. 키워드 비교는 NFKC + 소문자 + 공백 제거 정규화를 적용하고, 분모가 0인 비율 지표는 `rate: null`로 처리.
- [readme] `eval/README.md`에 ChatGPT 수동 정리 JSON 형식(`detected_gaps`, `items[].linked_to_jd`, `items[].resource_exists`, 선택적 `traps`)과 공정 측정 절차를 문서화. 이력 원문은 보관 파일에서 제외하도록 명시.
- [chatgpt-prompt] `eval/chatgpt-prompt.md` 작성: 지어내기 금지, JD 원문 근거·실제 자료 링크·완료 증빙 포함 요구와 `{{GOLDEN_INPUT_JSON}}` 자리 표시 제공.
- [collect] `eval/collect.ts` 구현: 골든 세트별 `/api/analyze` → 누락·부분충족 요건별 `/api/plan` 호출 후 `{ analyze, plans }`만 저장(이력 원문 비저장). 서버 미실행·세트 없음 시 안내 출력 후 종료 코드 0 반환. `PATHGUARD_SERVER_URL` 환경변수로 서버 URL 재정의 가능.
- [trap-check] `eval/trap-check.ts` 구현: 골든 `traps`를 `충족` + `fake_quote` 가짜 `AnalysisOutput`으로 생성해 `validateAnalysis` 결과를 집계. 테스트 시 검증기 주입을 지원해 stub 상태에서도 집계 정확성을 독립 검증.
- [run-golden] `eval/run-golden.ts` 구현: 골든 세트별 PathGuard·ChatGPT 결과 및 카탈로그를 읽어 4개 지표와 전체 요약을 집계. 미측정 결과는 `null`로 보관해 출력 시 `"측정 전"`으로 표시하며, PathGuard 함정 검증은 코드 기반이므로 `input.json`과 `answer.traps`가 있으면 독립 집계.
- [report] `eval/report.ts` 구현 및 `eval/report.md` 초기 생성: 발표 슬라이드용 핵심 지표 비교표, 세트별 상세, 측정 일시 출력. 결과 파일이 없어도 `"측정 전"` 표가 생성됨을 단위 테스트와 `npm run eval:report`로 확인.
- [field-test] `eval/field-test.md` 작성: 3~5명 교차 순서(A/B) 진행 절차, 도구별 완료 기준, 측정 기록표 및 발표용 요약 집계표 포함.
- [cleanup] `eval/edge-cases.test.ts`로 빈 결과·요건 0개·대소문자/공백/NFKC 차이 엣지 케이스 보강 및 `eval/README.md`에 명령어 한눈에 보기 표 추가. 전체 7개 테스트 파일(36건)과 `typecheck` 통과 확인.
- [compat] 타 파트(A·B·C) 호환성 점검: A 서버 LLM 타임아웃(15초×2회 재시도)에 맞춰 `eval/collect.ts` 기본 타임아웃을 40초로 상향, C `validatePlan`과 동일하게 `eval/metrics.ts` ID 매칭을 엄격 비교로 통일, `eval/run-golden.ts` JSON 파싱 오류에 파일 경로 포함. `origin/AgentC` 구현과 시그니처·파일 충돌 없음 확인.
