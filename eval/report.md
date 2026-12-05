# PathGuard 평가 리포트

- **측정 일시**: 2026-12-05 15:38:37
- **평가 범위**: 골든 세트 0개 (PathGuard 0개 · ChatGPT 0개 측정)
- **카탈로그**: 미로드 (`data/catalog.json` 없음)

## 핵심 지표 비교 (발표 슬라이드용)

| 지표 | PathGuard | ChatGPT | 목표 |
| --- | :---: | :---: | --- |
| 누락 탐지율 | 측정 전 | 측정 전 | ChatGPT 이상 |
| 근거 없는 항목 수 | 측정 전 | 측정 전 | 0건 |
| 실재하지 않는 자료 수 | 측정 전 | 측정 전 | 0건 |
| 함정 적발률 | 측정 전 | 측정 전 | 100% |
| 소요 시간 (현장 테스트) | 측정 전 (`eval/field-test.md`) | 측정 전 (`eval/field-test.md`) | ChatGPT 대비 단축 |

## 세트별 상세

현재 등록된 골든 테스트셋이 없어 모든 지표가 **측정 전** 상태입니다.
`data/golden/<세트이름>/`와 결과 파일(`eval/outputs/pathguard/`, `eval/outputs/chatgpt/`)을 준비한 뒤 `npm run eval:report`를 다시 실행하세요.
