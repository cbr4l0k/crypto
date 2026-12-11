FROM oven/bun:1 AS base

WORKDIR /app

FROM base AS runtime

ENV NODE_ENV=production

COPY package.json bun.lock tsconfig.json ./
COPY apps/server/package.json ./apps/server/package.json
COPY apps/miniapp/package.json ./apps/miniapp/package.json
COPY apps/monitor/package.json ./apps/monitor/package.json
COPY packages/bbs/package.json ./packages/bbs/package.json
COPY packages/protocol/package.json ./packages/protocol/package.json
RUN bun install --frozen-lockfile --production

COPY packages/bbs/src ./packages/bbs/src
COPY packages/protocol/src ./packages/protocol/src
COPY apps/server/src ./apps/server/src
COPY apps/miniapp ./apps/miniapp
COPY apps/monitor ./apps/monitor

# /app/data must exist in the image and be owned by bun (uid 1000) before USER is
# set. Compose mounts the bbs_data named volume here, and Docker initialises a new
# volume from the image directory's ownership and mode -- so the volume comes up as
# 1000:1000 and needs no chown on the host. Do not turn this back into a bind mount.
RUN mkdir -p /app/data && chown -R bun:bun /app
USER bun

EXPOSE 3000

CMD ["bun", "run", "apps/server/src/index.ts"]
