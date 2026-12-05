# NOTES — 에이전트 D

<!-- 에이전트가 매 반복마다 배운 점, 판단 이유, BLOCKED 항목을 한두 줄씩 덧붙인다. 모두 끝나면 맨 위에 DONE -->
- [catalog-lint] `CatalogSchema` 검증 외에 `resource_id` 중복, `https://` 접두사, 달력 유효성 및 미래 날짜(`checked_at`) 검사를 추가했고, 파일 미존재/JSON 오류 시에도 표 형식과 종료 코드 1로 반환하도록 구현.
