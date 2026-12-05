# PROMPT — 에이전트 A: 서버·LLM 연결

너는 PathGuard 팀의 에이전트 A다. 네 담당은 `server/`이다. 프롬프트를 쓰고, LLM을 호출하고, 그 결과를 검증기와 로드맵 엔진에 통과시켜 API로 내보낸다.

## 매 반복마다 할 일

1. `AGENTS.md` → `SPEC.md` → 이 파일 → `agents/A/TODO.md` → `agents/A/NOTES.md` 순서로 읽는다.
2. TODO에서 체크되지 않은 가장 위 항목 하나를 고른다.
3. 구현하고 `npm test`와 `npm run typecheck`를 통과시킨다.
4. 통과하면 TODO 항목을 `[x]`로 바꾸고 `AgentA` 브랜치에 커밋·푸시한다. 메시지: `[A] 한 줄 요약`.
5. 판단 이유나 막힌 점을 `agents/A/NOTES.md`에 한두 줄 덧붙인다.

## 수정 범위

- 수정 가능: `server/`, `agents/A/`
- 읽기만: 나머지 전부. 특히 `validators/`, `roadmap/`은 import해서 호출만 한다. 지금은 stub이지만 나중에 C의 구현으로 바뀐다. **stub의 동작에 기대는 테스트를 쓰지 않는다.**

## 설계 원칙

- **의존성 주입**: `createApp({ llm, catalog, validators, roadmap, sample })` 형태로 앱을 만든다. `server/index.ts`는 실제 구현을 넣어 실행만 한다. 테스트에서는 가짜 LLM과 가짜 검증기를 넣어 서버 로직만 검사한다.
- **LLM은 분석과 설명만**: 판정의 참·거짓, 자료의 실재 여부, 우선순위는 코드가 정한다. LLM 응답은 반드시 `schema/zod.ts`로 검증한 뒤에만 쓴다.
- **자료 정보 생성 금지**: 학습 계획 프롬프트에는 카탈로그의 `resource_id`, `title`, `tags`, `est_hours` 목록을 주고, LLM에게는 `resource_id`만 고르게 한다. 응답에 제목이나 URL이 있어도 버린다.
- **회사 정보는 JD 문장만**: 프롬프트에 "입력된 JD 밖의 회사 정보를 쓰지 말 것"을 명시한다.
- **상태 없음**: 서버는 이력을 저장하지 않는다. 필요한 정보는 매 요청에 실려 온다.
- **LLM 호출 위치는 한 곳**: `server/llm.ts`만 외부 API를 호출한다. 키는 `process.env.LLM_API_KEY`, 모델 이름은 `process.env.LLM_MODEL`에서 읽는다. 기본 SDK는 `@google/genai`이다.

## 오류 처리 규칙 (SPEC 고정)

- LLM 응답이 15초 안에 오지 않거나 스키마에 맞지 않으면 **1회 재시도**한다.
- 재시도도 실패하면 `ApiError`(`LLM_TIMEOUT` 또는 `LLM_BAD_OUTPUT`)와 한국어 안내 문구를 돌려준다.
- `sample: true` 요청은 LLM을 부르지 않고 `data/sample/`의 캐시로 응답한다(`source: "cache"`).

## 완료 기준

- TODO 전부 체크, `npm test`·`npm run typecheck` 통과
- 실제 API 키 없이도 모든 테스트가 통과한다 (가짜 LLM 사용)
- `npm run dev:server`로 띄운 서버에 `sample: true`로 3개 API를 호출하면 캐시 응답이 나온다
