# TODO — 에이전트 C (위에서부터 하나씩)

- [x] `validators/normalize.ts`: 정규화 함수와 단위 테스트(전각·반각, 연속 공백, 줄바꿈, 따옴표 종류, 마침표·쉼표·괄호, 영문 대소문자)
- [x] V1 `validateAnalysis` 구현: 부분 문자열 검사, 한 단계 강등, 배지, `original_verdict`, `downgraded`
- [x] V1 함정 테스트: 지어낸 인용, 살짝 바꾼 인용, 다른 요건 문장을 붙인 인용은 강등 / 공백·문장부호만 다른 인용은 통과 / `null` 인용 처리 / 빈 인용 처리
- [x] V2·V3 `validatePlan` 구현: 제거와 건수 집계, 두 조건 동시 위반 시 V2로만 집계, `resource` 부착, 입력 순서 유지
- [x] V2·V3 테스트: JD에 없는 요건, 카탈로그에 없는 자료, 둘 다 위반, LLM이 제목·URL을 섞어 보낸 경우 결과에서 빠지는지
- [x] `roadmap/score.ts`: 점수 계산과 정렬 비교 함수(`requirement_id` 숫자 정렬 포함). 단위 테스트
- [x] `roadmap/index.ts`의 `buildRoadmap` 구현: 연속 시간축 배치, `start_week`·`end_week`, `over_deadline`, 체크리스트, `removed_total` 전달
- [x] 로드맵 테스트: 주당 시간보다 큰 항목이 여러 주에 걸침, 경계(정확히 주당 시간만큼), 기간 초과, 항목 0개, 동점 정렬
- [x] 결정론 테스트: 같은 입력 2회 동일, 입력 배열을 섞어도 동일
- [ ] 골든 테스트셋 연결: `data/golden/`이 있으면 각 세트의 함정이 모두 강등·제거되는지 확인하는 테스트 (없으면 건너뛰고 NOTES에 기록)
- [ ] 입력 방어: 주 0 이하·주당 시간 0 이하·음수 시간이면 명확한 Error. 테스트
- [ ] 정리: `validators/README.md`, `roadmap/README.md`에 규칙을 표로 정리 (발표 자료에 그대로 쓸 수 있게)
