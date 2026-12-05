# PathGuard 배포 이미지 (Cloud Run 등). 주소 하나로 화면과 /api 를 함께 제공한다.
# 빌드:  docker build -t pathguard .
# mock 모드(서버 없이 예시 데이터만): docker build --build-arg VITE_API_MODE=mock -t pathguard .
FROM node:22-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
ARG VITE_API_MODE=real
ENV VITE_API_MODE=${VITE_API_MODE}
RUN npm run build

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080
CMD ["node", "deploy/serve.mjs"]
