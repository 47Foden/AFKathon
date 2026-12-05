# server/ — PathGuard API 서버 (에이전트 A)

Express 서버. JD·이력을 받아 LLM으로 분석·계획을 만들고, **검증기(V1~V3)와 규칙 기반 로드맵 엔진을 반드시 통과시킨 결과만** 내보낸다. 서버는 이력을 저장하지 않는다.

## 실행

```bash
npm run dev:server        # tsx watch, http://localhost:3001
npm run dev               # 서버 + 웹(Vite 5173, /api 는 3001로 프록시)
npm run smoke:server      # 실제 LLM으로 analyze → plan → roadmap 한 바퀴 (키 없으면 건너뜀)
npm test                  # Vitest (실제 API 키 없이 전부 통과, 가짜 LLM 사용)
npm run typecheck
```

예시 데이터만으로 확인하기 (LLM 호출 없음):

```bash
curl -X POST localhost:3001/api/analyze -H "Content-Type: application/json" -d '{"sample":true}'
curl -X POST localhost:3001/api/plan    -H "Content-Type: application/json" -d '{"sample":true,"requirement_id":"R4"}'
curl -X POST localhost:3001/api/roadmap -H "Content-Type: application/json" -d '{"sample":true}'
```

## 환경변수

| 이름 | 필수 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `LLM_API_KEY` | 실제 분석 시 | 없음 | Gemini API 키. `server/llm.ts`에서만 읽는다. 없으면 `sample: true` 요청만 동작하고, 그 밖의 분석·계획 요청은 `INTERNAL`("AI 키가 설정되지 않아…")로 바로 거절한다. |
| `LLM_MODEL` | 아니오 | `gemini-3.5-flash-lite` | 사용할 Gemini 모델 이름 (15초 제한 안에 응답하는 모델을 쓸 것). 지정한 모델이 사용 불가(404)면 `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` 순으로 자동 전환하고 로그에 `[llm] 모델 … 사용 불가 → …로 전환`을 남긴다 |
| `PORT` | 아니오 | `3001` | 서버 포트 |

키는 코드·로그·커밋에 쓰지 않는다.

## API

모든 요청·응답 타입은 `schema/api.ts`에 있다. 요청 바디는 서버에서 zod로 다시 검증한다(`server/requests.ts`).

| 경로 | 요청 → 응답 | 흐름 |
| --- | --- | --- |
| `GET /api/health` | → `{ ok: true }` | |
| `POST /api/analyze` | `AnalyzeRequest` → `AnalyzeResponse` | 바디 검증(JD 1~3개, 빈 이력 거절) → LLM(`prompts/analyze.ts`) → `AnalysisOutputSchema` → 요건 ID를 `R1..Rn`으로 재부여 → `validateAnalysis`(V1) |
| `POST /api/plan` | `PlanRequest` → `PlanResponse` | 바디 검증 → 대상 요건이 `충족`이면 거절 → LLM(`prompts/plan.ts`, 카탈로그의 id·제목·태그·시간만 제공) → `PlanOutputSchema` → `item_id`를 `{대상 요건}-{n}`으로 재부여, 제목·URL 등 여분 필드 제거 → `validatePlan`(V2·V3) |
| `POST /api/roadmap` | `RoadmapRequest` → `RoadmapResponse` | 바디 검증(주는 양의 정수, 주당 시간은 0 초과 168 이하) → 항목의 `resource`를 카탈로그에서 다시 붙임(카탈로그에 없는 자료·분석 결과에 없는 요건이면 거절, 중복 `item_id`는 첫 항목만) → `buildRoadmap` (LLM 없음) |

### `sample: true` (예시 플로우)

LLM을 부르지 않고 `data/sample/` 캐시로 응답한다. 요청 바디 검증보다 먼저 처리하므로 바디가 불완전해도 동작한다.

| 경로 | 응답 |
| --- | --- |
| `/api/analyze` | `analyze.json` (`source: "cache"`) |
| `/api/plan` | `plan.json[requirement_id]` (`source: "cache"`). `requirement_id`만 있으면 되고, 캐시에 없는 요건은 `BAD_REQUEST` |
| `/api/roadmap` | 입력이 온전하면 규칙 엔진으로 계산(사용자가 고른 항목 반영), 입력이 없거나 계산이 실패하면 `roadmap.json` |

캐시 파일이 없거나 깨져 있으면 `INTERNAL`로 응답한다(서버는 죽지 않는다).

## 오류

모든 오류는 `ApiError` 형식 `{ "error": { "code", "message" } }`이고 `message`는 사용자에게 보여 줄 한국어 문구다. 처리는 `server/errors.ts` 한 곳에서 한다.

| 상황 | HTTP | `code` |
| --- | --- | --- |
| 바디 검증 실패, 잘못된 JSON, 충족 요건에 계획 요청 | 400 | `BAD_REQUEST` |
| 바디가 1MB 초과 | 413 | `BAD_REQUEST` |
| 없는 경로·메서드 | 404 | `BAD_REQUEST` |
| LLM이 15초 안에 응답하지 않음(1회 재시도 후) | 504 | `LLM_TIMEOUT` |
| LLM 응답이 JSON·스키마에 맞지 않음(1회 재시도 후) | 502 | `LLM_BAD_OUTPUT` |
| 키·카탈로그·검증기·캐시 없음, 그 밖의 예외 | 500 | `INTERNAL` |

알 수 없는 예외의 메시지는 응답·로그에 내보내지 않는다(이력 일부가 섞일 수 있으므로). 로그에는 오류 코드와 예외 종류만 남는다.

## 이력 비저장

- 서버는 요청 사이에 아무것도 보관하지 않는다. 필요한 정보는 매 요청에 실려 온다.
- 요청 바디·이력 원문·근거 인용을 로그나 파일에 쓰지 않는다. `privacy.test.ts`가 성공·실패 경로 모두에서 이를 확인한다.
- `smoke.ts`도 이력과 근거 인용은 출력하지 않는다.

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `app.ts` | `createApp(deps)` — 라우트·오류 미들웨어 연결. 의존성(`llm`, `catalog`, `validators`, `roadmap`, `sample`)은 모두 주입 |
| `index.ts` | 실제 의존성 로드(`data/catalog.json`, `data/sample/*`, Gemini 클라이언트, `validators/`, `roadmap/`) 후 포트 3001로 실행 |
| `deps.ts` | 주입 의존성 타입 |
| `llm.ts` | 외부 LLM을 부르는 유일한 곳. 15초 타임아웃, 스키마 실패·타임아웃 시 1회 재시도 |
| `prompts/analyze.ts`, `prompts/plan.ts` | 프롬프트 생성 함수 |
| `routes/*.ts` | 세 API 핸들러 |
| `requests.ts` | 요청 바디 zod 스키마와 한국어 오류 문구 |
| `errors.ts` | 오류 → `ApiError` 변환, 404·오류 미들웨어 |
| `smoke.ts` | 실제 LLM 스모크 스크립트 |
| `test-helpers.ts` | 테스트용 가짜 LLM·검증기·로드맵 엔진·픽스처 |

테스트는 가짜 의존성만 쓴다. `sample.integration.test.ts`만 실제 `data/` 파일을 읽어, `sample: true` 응답이 캐시 파일과 같은지와 예시 계획 항목을 모두 넣었을 때 실제 엔진 결과가 `roadmap.json`과 같은지 확인한다.
