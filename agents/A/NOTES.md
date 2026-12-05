DONE

# NOTES — 에이전트 A

<!-- 에이전트가 매 반복마다 배운 점, 판단 이유, BLOCKED 항목을 한두 줄씩 덧붙인다. 모두 끝나면 맨 위에 DONE -->
- [1] `createApp(deps = {})`의 `deps` 필드를 선택적으로 두어 테스트별로 필요한 의존성만 주입할 수 있게 했다.
- [2] 현재 `data/catalog.json`과 `data/sample/*`가 아직 빈 상태이므로 파일이 없을 때도 서버가 기동되도록 `loadCatalog`/`loadSampleData`에 fallback을 두었다. 실제 LLM 연결은 다음 항목(`server/llm.ts`) 구현 후 `loadRealDeps`에 붙인다.
- [3] `server/llm.ts`에서 `GoogleGenAI` 인스턴스를 첫 호출 시 지연 생성하여 `LLM_API_KEY` 없이도 서버 기동 및 `sample: true` 테스트가 가능하게 했고, `Promise.race` + `AbortController`로 15초 타임아웃과 1회 재시도를 구현했다.
- [4] `buildAnalyzePrompt`에 원문 인용 그대로 복사, `누락` 시 `null`, JD 밖 회사 정보 금지, JSON 스키마 예시를 명시해 V1 검증과 Zod 파싱 실패율을 낮췄다.
- [5] main을 병합해 실제 `data/sample/`·`data/catalog.json`이 생겼다. `sample: true`는 요청 바디 검증보다 먼저 처리해 바디가 불완전해도 캐시로 응답한다(SPEC 7 "예시 플로우는 오류가 나도 캐시로 대체"). 캐시 파일이 없을 때만 `INTERNAL`.
- [5] LLM이 `requirement_id`를 중복·누락해도 V2와 정렬이 ID에 기대므로 서버가 등장 순서대로 `R1..Rn`을 다시 매긴다. 검증기가 없으면 V1을 건너뛰지 않고 `INTERNAL`을 돌려준다. 오류 응답의 메시지에는 입력값·예외 원문을 넣지 않는다.
- [6] 계획 프롬프트에는 카탈로그의 `resource_id`·`title`·`tags`·`est_hours`만 JSON 한 줄씩 넣고 URL은 주지 않는다. 맞는 자료가 없으면 지어내지 말고 빈 배열을 내게 했다(스키마도 0개 허용). 이력은 이미 아는 내용을 재추천하지 않도록 참고용으로만 넣는다.
- [7] `item_id`는 대상 요건 기준 `{target}-{n}`으로 매기되 항목의 `requirement_id`는 LLM 값 그대로 둔다(예시 데이터의 R8-2 → R12처럼 V2가 잡아야 하므로). `validatePlan`에는 요청에 실린 전체 요건 ID를 넘긴다(SPEC V2 "추출된 요건 목록"). sample 요청은 `requirement_id`만 있으면 되고, 캐시에 없는 요건(충족 요건 포함, `__proto__` 등)은 `BAD_REQUEST`.
- [8] 로드맵은 LLM이 없으니 `sample: true`라도 입력이 온전하면 규칙 엔진으로 계산하고(사용자가 고른 항목 반영), 입력이 없거나 계산이 실패하면 `roadmap.json`으로 대체한다. 모든 예시 항목을 넣으면 실제 엔진 결과가 `roadmap.json`과 같음을 통합 테스트로 확인했다.
- [8] 클라이언트가 보낸 `resource`는 믿지 않고 카탈로그에서 다시 붙인다(규칙 9). 카탈로그에 없는 자료·분석 결과에 없는 요건을 가리키는 항목은 `BAD_REQUEST`, 같은 `item_id` 중복은 첫 항목만 쓴다. `weeks`는 양의 정수, `hours_per_week`는 0 초과 168 이하.
- [9] 오류는 `errors.ts` 한 곳에서 `ApiError`로 바꾼다: `HttpError`→그대로, `LlmError`→504/502, 프레임워크 4xx(JSON 파싱·본문 초과·잘못된 URL)→`BAD_REQUEST`, 그 밖→500 `INTERNAL`(예외 메시지는 숨김). 404도 전역에서 `ApiError`로 응답한다.
- [9] 캐시·카탈로그 파일이 깨져도 서버가 죽지 않게 했다. 깨진 파일은 없는 것으로 보고 로그에 파일 이름만 남긴다. 카탈로그가 깨지면 빈 카탈로그 → 계획 요청은 `INTERNAL`(자료를 지어내지 않음).
- [10] `privacy.test.ts`: 마커가 든 이력으로 세 API의 성공·실패 경로(LLM 실패, 검증기·엔진 예외, 잘못된 JSON)를 모두 돌려 console 출력·오류 응답에 원문이 없는지, `fs` 쓰기 함수가 불리지 않는지, deps 상태가 바뀌지 않는지 확인한다. 서버 소스의 console 호출에 `req.body`/`resume`/`jds`가 없는지도 정적으로 검사한다.
- [11] `smoke.ts`는 실제 앱을 임시 포트(0)에 띄워 fetch로 analyze → 첫 `누락`(없으면 첫 `부분충족`) plan → roadmap을 호출한다. 이력·근거 인용은 출력하지 않고 요건 문장·판정·자료 제목만 출력. 키 없으면 "키 없음, 건너뜀" + 종료 코드 0, 단계 실패 시 `ApiError`를 출력하고 종료 코드 1. 이 노트북에는 `LLM_API_KEY`가 없어 실제 LLM 호출은 검증하지 못했고, 실서버에 `sample: true`로 세 API를 호출해 캐시 응답을 확인했다.
- [12] 키가 없을 때 Gemini 클라이언트가 의미 없이 재시도하고 502 "형식 오류"로 답하던 것을 `LlmConfigError` → 500 `INTERNAL`("AI 키가 설정되지 않아… 예시로 체험해 주세요")로 바꿨다. 경계값(주 1, 시간 0.5·168, 168.5 거절), 잘못된 JSON 바디(null·문자열·숫자·배열·깨진 JSON), 실제 재시도 클라이언트를 라우트에 끼운 종단 테스트를 보강하고 `server/README.md`를 썼다.
- [후속] 실제 키로 `smoke:server` 성공(analyze 요건 9개 → R5 plan 2개 → roadmap 2개 배치). 기본 모델 `gemini-2.5-flash`가 신규 사용자에게 404라 `gemini-3.5-flash-lite`로 바꿨다(분석 프롬프트 약 4.5초). `gemini-3.5-flash`는 약 30초라 15초 제한에 걸린다. 관찰: 두 JD에 같은 요건이 있으면 중복 요건(R2·R8)이 생기고, 수업 프로젝트 경험을 `충족`으로 후하게 판정하는 경향이 있어 프롬프트 보강 여지가 있다.
- [후속] 배포 앱(Cloud Run)에서 실제 분석이 0.4초 만에 502로 실패했다. 키는 설정돼 있고 즉시 거절이라, 환경변수 `LLM_MODEL`이 막힌 모델(예: 2.5-flash)을 가리켜 코드 기본값을 덮어쓰는 것으로 판단했다. 지정 모델이 404면 재시도를 쓰지 않고 `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite`로 바꾸고, 바꾼 모델을 이후 요청에도 쓰게 했다. 실패 시 로그에는 HTTP 상태·상태 이름만 남긴다(키·프롬프트 없음). 401/403/429는 모델을 바꾸지 않는다. 실제 키 + `LLM_MODEL=gemini-2.5-flash`로 스모크 성공 확인.
