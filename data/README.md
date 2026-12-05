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

## 현재 상태 (2026-12-05)

- `catalog.json`: 30개. 모든 링크가 열리는지 2026-12-05에 확인했다(24개는 페이지를 직접 열어 확인, 6개는 공식 사이트 검색 결과로 확인). 대부분 공식 문서라 유료 강의는 없다. **팀원이 한 번씩 눌러 보는 사람 검수를 거칠 것.**
- `sample/`: 임시본. 만든 방법과 교체 계획은 `sample/README.md`에 있다.
- `golden/`: 아직 없음.
