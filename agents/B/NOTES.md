# NOTES — 에이전트 B

<!-- 에이전트가 매 반복마다 배운 점, 판단 이유, BLOCKED 항목을 한두 줄씩 덧붙인다. 모두 끝나면 맨 위에 DONE -->
- 3단계 상태(input -> analysis -> roadmap)를 갖춘 앱 뼈대 및 기본 렌더 스모크 테스트 구현 완료.
- data/sample/ 파일 부재로 schema/ 타입에 맞춘 임시 mock 데이터를 web/src/mocks/mockData.ts에 구축.
- web/src/api.ts에 analyze, plan, roadmap 함수, 15초 타임아웃, ApiError 처리 및 mock/real 모드 단위 테스트 구현 완료.
- 입력 검증과 예시 요청 플래그 확인
- 갭 분석 요건과 이력 근거 표시
- 보완 대상별 검증된 학습 자료 표시
- 로드맵 항목 선택과 세션 제거 건수 집계
- 선택한 항목으로 로드맵 요청
- 주차별 타임라인과 포트폴리오 체크리스트 표시
- 요청 로딩과 오류 재시도 연결
- 심사 버튼 5종과 캐시 복구 통합 테스트
