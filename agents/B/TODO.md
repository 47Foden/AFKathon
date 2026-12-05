# TODO — 에이전트 B (위에서부터 하나씩)

- [x] `web/index.html`, `web/src/main.tsx`, `web/src/App.tsx`: 3단계 상태(`input` → `analysis` → `roadmap`)를 가진 앱 뼈대. 렌더 스모크 테스트
- [x] `web/src/api.ts`: `analyze`, `plan`, `roadmap` 세 함수. `mock` 모드는 `data/sample/analyze.json`, `plan.json`, `roadmap.json` 사용, `real` 모드는 fetch. 15초 타임아웃과 `ApiError` 처리. 두 모드 단위 테스트(`fetch`는 가짜로)
- [x] 입력 화면: JD 입력란 1~3개(추가·삭제), 이력, 남은 기간(주), 주당 학습 시간. [예시 공고·이력으로 체험하기](`btn-load-sample`)는 `data/sample/input.json`으로 채우고 sample 플래그 설정. [갭 분석 시작](`btn-analyze`)은 빈 입력이면 비활성. 이력 비저장 고지 문구
- [x] 분석 화면: 요건마다 카드. 왼쪽에 JD 요건 문장과 `필수`/`우대`, 오른쪽에 `evidence_quote`. 신호등(충족·부분충족·누락)과 배지 2종. `downgraded`면 "원래 판정: X → 강등" 표시
- [x] 누락·부분충족 카드에만 [학습 계획 받기](`btn-plan-{requirement_id}`). 누르면 제안 목록 표시: 근거 요건, 자료 제목·유형·링크(`resource`에서), 완료 증빙, 예상 시간, `why`, 검증기가 제거한 건수(`removed`)
- [x] 제안마다 [이 항목 로드맵에 추가](`btn-add-{item_id}`). 추가된 항목은 "추가됨"으로 바뀌고 다시 누를 수 없음. 세션 동안 `removed` 합계를 누적
- [x] [최종 로드맵 확인](`btn-roadmap`): 추가 항목이 1개 이상일 때 활성. `RoadmapRequest`를 만들어 호출
- [ ] 로드맵 화면: 주차별 타임라인(`start_week`~`end_week`), 항목마다 근거 JD 요건, 기간 초과 항목 별도 영역, 포트폴리오 체크리스트, "검증기가 제거한 항목 N개"
- [ ] 로딩·오류 상태: 요청 중 버튼 비활성과 로딩 표시, `ApiError`면 한국어 안내와 [다시 시도]. 예시 플로우에서는 오류가 나도 캐시로 대체
- [ ] 로봇 플로우 통합 테스트: 버튼 5종을 순서대로 눌러 로드맵까지 도달. `data-testid` 중복이 없는지도 검사
- [ ] 고정 요소 점검 테스트: 버튼 라벨 5종, 판정 3종, 배지 2종 문구가 `AGENTS.md`와 글자까지 일치
- [ ] 정리: 반응형(폭 360px에서도 깨지지 않게), 접근성(버튼에 텍스트, 링크는 새 탭 + `rel="noopener"`), `web/README.md`에 실행 방법
