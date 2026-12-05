# PathGuard 웹

## 채점 에이전트 실행

저장소 루트에서 Node.js 22를 사용한다.

```sh
npm ci
VITE_API_MODE=mock npm run dev:web
```

Vite가 출력한 주소를 연다. Mock 모드에서는 채용 공고 2개, 예시 이력, 기간 24주, 주당 10시간이 미리 채워진다. 서버나 API 키 없이 아래 버튼만 순서대로 누르면 된다.

1. **갭 분석 시작** (`btn-analyze`)
2. 첫 번째 **학습 계획 받기** (`btn-plan-*`)
3. 첫 번째 **이 항목 로드맵에 추가** (`btn-add-*`)
4. **최종 로드맵 확인** (`btn-roadmap`)

완료 화면의 **주차별 타임라인**에 선택한 학습 항목이 표시된다. 기존 다섯 버튼 시나리오를 실행하려면 첫 단계 전에 **예시 공고·이력으로 체험하기** (`btn-load-sample`)를 누르면 된다.

Mock 모드는 `data/sample/`의 캐시를 사용한다. 전체 예시 선택과 일치하는 로드맵은 캐시에서 읽고, 일부 항목을 선택하면 공용 로드맵 함수가 해당 항목만 배치한다.

## 실제 API 실행과 검증

실제 API를 연결할 때는 서버 코드가 포함된 체크아웃에서 저장소 루트의 `npm run dev`로 Vite와 Express를 함께 시작한다. Vite는 기본적으로 `/api` 요청을 Express의 3001번 포트로 넘긴다.

```sh
npm test
npm run typecheck
npm run build
```
