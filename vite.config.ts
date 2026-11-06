import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// P013 取舍台：本地静态构建，不引入后端；开发服务器只绑定回环地址。
export default defineConfig({
  build: {
    outDir: "dist",
  },
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
});
