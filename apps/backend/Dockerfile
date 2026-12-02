# Build stage
FROM node:24.23.0-bookworm-slim AS builder

WORKDIR /app

# Corepack is used to enable pnpm
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json ./apps/backend/

# Install dependencies
RUN pnpm install --filter backend...

# Copy source and build
COPY apps/backend ./apps/backend
RUN pnpm --filter backend build

# Production stage
FROM node:24.23.0-bookworm-slim AS production

RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json ./apps/backend/

# Install only production dependencies
RUN pnpm install --prod --filter backend...

# Copy built files from builder
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist

ENV NODE_ENV=production
RUN chown -R node:node /app

WORKDIR /app/apps/backend
USER node
EXPOSE 3000

CMD ["node", "dist/index.js"]
