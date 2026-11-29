import express from "express";
import type { Response } from "express";
import cors from "cors";
import {
  getCurrentState,
  getInformerStatus,
  getResourceById,
  k8sEvents,
  startInformers,
} from "./informer";
import { buildDelta } from "./graph";
import { toPublicResourceDetail } from "./sanitize";
import { Delta, ResourceData } from "./types";
import "dotenv/config";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MAX_SSE_CLIENTS = Math.max(
  1,
  Number.parseInt(process.env.MAX_SSE_CLIENTS ?? "50", 10) || 50,
);

const configuredOrigins = (process.env.CORS_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOrigin: string[] | false =
  configuredOrigins.length > 0
    ? configuredOrigins
    : process.env.NODE_ENV === "production"
      ? false
      : ["http://localhost:5173", "http://127.0.0.1:5173"];

app.disable("x-powered-by");

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});

app.use(
  cors({
    origin: corsOrigin,
    methods: ["GET", "OPTIONS"],
  }),
);

const isEmptyDelta = (delta: Delta) =>
  delta.addedNodes.length === 0 &&
  delta.modifiedNodes.length === 0 &&
  delta.removedNodes.length === 0 &&
  delta.addedEdges.length === 0 &&
  delta.removedEdges.length === 0;

const sseClients = new Set<Response>();
let graphResources: ResourceData[] = [];
let pendingGraphFlush: NodeJS.Timeout | null = null;

const writeSseDelta = (client: Response, delta: Delta) => {
  if (!client.writableEnded) {
    client.write(`data: ${JSON.stringify(delta)}\n\n`);
  }
};

const flushGraphChanges = () => {
  pendingGraphFlush = null;
  const nextResources = getCurrentState();
  if (sseClients.size === 0) {
    graphResources = nextResources;
    return;
  }

  const delta = buildDelta(graphResources, nextResources);
  graphResources = nextResources;

  if (isEmptyDelta(delta)) {
    return;
  }

  sseClients.forEach((client) => writeSseDelta(client, delta));
};

const scheduleGraphFlush = () => {
  if (pendingGraphFlush) return;
  pendingGraphFlush = setTimeout(flushGraphChanges, 250);
};

k8sEvents.on("event", scheduleGraphFlush);

app.get("/events", (req, res) => {
  if (sseClients.size >= MAX_SSE_CLIENTS) {
    res.status(503).json({ error: "Too many active event streams" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  console.log("Client connected");
  const hadClients = sseClients.size > 0;
  sseClients.add(res);

  const currentResources = getCurrentState();
  if (!hadClients) {
    graphResources = currentResources;
  }
  writeSseDelta(res, buildDelta([], currentResources, { isSnapshot: true }));

  const heartbeatInterval = setInterval(() => {
    res.write(`: heartbeat\n\n`);
  }, 30000);

  req.on("close", () => {
    clearInterval(heartbeatInterval);
    sseClients.delete(res);
    console.log("Client disconnected");
  });
});

app.get("/healthz", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/readyz", (_req, res) => {
  const status = getInformerStatus();
  if (status.totalInformers === 0 || status.readyInformers > 0) {
    res.json({ status: "ready", ...status });
  } else {
    res.status(503).json({ status: "starting", ...status });
  }
});

// GET /api/resource/:id - Return allowlisted single resource details by id
// id format: "ResourceType:namespace/name" (e.g., "Pod:default/my-pod")
app.get("/api/resource/:id", (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  const { id } = req.params;
  if (id.length > 512) {
    res.status(400).json({ error: "Invalid resource id" });
    return;
  }

  const resource = getResourceById(id);

  if (resource) {
    res.json(toPublicResourceDetail(resource));
  } else {
    res.status(404).json({ error: "Resource not found" });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});

startInformers();
