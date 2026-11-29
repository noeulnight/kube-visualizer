# Kube Visualizer

Interactive Kubernetes resource graph for exploring live cluster topology.

![Kube Visualizer preview](docs/preview.png)

Kube Visualizer streams Kubernetes resources from a Node.js backend and renders them in a React + D3 force-directed graph. It is built for quickly inspecting how namespaces, nodes, workloads, pods, services, ingresses, secrets, config maps, endpoint slices, and volumes relate to each other.

## Features

- Live cluster updates through Server-Sent Events
- D3 force-directed graph with zoom, pan, node drag, hover details, and click details
- Relationship edges for ownership, namespace containment, service selection, ingress routing, node hosting, pod config references, endpoint slices, and PVC/PV binding
- Resource and edge type filters
- Resource search and detail panel
- Mobile-friendly controls with a compact bottom filter panel
- Kubernetes icon set for graph nodes and resource details

## Workspace

```text
apps/backend     Kubernetes API watcher and SSE server
apps/visualizer  React, Vite, Tailwind, and D3 frontend
```

## Requirements

- Node.js with pnpm
- Access to a Kubernetes cluster through one of:
  - `KUBECONFIG`
  - in-cluster service account configuration
  - default local kubeconfig

## Install

```bash
pnpm install
```

## Development

Run the backend:

```bash
pnpm --filter backend dev
```

Run the visualizer:

```bash
pnpm --filter visualizer dev
```

By default, the frontend calls the backend through the current origin using `/events` and `/api/*`. For split local development, set `VITE_API_URL` when needed:

```bash
VITE_API_URL=http://localhost:3000 pnpm --filter visualizer dev
```

## Build

```bash
pnpm build
```

Or build each app:

```bash
pnpm --filter backend build
pnpm --filter visualizer build
```

## Verification

```bash
pnpm --filter backend build
pnpm --filter visualizer lint
pnpm --filter visualizer build
pnpm audit --audit-level low
```

The root `pnpm test` script is currently a placeholder and exits with an error.

## Backend API

- `GET /events` streams graph deltas as SSE (capped by `MAX_SSE_CLIENTS`, default `50`).
- `GET /api/resource/:id` returns an allowlisted public detail view for one resource by encoded graph id, for example `Pod:default/nginx` or `Namespace:/default` (no Secret payloads, container args/command/env values, annotations, `managedFields`, or internal node/pod IPs).

Backend environment variables:

- `CORS_ORIGIN`: comma-separated allowed CORS origins (defaults to localhost Vite origins in development and disabled in `NODE_ENV=production`).
- `MAX_SSE_CLIENTS`: maximum concurrent SSE connections on `/events` (default `50`).
- `WATCH_SECRETS`: set to `false` to disable watching `Secret` resources when running without `secrets` RBAC permissions.

The backend suppresses empty graph deltas and sends heartbeat comments periodically to keep the SSE connection alive.

## Notes

The graph only creates relationship edges when both endpoint resources exist in the current backend state. This avoids dangling edges while still allowing secrets, config maps, endpoint slices, and node-hosted pods to attach as soon as the server has both sides.
