# TODO — 에이전트 D (위에서부터 하나씩)

- [x] `eval/catalog-lint.ts`: `data/catalog.json`을 `CatalogSchema`로 검사 + `resource_id` 중복, URL이 `https://`로 시작, `checked_at`이 미래 날짜가 아닌지, 태그별 자료 수 집계. 결과를 표로 출력, 문제 있으면 종료 코드 1. 픽스처로 테스트
- [x] `eval/metrics.ts`: 지표 계산 순수 함수 4개(누락 탐지율, 근거 없는 항목 수, 실재하지 않는 자료 수, 함정 적발률). 픽스처로 단위 테스트
- [x] `eval/README.md`: ChatGPT 결과를 사람이 정리하는 JSON 형식과 작성 예시, 측정 절차(같은 입력, 같은 날, 결과 원문 보관)
- [ ] `eval/chatgpt-prompt.md`: 공정한 비교용 프롬프트. "지어내지 말고 JD 근거로 커리큘럼을 만들어 달라, 각 항목에 근거 JD 문장과 자료 링크를 달아 달라"를 포함하고, 골든 `input.json`을 붙여 넣는 자리 표시
- [ ] `eval/collect.ts`: 실행 중인 서버(`http://localhost:3001`)에 골든 세트마다 analyze → 누락·부분충족 요건 전부 plan을 호출해 `eval/outputs/pathguard/<세트>.json` 저장. 서버가 없으면 안내 후 종료 코드 0
- [ ] `eval/trap-check.ts`: 골든 `traps`로 가짜 LLM 출력(해당 요건을 `충족` + `fake_quote`)을 만들어 `validateAnalysis`에 넣고 강등 여부를 집계하는 함수. 지금은 stub이라 0%가 나와도 정상이며, 테스트는 함수가 결과를 올바르게 **집계**하는지만 검사
- [ ] `eval/run-golden.ts`: 세트마다 PathGuard·ChatGPT 결과를 읽어 지표 계산, 결과 파일이 없으면 해당 칸 "측정 전"
- [ ] `eval/report.ts`: `eval/report.md` 생성. 지표 × (PathGuard, ChatGPT) 비교표, 세트별 상세, 측정 일시. 발표 슬라이드에 바로 붙일 수 있게 간결하게
- [ ] `eval/field-test.md`: 현장 참가자 3~5명 측정 양식(참가자, 도구, 시작·완료 시각, 로드맵 완성 여부, 한 줄 소감)과 진행 순서
- [ ] 정리: 엣지 케이스 테스트(빈 결과, 요건 0개, 키워드 대소문자·공백 차이), `eval/README.md`에 명령어 한눈에 보기
