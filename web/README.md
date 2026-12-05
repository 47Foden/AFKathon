# PathGuard 웹

저장소 루트에서 Node.js 22를 사용한다.

```sh
npm ci
VITE_API_MODE=mock npm run dev:web
```

Vite가 출력한 주소에서 **예시 공고·이력으로 체험하기** → **갭 분석 시작** → **학습 계획 받기** → **이 항목 로드맵에 추가** → **최종 로드맵 확인** 순서로 진행한다. Mock 모드는 `data/sample/`의 캐시를 사용하므로 서버나 API 키가 필요 없다. 전체 예시 선택과 일치하는 로드맵은 캐시에서 읽고, 일부 항목을 선택하면 공용 로드맵 함수가 해당 항목만 배치한다.

실제 API를 연결할 때는 서버 코드가 포함된 체크아웃에서 저장소 루트의 `npm run dev`로 Vite와 Express를 함께 시작한다. Vite는 기본적으로 `/api` 요청을 Express의 3001번 포트로 넘긴다.

```sh
npm test
npm run typecheck
npm run build
```
