# AGENTS.md — PathGuard 공용 규칙 (모든 에이전트 필독)

## 프로젝트 한 줄

PathGuard는 채용공고(JD)와 내 이력을 대조해 부족한 역량을 찾고, 팀이 검수한 자료 카탈로그 안에서만 주차별 학습 로드맵을 만드는 웹앱이다. **LLM은 분석과 설명만 맡고, 참·거짓 판단은 코드가 한다.** 상세 요구사항은 `SPEC.md`에 있다. 이 파일과 `SPEC.md`가 다르면 `SPEC.md`를 따른다.

## 실행 환경의 전제

- 실행 중에는 사람이 개입할 수 없다. **질문하거나 승인을 기다리지 말고** 스스로 판단해서 끝까지 진행한다.
- 판단이 갈리면 `SPEC.md`에 가장 가까운 쪽을 고르고, 이유를 자기 `NOTES.md`에 한 줄 적는다.
- 네 에이전트(A~D)가 서로 다른 노트북에서 동시에 일한다. 서로의 결과는 실행이 끝난 뒤 사람이 합친다. 그때까지 다른 에이전트의 코드는 `0단계 stub` 상태라고 가정한다.

## 기술 스택 (0단계 확정, 변경 금지)

- TypeScript, Node 22, `"type": "module"`
- `web/`: Vite + React
- `server/`: Express (포트 3001), `tsx`로 실행
- 테스트: Vitest (`npm test`), 타입 검사: `npm run typecheck`
- 런타임 스키마 검증: zod (`schema/zod.ts`)
- 의존성은 0단계에서 모두 설치되어 있다. **새 패키지를 설치하지 않는다.** 꼭 필요하면 `NOTES.md`에 적고 있는 것으로 대안을 찾는다.

## 폴더와 소유자

| 경로 | 소유 | 다른 에이전트 |
| --- | --- | --- |
| `schema/` | 0단계 고정 | 읽기만 |
| `data/sample/` (예시 입력·캐시 응답) | 0단계 고정 | 읽기만 |
| `data/catalog.json`, `data/golden/` | 사람이 작성 | 읽기만 |
| `server/` | A | 수정 금지 |
| `web/` | B | 수정 금지 |
| `validators/`, `roadmap/` | C | 수정 금지 (import만 허용) |
| `eval/` | D | 수정 금지 |
| `agents/<X>/` | 각 에이전트 | 남의 폴더 수정 금지 |
| 루트 파일 (`package.json`, lock 파일, `tsconfig.json`, `vite.config.ts`, `SPEC.md`, `AGENTS.md`) | 0단계 고정 | 수정 금지 |

## 고정 인터페이스 (시그니처 변경 금지)

타입은 모두 `schema/types.ts`, API 요청·응답은 `schema/api.ts`에 있다.

- `validators/index.ts`
  - `validateAnalysis(output: AnalysisOutput, resumeText: string): ValidatedAnalysis` — V1 원문 인용 일치
  - `validatePlan(items: PlanItem[], requirementIds: string[], catalog: CatalogItem[]): ValidatedPlan` — V2 요건 추적성, V3 자료 실재성
- `roadmap/index.ts`
  - `buildRoadmap(input: RoadmapInput): Roadmap` — 규칙 기반, 같은 입력이면 같은 결과
- 서버 API (서버는 이력을 저장하지 않는다)
  - `POST /api/analyze` : `AnalyzeRequest` → `AnalyzeResponse`
  - `POST /api/plan` : `PlanRequest` → `PlanResponse`
  - `POST /api/roadmap` : `RoadmapRequest` → `RoadmapResponse`
  - 오류: `ApiError` 형식

0단계에서 `validators/index.ts`와 `roadmap/index.ts`에는 통과만 시키는 stub이 들어 있다. A와 B는 이 시그니처만 믿고 개발하고, C가 구현을 채운다.

## 골든 테스트셋 형식 (사람이 작성, 읽기만)

`data/golden/<세트이름>/` 폴더마다 두 파일이 있다.

- `input.json`: `SampleInput` 형식 (JD, 이력, 기간, 주당 시간)
- `answer.json`:

```json
{
  "missing": ["클라우드 배포"],
  "partial": ["Spring 실무"],
  "traps": [
    { "requirement_text": "Spring 기반 실무 경험", "fake_quote": "Spring으로 실서비스를 운영했다" }
  ]
}
```

`missing`·`partial`은 심어 둔 역량 키워드, `traps`는 이력에 없는 경험을 지어낸 인용(검증기가 반드시 강등해야 함)이다.

## 화면 고정 요소 (심사 로봇이 누르는 버튼)

| 라벨 | `data-testid` |
| --- | --- |
| 예시 공고·이력으로 체험하기 | `btn-load-sample` |
| 갭 분석 시작 | `btn-analyze` |
| 학습 계획 받기 | `btn-plan-{requirement_id}` |
| 이 항목 로드맵에 추가 | `btn-add-{item_id}` |
| 최종 로드맵 확인 | `btn-roadmap` |

판정은 `충족`·`부분충족`·`누락` 3종, 배지는 `원문 근거 일치`·`보완 필요` 2종이다.

## 공통 작업 규칙

1. 한 번에 TODO 항목 **하나만** 처리한다.
2. 항목을 끝내면 `npm test`와 `npm run typecheck`가 통과해야 한다. 통과하지 않으면 체크하지 않는다.
3. 테스트를 지우거나 `skip`해서 통과시키지 않는다.
4. 자기 브랜치(`AgentA`, `AgentB`, `AgentC`, `AgentD`)에만 커밋하고 푸시한다. main에 병합하거나 다른 브랜치를 건드리지 않는다.
5. 커밋 메시지: `[A] 한 줄 요약` 형식.
6. 한 항목에서 3번 시도해도 막히면 `NOTES.md`에 `BLOCKED: 항목 — 이유`를 적고 다음 항목으로 넘어간다.
7. 비밀값(API 키)을 코드나 로그에 쓰지 않는다. 키는 환경변수 `LLM_API_KEY`로만 읽는다.
8. 이력 원문을 로그·파일에 남기지 않는다.
9. 자료의 제목·URL은 **카탈로그에서만** 가져온다. 어떤 코드도 자료 정보를 지어내지 않는다.
10. TODO가 모두 끝나면 테스트 보강과 정리를 하고, 더 할 일이 없으면 자기 `NOTES.md` 맨 위에 `DONE`을 적고 멈춘다.
