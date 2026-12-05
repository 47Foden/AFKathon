# 배포 가이드 (Cloud Run)

심사 로봇은 배포된 URL로 접속한다. 이 폴더와 루트의 `Dockerfile`로 **주소 하나에 화면과 `/api`를 함께** 올린다.

## 구조

- `npm run build` → `dist/` (화면)
- `deploy/serve.mjs` → `$PORT`(기본 8080)에서 `dist/`를 내보내고, `/api/*`는 내부 포트(3001)의 `server/index.ts`로 넘긴다.
- `server/` 코드는 고치지 않는다. 에이전트 A의 서버를 그대로 띄운다.
- `/healthz` → `ok` (배포 상태 확인용)

## 로컬에서 미리 확인

```bash
npm run build
PORT=8080 node deploy/serve.mjs
# 브라우저에서 http://localhost:8080 → 예시 버튼 → 갭 분석 → 학습 계획 → 로드맵
```

## Cloud Run 배포 (Cloud Shell에서, 설치 없이)

1. Gemini API 키를 만든 Google 계정으로 https://console.cloud.google.com 접속 → 오른쪽 위 Cloud Shell 아이콘
2. 프로젝트 선택 후 아래 실행

```bash
git clone https://github.com/47Foden/AFKathon.git && cd AFKathon
gcloud run deploy pathguard \
  --source . \
  --region asia-northeast3 \
  --allow-unauthenticated \
  --min-instances 1 \
  --set-env-vars LLM_MODEL=gemini-3.8-flash,LLM_API_KEY=여기에_키
```

- 처음 실행하면 필요한 API를 켤지 물어본다 → `y`
- Cloud Run은 프로젝트에 결제 계정이 연결돼 있어야 한다
- `--min-instances 1`: 심사 중 첫 접속이 느려지지 않게 한 대를 항상 켜 둔다 (대회가 끝나면 0으로 내리거나 서비스를 삭제할 것)
- 끝나면 `Service URL: https://pathguard-....run.app` 이 출력된다. 이 주소를 제출한다
- API 키는 콘솔의 환경변수에 남는다. 코드나 GitHub에는 절대 넣지 않는다

## 다시 배포 (main이 바뀐 뒤)

```bash
cd AFKathon && git pull && gcloud run deploy pathguard --source . --region asia-northeast3
```

## 비상용: 서버 없이 화면만 (mock 모드)

A의 서버가 늦어지면 예시 데이터만으로 심사 로봇 3단계를 통과하는 화면을 먼저 올릴 수 있다.

```bash
docker build --build-arg VITE_API_MODE=mock -t pathguard .
```

Cloud Run `--source` 배포에서는 `Dockerfile`의 `ARG VITE_API_MODE=real` 기본값을 `mock`으로 바꿔 배포한다. 이 경우 예시 버튼 플로우만 동작하고, 직접 입력한 JD 분석은 동작하지 않는다.

## 배포 후 확인

- `https://<주소>/healthz` → `ok`
- 예시 버튼 → 갭 분석 → 학습 계획 받기 → 로드맵 추가 → 최종 로드맵 확인이 끝까지 되는지 직접 눌러 본다
