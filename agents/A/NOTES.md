# NOTES — 에이전트 A

<!-- 에이전트가 매 반복마다 배운 점, 판단 이유, BLOCKED 항목을 한두 줄씩 덧붙인다. 모두 끝나면 맨 위에 DONE -->
- [1] `createApp(deps = {})`의 `deps` 필드를 선택적으로 두어 테스트별로 필요한 의존성만 주입할 수 있게 했다.
- [2] 현재 `data/catalog.json`과 `data/sample/*`가 아직 빈 상태이므로 파일이 없을 때도 서버가 기동되도록 `loadCatalog`/`loadSampleData`에 fallback을 두었다. 실제 LLM 연결은 다음 항목(`server/llm.ts`) 구현 후 `loadRealDeps`에 붙인다.
- [3] `server/llm.ts`에서 `GoogleGenAI` 인스턴스를 첫 호출 시 지연 생성하여 `LLM_API_KEY` 없이도 서버 기동 및 `sample: true` 테스트가 가능하게 했고, `Promise.race` + `AbortController`로 15초 타임아웃과 1회 재시도를 구현했다.
- [4] `buildAnalyzePrompt`에 원문 인용 그대로 복사, `누락` 시 `null`, JD 밖 회사 정보 금지, JSON 스키마 예시를 명시해 V1 검증과 Zod 파싱 실패율을 낮췄다.
