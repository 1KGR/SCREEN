import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

let latestMonitorState = JSON.stringify({
  projectTitle: "MANDAPAM",
  draftLabel: "ON-SET LIVE",
  updatedAt: Date.now(),
  blocks: [],
  annotations: [],
  directorNotes: "",
  sketchDataUrl: "",
});

const liveMonitorPlugin = () => ({
  name: "dr-screenplay-live-monitor",
  configureServer(server: {
    middlewares: {
      use: (
        path: string,
        handler: (
          req: { method?: string; on: (ev: string, cb: (chunk: string) => void) => void },
          res: { setHeader: (k: string, v: string) => void; end: (s: string) => void }
        ) => void
      ) => void;
    };
  }) {
    server.middlewares.use("/api/monitor-state", (req, res) => {
      res.setHeader("Content-Type", "application/json");
      if (req.method === "POST") {
        let body = "";
        req.on("data", (chunk: string) => {
          body += chunk;
        });
        req.on("end", () => {
          if (body.trim()) latestMonitorState = body;
          res.end(JSON.stringify({ ok: true }));
        });
        return;
      }
      res.end(latestMonitorState);
    });
  },
});

export default defineConfig({
  plugins: [react(), liveMonitorPlugin()],
  server: {
    host: true,
    port: 5174,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://127.0.0.1:8000",
        ws: true,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 1050,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three") || id.includes("@react-three")) {
            return "three-vendor";
          }
          if (id.includes("node_modules/pdfjs-dist")) {
            return "pdf-vendor";
          }
          if (id.includes("node_modules/react") || id.includes("node_modules/react-dom")) {
            return "react-vendor";
          }
          if (id.includes("node_modules/lucide-react")) {
            return "icons-vendor";
          }
          if (id.includes("node_modules/i18next") || id.includes("node_modules/react-i18next")) {
            return "i18n-vendor";
          }
        },
      },
    },
  },
});
