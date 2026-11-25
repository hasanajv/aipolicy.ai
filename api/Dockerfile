# syntax=docker/dockerfile:1
# Build from the project root so the admin panel can be included:
#   docker build -f api/Dockerfile -t aipolicy-api .
FROM node:22-bookworm-slim AS admin
WORKDIR /admin
COPY admin/package.json admin/package-lock.json ./
RUN npm ci
COPY admin/index.html admin/vite.config.js ./
COPY admin/src ./src
COPY admin/scripts ./scripts
RUN npm run build

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY api/package.json api/package-lock.json ./
RUN npm ci
COPY api/tsconfig.json ./
COPY api/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
ENV NODE_ENV=production
# Chromium prints the aipolicy Monthly PDF (weekly/render.ts); fonts for a readable fallback.
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-dejavu-core fonts-liberation && rm -rf /var/lib/apt/lists/*
ENV PDF_CHROMIUM_PATH=/usr/bin/chromium
ENV ADMIN_UI_DIR=/app/admin
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=admin /admin/dist ./admin
COPY api/migrations ./migrations
COPY api/news-sources.json api/hub-sources.json ./
COPY api/prompts ./prompts
COPY api/certs ./certs
COPY api/package.json ./
# The report form's question list (src/instrument.ts reads it when the server starts: without it nothing runs).
COPY api/instrument ./instrument
# Data loaded once on a new server (deploy/README.md, "First data load"): the Intelligence Hub research snapshot with its
# stored verification results and the original dataset (also registered in the Hub archive and read by the workbook
# export), and the Research Lab study files.
COPY api/data ./data
# Intelligence Hub storage (monthly archive, verification evidence). Mounted as a volume in docker-compose; owned by
# the unprivileged user so a new volume is writable.
RUN mkdir -p /app/storage && chown node:node /app/storage
ENV HUB_STORAGE_DIR=/app/storage
USER node
EXPOSE 8787
# The same image runs the worker: CMD ["node", "dist/worker.js"] (see docker-compose.yml)
CMD ["node", "dist/server.js"]
