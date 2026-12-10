# BBS Pass — Live `@me/bbs` Telegram Bot & Mini App

A live proof-of-concept for the `@me/bbs` BLS12-381 BBS+ selective-disclosure signature library (`packages/bbs`), running as a Telegram Bot + Telegram Mini App.

## Workspace Layout

- `packages/bbs` (`@me/bbs`): Pure JS/TS BBS+ signatures & zero-knowledge proofs over BLS12-381 (browser + Bun compatible).
- `packages/protocol` (`@me/protocol`): Shared credential schema (`bbs-pass/v1`), canonical message/header/`ph` codecs, QR encoders/decoders, runtime validators, client-side `present()` / `verifyPresentation()`, and typed API client.
- `apps/server` (`@me/server`): Single Bun process serving the Mini App (`Bun.serve()` HTML import), REST API, `bun:sqlite` persistence, and Telegram Bot (`polling` or `webhook`).
- `apps/miniapp` (`@me/miniapp`): Telegram Mini App frontend (owned by the dedicated Opus 5.5 frontend thread).

## Quick Start

1. Install workspace dependencies:
   ```bash
   bun install
   ```

2. Copy `.env.example` to `.env` and fill in your values:
   - Create a bot with `@BotFather` (`/newbot`) and set `BOT_TOKEN` & `BOT_USERNAME`.
   - Generate an issuer seed: `openssl rand -hex 32` -> `ISSUER_SEED`.
   - For a live Telegram Mini App, expose port 3000 over HTTPS (e.g. `cloudflared tunnel --url http://localhost:3000`), set `PUBLIC_URL`, and register the Mini App short name with `@BotFather` (`/newapp`).
   - For local browser testing without Telegram, set `BOT_MODE=disabled` and `DEV_AUTH=1`.

3. Run the server:
   ```bash
   bun run dev
   ```

4. Run checks:
   ```bash
   bun test
   bun run typecheck
   ```
