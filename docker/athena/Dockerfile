# Development image for the Athena API, worker, cron, migration and studio services.
# Build context is the repository root (see docker-compose-dev.yml).

FROM node:22-alpine AS base
WORKDIR /usr/src/app
ENV HUSKY=0 \
    CI=true
RUN npm install -g pnpm@12.29.0

FROM base AS development
RUN apk add --no-cache curl

# 1. Manifests only, so this layer (and the install below) is cached until dependencies change.
#    pnpm needs every workspace manifest, because pnpm-lock.yaml covers the whole monorepo.
COPY .npmrc package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/athena/package.json apps/athena/package.json
COPY apps/hermes/package.json apps/hermes/package.json
COPY packages/daedalus/package.json packages/daedalus/package.json
COPY packages/eslint-config/package.json packages/eslint-config/package.json
COPY packages/hephaestus/package.json packages/hephaestus/package.json
COPY packages/iris/package.json packages/iris/package.json
COPY packages/nike/package.json packages/nike/package.json
COPY packages/prettier-config/package.json packages/prettier-config/package.json
COPY packages/themis/package.json packages/themis/package.json
COPY packages/typescript-config/package.json packages/typescript-config/package.json
RUN pnpm install --frozen-lockfile

# 2. Sources. In docker-compose-dev.yml the repository is bind-mounted over this for live reload.
COPY apps/athena apps/athena
COPY packages/daedalus packages/daedalus
COPY packages/eslint-config packages/eslint-config
# The UI kit's components and theme, which the API bundles into custom tools' runtime and styles.
COPY packages/iris packages/iris
COPY packages/prettier-config packages/prettier-config
COPY packages/themis packages/themis
COPY packages/typescript-config packages/typescript-config

EXPOSE 3000
CMD ["pnpm", "--filter", "@studio/athena", "dev"]