# syntax=docker/dockerfile:1

# Builds the Fuelstride API workspace (TypeScript -> JavaScript) and its local workspace packages.
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/connectors/package.json packages/connectors/package.json
COPY packages/ai/package.json packages/ai/package.json
COPY design/package.json design/package.json
RUN npm ci

COPY tsconfig.json tsconfig.base.json ./
COPY apps/api apps/api
COPY packages packages
COPY design design
RUN npm run build -- --force

# Installs production dependencies only, keeping the workspace links npm needs for @fuelstride/*.
FROM node:22-alpine AS prod-deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/connectors/package.json packages/connectors/package.json
COPY packages/ai/package.json packages/ai/package.json
COPY design/package.json design/package.json
# npm may leave a package under its workspace (design does); the folder must exist either way.
RUN npm ci --omit=dev && mkdir -p design/node_modules

FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787

COPY --chown=node:node package.json ./package.json
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules

COPY --chown=node:node apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=node:node /app/apps/api/drizzle ./apps/api/drizzle

COPY --chown=node:node packages/core/package.json ./packages/core/package.json
COPY --from=build --chown=node:node /app/packages/core/dist ./packages/core/dist
COPY --chown=node:node packages/connectors/package.json ./packages/connectors/package.json
COPY --from=build --chown=node:node /app/packages/connectors/dist ./packages/connectors/dist
COPY --chown=node:node packages/ai/package.json ./packages/ai/package.json
COPY --from=build --chown=node:node /app/packages/ai/dist ./packages/ai/dist
COPY --chown=node:node design/package.json ./design/package.json
COPY --from=prod-deps --chown=node:node /app/design/node_modules ./design/node_modules
COPY --from=build --chown=node:node /app/design/dist ./design/dist

# The text of /privacy and /terms, read when the server starts.
COPY --chown=node:node docs/PRIVACY.md docs/TERMS.md ./docs/

USER node
EXPOSE 8787

HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT ?? 8787}/readyz`).then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "apps/api/dist/server.js"]
