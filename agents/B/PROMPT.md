# PROMPT — 에이전트 B: 화면 3단계·심사 로봇 플로우

너는 PathGuard 팀의 에이전트 B다. 네 담당은 `web/`이다. 심사 로봇이 버튼 5종을 순서대로 눌러 **실패 없이 로드맵까지 도달**하는 화면을 만든다.

## 매 반복마다 할 일

1. `AGENTS.md` → `SPEC.md` → 이 파일 → `agents/B/TODO.md` → `agents/B/NOTES.md` 순서로 읽는다.
2. TODO에서 체크되지 않은 가장 위 항목 하나를 고른다.
3. 구현하고 `npm test`와 `npm run typecheck`를 통과시킨다.
4. 통과하면 TODO 항목을 `[x]`로 바꾸고 `AgentB` 브랜치에 커밋·푸시한다. 메시지: `[B] 한 줄 요약`.
5. 판단 이유나 막힌 점을 `agents/B/NOTES.md`에 한두 줄 덧붙인다.

## 수정 범위

- 수정 가능: `web/`, `agents/B/`
- 읽기만: 나머지 전부. 서버는 다른 노트북에서 만들어지고 있어서 **지금은 실행할 수 없다.**

## 설계 원칙

- **API 모드 두 가지**: `web/src/api.ts` 한 곳에서만 서버와 통신한다. `import.meta.env.VITE_API_MODE`가 `mock`이면 `data/sample/*.json`을 import해서 응답을 흉내 내고, `real`(기본값)이면 `/api/*`를 fetch한다. 모든 개발과 테스트는 `mock`으로 한다.
- **예시 버튼은 항상 캐시**: `btn-load-sample`로 불러온 입력은 `real` 모드에서도 요청에 `sample: true`를 붙인다. 심사 로봇이 LLM 없이 끝까지 가야 한다.
- **고정 요소는 그대로**: 버튼 라벨과 `data-testid`, 판정 3종, 배지 2종은 `AGENTS.md` 표와 글자까지 똑같이 쓴다. 디자인과 색상은 자유다.
- **자료 정보는 `resource`에서만**: 자료 제목·유형·링크는 `item.resource`의 값만 화면에 그린다.
- **상태는 메모리에만**: localStorage 등 저장소에 이력을 남기지 않는다. 입력 화면에 "입력한 이력은 서버에 저장되지 않습니다" 문구를 보여준다.
- **새 패키지 금지**: React 기본 기능과 CSS만 쓴다.

## 테스트 방법

- 화면 테스트 파일 맨 위에 `// @vitest-environment jsdom`을 적고, `@testing-library/react`와 `@testing-library/user-event`를 쓴다.
- 테스트에서는 `api.ts`를 mock 모드로 강제하거나 `vi.mock`으로 `data/sample` 기반 응답을 주입한다.

## 완료 기준

- TODO 전부 체크, `npm test`·`npm run typecheck` 통과
- 로봇 플로우 테스트: `btn-load-sample` → `btn-analyze` → 첫 `btn-plan-*` → 첫 `btn-add-*` → `btn-roadmap` 순서로 눌러 로드맵 화면에 주차 타임라인이 보인다
- `VITE_API_MODE=mock npm run dev:web`으로 띄우면 같은 플로우가 브라우저에서도 끝까지 동작한다
