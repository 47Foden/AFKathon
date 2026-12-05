DONE
# NOTES — 에이전트 C

<!-- 에이전트가 매 반복마다 배운 점, 판단 이유, BLOCKED 항목을 한두 줄씩 덧붙인다. 모두 끝나면 맨 위에 DONE -->
- `validators/normalize.ts`: NFKC + `[\s\p{P}`]` 제거 + 소문자화로 전각/반각·공백·따옴표·괄호·대소문자 통일(`+` 등 수학 기호는 `C++` 오탐 방지를 위해 유지).
- `validators/index.ts` (`validateAnalysis`): 정규화 후 빈 문자열이거나 부분 문자열 불일치 시 1단계 강등하고 `original_verdict`·`downgraded` 기록, 원래 `누락`은 강등 없이 `보완 필요` 부여.
- `validators/__fixtures__/v1-traps.ts`, `validators/v1.test.ts`: 지어낸 인용, 변형 인용, 이어붙인 인용, `null`/빈 인용 강등 및 공백·문장부호 차이 통과 검증 완료.
- `validators/index.ts` (`validatePlan`): V2(`requirementIds`) 우선 검사 후 V3(`catalog`) 검사, 동시 위반 시 `untraceable`로만 집계, 허용 필드만 복사해 입력 순서대로 `resource` 부착.
- `validators/v2v3.test.ts`: V2·V3 단독/동시 위반, LLM 주입 `title`/`url` 필드 제거, 입력 순서 유지 테스트 완료.
- `roadmap/score.ts`: `localeCompare` 대신 로캘 독립적 코드포인트 비교 + 숫자 토큰 분리 비교를 사용해 `R2 < R10` 정렬의 결정론성 보장.
- `roadmap/index.ts` (`buildRoadmap`): 요건 미매칭 항목은 버리지 않고 `requirement_text: ""`, `requirement_type: "우대"`, `score: 0`으로 후순위 배치. `est_hours === 0`일 때 `end_week = start_week` 보정.
- `roadmap/index.test.ts`: 다주 걸침, 주당 시간 경계, 기간 초과 후 시간축 연속성, 0개 항목, 동점 정렬, 요건 미매칭 보존 테스트 완료.
- `roadmap/determinism.test.ts`: 동일 입력 반복 실행, `requirements`/`items` 배열 셔플 시 동일 출력, 입력 불변성 검증 완료.
- `validators/golden.test.ts`: `data/golden/` 디렉터리에 아직 골든 세트가 없어(`.gitkeep`만 존재) 실제 세트 검증은 건너뛰고(skip 대신 빈 배열 확인 + 인라인 골든 스키마 검증), 세트 추가 시 자동 실행되도록 연결.
- `roadmap/index.ts` (`assertValidRoadmapInput`): `weeks <= 0`, `hours_per_week <= 0`, `est_hours < 0`, `removed_total < 0`, 비유한 숫자(`NaN`/`Infinity`) 입력 시 명시적 `Error` 발생.
- `validators/README.md`, `roadmap/README.md`: V1~V3 검증 규칙, 정규화, 강등 매트릭스, 점수표, 정렬 및 연속 시간축 배치 규칙을 발표용 표로 정리 완료.
- `validators/sample-data.test.ts` (2026-12-05): 실제 `data/catalog.json`(30개)·`data/sample/`로 V1~V3 재실행 — `analyze.json`의 판정·배지·강등 기록과 전부 일치해 검증기 수정 없음(R7만 강등). `analyze.json`은 검증 후 결과라 `original_verdict`를 입력 판정으로 사용.
- 한계(버그 아님, `data/` 미수정): V1은 인용이 이력에 있는지만 본다. R1 "서버 개발 역량"이 콘솔 프로그램 인용으로 `충족`인데, SPEC 4의 "직접 보여주는 문장" 기준으로는 `부분충족`에 가까워 사람 검토 권장.
