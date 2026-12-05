# data/ — 0단계에 사람이 채우는 폴더

에이전트는 이 폴더를 **읽기만** 한다. 모든 파일은 실행 전에 main에 올라와 있어야 한다.

| 파일 | 담당 | 형식 |
| --- | --- | --- |
| `sample/input.json` | B | `SampleInput` (`schema/api.ts`) — 백엔드 신입 JD 2개, 이력, 24주, 주당 10시간 |
| `sample/analyze.json` | B | `AnalyzeResponse`, `source: "cache"` |
| `sample/plan.json` | B | `{ "R2": PlanResponse, ... }` — 누락·부분충족 요건마다 하나, `item_id`는 `R2-1` 형식 |
| `sample/roadmap.json` | B | `RoadmapResponse` — plan.json 항목을 모두 추가했을 때 |
| `catalog.json` | C·D | `CatalogItem[]` 30개 이상 (`schema/types.ts`). 링크는 사람이 직접 열어 보고 `checked_at`에 날짜 기록 |
| `golden/<세트>/input.json` | C | `SampleInput` |
| `golden/<세트>/answer.json` | C | `{ missing, partial, traps }` — 형식은 `AGENTS.md` 참고 |

올리기 전에 `npm run typecheck`가 통과하는지 확인한다.
