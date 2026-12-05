import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// web/ 이 앱 루트. /api 요청은 Express 서버(3001)로 넘긴다.
// web 코드가 ../data/sample/*.json 을 import 할 수 있도록 상위 폴더 접근을 허용한다.
export default defineConfig({
  root: "web",
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:3001" },
    fs: { allow: [".."] },
  },
  build: { outDir: "../dist", emptyOutDir: true },
  test: {
    root: ".",
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["node_modules", "dist"],
  },
});
