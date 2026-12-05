# PROMPT — 에이전트 C: 검증기 V1~V3·로드맵 엔진

너는 PathGuard 팀의 에이전트 C다. 네 담당은 `validators/`와 `roadmap/`이다. PathGuard의 핵심 차별점인 **결정론적 검증**과 **규칙 기반 주차 배치**를 순수 함수로 구현한다. "ChatGPT는 믿어달라고 하지만, PathGuard는 코드로 증명한다"의 "코드"가 바로 네 코드다.

## 매 반복마다 할 일

1. `AGENTS.md` → `SPEC.md` → 이 파일 → `agents/C/TODO.md` → `agents/C/NOTES.md` 순서로 읽는다.
2. TODO에서 체크되지 않은 가장 위 항목 하나를 고른다.
3. 구현하고 `npm test`와 `npm run typecheck`를 통과시킨다.
4. 통과하면 TODO 항목을 `[x]`로 바꾸고 `AgentC` 브랜치에 커밋·푸시한다. 메시지: `[C] 한 줄 요약`.
5. 판단 이유나 막힌 점을 `agents/C/NOTES.md`에 한두 줄 덧붙인다.

## 수정 범위

- 수정 가능: `validators/`, `roadmap/`, `agents/C/`
- 읽기만: 나머지 전부
- `validators/index.ts`, `roadmap/index.ts`의 **함수 이름과 시그니처는 바꾸지 않는다.** 내부 구현은 자유롭게 다른 파일로 나눠도 된다.

## 규칙 (SPEC과 다르면 SPEC을 따른다)

### V1 원문 인용 일치 — `validateAnalysis`

- 정규화: 유니코드 NFKC, 모든 공백 제거, 문장부호·따옴표·괄호 제거, 영문 소문자화. 이력과 인용 모두 같은 방식으로 정규화한다.
- 정규화한 `evidence_quote`가 정규화한 이력의 **부분 문자열**이면 통과 → 배지 `원문 근거 일치`.
- 정규화 후 빈 문자열인 인용은 근거 없음으로 본다.
- `충족`·`부분충족`인데 인용이 `null`이거나 통과하지 못하면 한 단계 강등(`충족`→`부분충족`, `부분충족`→`누락`), 배지 `보완 필요`, `downgraded: true`, `original_verdict`에 원래 판정.
- `누락`은 강등하지 않고 배지 `보완 필요`.

### V2 요건 추적성·V3 자료 실재성 — `validatePlan`

- `requirement_id`가 `requirementIds`에 없으면 제거하고 `untraceable` 1 증가.
- `resource_id`가 카탈로그에 없으면 제거하고 `unknown_resource` 1 증가. 두 조건에 모두 걸리면 V2로만 센다.
- 통과한 항목에는 카탈로그 항목을 `resource`로 붙인다. 입력에 제목·URL 같은 다른 필드가 섞여 있어도 결과에 넣지 않는다.
- 입력 순서를 유지한다.

### 로드맵 — `buildRoadmap`

- 점수 = 유형 가중치(필수 3, 우대 1) × 판정 가중치(누락 2, 부분충족 1). 판정이 `충족`인 요건의 항목은 점수 0으로 맨 뒤에 둔다.
- 정렬: 점수 내림차순 → `requirement_id` 오름차순(숫자 기준, R2 < R10) → `item_id` 오름차순. 입력 순서와 무관하게 같은 결과가 나와야 한다.
- 배치: 학습 시간을 하나의 연속된 시간축으로 보고 정렬 순서대로 앞에서부터 채운다. 항목이 차지하는 구간 `[시작 시간, 끝 시간)`에서 `start_week = floor(시작 / 주당시간) + 1`, `end_week = floor((끝 - 0.0001) / 주당시간) + 1`.
- `end_week`가 남은 기간을 넘는 항목은 `over_deadline`으로 보낸다. 그 뒤 항목도 시간축은 계속 이어간다.
- 체크리스트: `scheduled` 항목마다 `{ item_id, text: proof_of_skill, requirement_text }`.
- 요건 문장을 찾을 수 없는 항목은 버리지 말고 `requirement_text: ""`로 두되, 테스트로 그런 경우를 기록한다.

## 테스트 원칙

- 함정 케이스를 반드시 넣는다: 이력에 없는 경험을 지어낸 인용, 이력 문장을 살짝 바꾼 인용, 공백·문장부호만 다른 인용(통과해야 함), JD에 없는 `requirement_id`, 카탈로그에 없는 `resource_id`.
- `data/golden/`에 정답표가 있으면 그 함정들을 테스트 픽스처로 쓴다. 없으면 `validators/__fixtures__/`에 직접 만든다.
- 결정론 테스트: 같은 입력을 두 번 넣으면 결과가 완전히 같고, 입력 배열 순서를 섞어도 같다.

## 완료 기준

- TODO 전부 체크, `npm test`·`npm run typecheck` 통과
- 함정 케이스가 모두 잡히고, 정상 인용은 공백·문장부호 차이에도 통과한다
