FROM node:24.24.0-bookworm-slim AS dependencies
WORKDIR /workspace
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

FROM dependencies AS build
ENV NEXT_TELEMETRY_DISABLED=1
COPY tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages
RUN pnpm run build
RUN pnpm --filter @switchqr/api deploy --prod --offline /runtime/api

FROM node:24.24.0-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=3000 PUBLIC_DIR=/app/public
WORKDIR /app
COPY --from=build /workspace/apps/web/out ./public
COPY --from=build /runtime/api/package.json ./package.json
COPY --from=build /runtime/api/node_modules ./node_modules
EXPOSE 3000

FROM runtime AS demo
RUN mkdir -p /app/data && chown node:node /app/data
COPY --from=build /workspace/apps/api/dist/demo ./dist
USER node
CMD ["node", "dist/main.demo.js"]

FROM runtime AS hosted
COPY --from=build /workspace/apps/api/dist/hosted ./dist
USER node
CMD ["node", "dist/main.hosted.js"]
