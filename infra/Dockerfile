# TimeLAB images (D1-M1-03). Build from the repository root:
#   docker build -f infra/Dockerfile --target app   -t timelab-app .
#   docker build -f infra/Dockerfile --target tools -t timelab-tools .
# app:   the Next.js server only (standalone output), non-root, read-only friendly.
# tools: migrations, the base seed and the server commands (pnpm direction …), non-root.
# Base images are pinned by digest; Dependabot proposes updates.

ARG NODE_IMAGE=node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498

# ── Dependencies and build ───────────────────────────────────────────
FROM ${NODE_IMAGE} AS build
WORKDIR /src
ENV NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
# openssl lets Prisma pick its OpenSSL 3 engine.
RUN apk add --no-cache openssl && corepack enable
# Manifests first, so the install layer is reused when only source changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
COPY packages/db/package.json packages/db/
COPY packages/i18n/package.json packages/i18n/
COPY packages/rules/package.json packages/rules/
COPY packages/security/package.json packages/security/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm db:generate && pnpm build \
 # Next bundles the Prisma client but not its engine: keep the engine at a fixed path.
 && cp node_modules/.pnpm/@prisma+client@*/node_modules/.prisma/client/libquery_engine-*.so.node \
       /src/query-engine.so.node

# ── Server commands: migrate, seed, direction ────────────────────────
# Runs prisma and tsx straight from node_modules/.bin (no package manager at run time, which
# would want to write to the read-only filesystem). Examples:
#   docker compose run --rm migrate                                  migrations, rights, seed
#   docker compose run --rm migrate tsx scripts/direction.ts status  server commands
FROM ${NODE_IMAGE} AS tools
ENV NODE_ENV=production CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1 \
    PATH=/app/packages/db/node_modules/.bin:$PATH
RUN apk add --no-cache openssl
# The base image's npm, npx, corepack and yarn are not used at run time: removed, so they
# can be neither exploited nor flagged by the image scan.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
      /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
COPY --from=build --chown=root:root /src /app
# Only the source and node_modules are needed here, not the web build.
RUN rm -rf /app/apps/web/.next /app/query-engine.so.node
WORKDIR /app/packages/db
USER node
CMD ["prisma", "migrate", "deploy"]

# ── The web server ───────────────────────────────────────────────────
FROM ${NODE_IMAGE} AS app
WORKDIR /app
# The base image's npm, npx, corepack and yarn are not used at run time: removed, so they
# can be neither exploited nor flagged by the image scan.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
      /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 \
    PRISMA_QUERY_ENGINE_LIBRARY=/app/query-engine.so.node
# Owned by root, run as node: the app cannot change its own code.
COPY --from=build --chown=root:root /src/apps/web/.next/standalone ./
COPY --from=build --chown=root:root /src/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=root:root /src/apps/web/public ./apps/web/public
COPY --from=build --chown=root:root /src/query-engine.so.node ./query-engine.so.node
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "apps/web/server.js"]
