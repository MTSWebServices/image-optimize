# syntax=docker/dockerfile:1
FROM node:26-alpine AS base

WORKDIR /app
COPY package*.json ./

FROM base AS development
RUN --mount=type=cache,target=/root/.npm,sharing=locked HUSKY=0 npm ci
COPY tsconfig*.json nest-cli.json ./
COPY ./src ./src

FROM development AS test
COPY vitest.config*.ts ./
COPY ./test ./test
RUN npm run test
RUN npm run test:e2e

FROM development AS build
RUN npm run build

FROM base AS production

ENV NODE_ENV=production
RUN --mount=type=cache,target=/root/.npm,sharing=locked npm ci --omit=dev --ignore-scripts
COPY --from=build /app/dist ./dist

RUN addgroup -g 1001 -S nodejs && adduser -S nestjs -G nodejs -u 1001

USER nestjs
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT:-3000}/health/live" || exit 1

CMD ["node", "dist/main.js"]
