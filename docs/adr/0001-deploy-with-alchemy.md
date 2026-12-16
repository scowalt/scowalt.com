# 1. Deploy with Alchemy

Date: 2026-12-16

## Status

Accepted

## Context

Cloudflare Workers Builds deployed the site with `wrangler deploy`. Wrangler kept the Worker's configuration in `wrangler.toml`, and the only preview was a Cloudflare-hosted one that this repository could not gate or clean up. Scott chose to move every static site that runs as a Cloudflare Worker to [Alchemy](https://alchemy.run), with deploy state in this repository's own R2 bucket.

## Decision

`alchemy.run.ts` declares an assets-only `Cloudflare.Worker` that serves `dist/`. Woodpecker deploys stage `prod` on every push to `main`, deploys stage `pr-<number>` for each pull request, and destroys that stage when the pull request closes. To deploy by hand, run `bun run build` first.

The deploy token never shares a step with the build. The `build` step installs packages and runs Astro without it. The `deploy`, `preview` and `destroy-preview` steps get the token. Each first deletes every `node_modules` the build step left, and reinstalls from `bun.lock` with `--ignore-scripts`. Only then does it run Alchemy. No package's install script runs while the token is present, and nothing the build wrote into `node_modules` can run with the token. A compromised Astro or Vite release therefore never sees the token, which can write every Worker in the account.

Alchemy keeps its state in the private R2 bucket `alchemy-state-scowalt-com`, which Mission Control OpenTofu owns. `alchemy/r2-state.ts` adapts the bucket to Alchemy's bucket-state interface through Bun's built-in S3 client. The Woodpecker secret `alchemy_deploy_token` is the only credential. It can write Workers scripts in the account and objects in this one bucket. Mission Control's `ops/alchemy-deploy/mint-tokens.ts` mints and rotates it.

Alchemy does not manage the zone routes `scowalt.com/*` and `www.scowalt.com/*`. They were attached in the Cloudflare dashboard, `wrangler.toml` never declared them, and `alchemy.run.ts` leaves `routes` and `domain` unset, so a deploy leaves them in place.

This is an exception to the dependency standard. The exception covers these development dependencies, each pinned to an exact version:

| Package | Version |
| --- | --- |
| `alchemy` | 2.0.0-beta.88 |
| `@alchemy.run/cloudflare` | 2.0.0-beta.88 |
| `effect` | 4.2.1 |
| `@effect/platform-bun` | 4.2.1 |
| `@effect/platform-node` | 4.2.1 |

They run only at deploy time. None of their code ships in the Worker, which serves static assets only. Renovate does not update them. Upgrade them by hand, at least seven days after a release.

## Consequences

- `wrangler.toml` is gone. The Worker's name, compatibility date, `workers.dev` setting and 404 handling live in `alchemy.run.ts`. The `wrangler` development dependency stays for the verify skill's local preview, which reads `.agents/skills/verify/wrangler.toml`.
- Alchemy adds the `nodejs_compat` and `new_module_registry` compatibility flags, three `alchemy:*` script tags and its own bundle. `alchemy.run.ts` turns Workers observability off, as it was before. None of these changes what an assets-only Worker serves.
- Alchemy 2 is in beta. `alchemy/r2-state.ts` imports `alchemy/State/BucketState`, which is not a documented interface and may change in an upgrade.
- `alchemy.run.ts` and `alchemy/` are excluded from `astro check` and the `alchemy/` folder from ESLint and Prettier, because they run under Bun and `alchemy/r2-state.ts` is copied unchanged from `scowalt/isclaudedownagain.com`.
- To roll back, check out the commit before this change and run `bunx wrangler@4.162.0 deploy` with a Workers Scripts Write token.
