# Deployment

## GitHub Actions validates; Woodpecker deploys

```text
Pull request → GitHub Actions checks + Woodpecker preview (pr-<n>)
                         ↓
                protected merge to main
                         ↓
       Woodpecker → Alchemy stage prod → scowalt-com Worker
```

`scowalt-com` is an assets-only Worker. `alchemy.run.ts` declares no script and no
`run_worker_first`, so Cloudflare answers every request from the static files in
`dist/` and never invokes Worker code. Static asset requests are free and do not
count against the Workers request quota. Do not add a Worker script or
`run_worker_first` unless a page needs request-time code.

The Worker routes `scowalt.com/*` and `www.scowalt.com/*` are managed in the
Cloudflare dashboard, not in `alchemy.run.ts` or OpenTofu. A deploy leaves them in
place because the configuration declares no routes or domains.

Woodpecker repository 35 runs `.woodpecker/deploy.yaml`. See
[ADR 1](docs/adr/0001-deploy-with-alchemy.md) for the token separation, the state
bucket and the pinned dependencies. Cloudflare Workers Builds no longer deploys
this site. Do not add a second deployment controller.

The protected branch requires these credential-free Actions checks:

- **Code Quality & Tests:** typechecking, linting and formatting.
- **Worker Build:** build the static site.
- **OpenTofu Validation:** formatting, backend-disabled initialization,
  validation and TFLint. This job never plans or applies infrastructure.

The separate **Comment-free source** workflow checks the source policy and its
regression tests. Required checks stay strict/up-to-date, as declared in
`opentofu/branch-protection.tf`.

GitHub Actions workflows use hosted runners and read-only token permissions.
They do not reference repository secrets, deploy the Worker, or execute
privileged `pull_request_target` or `workflow_run` jobs.

## Previews

Each pull request deploys the Worker `scowalt-com-pr-<number>` to `workers.dev`
as stage `pr-<number>`, and Woodpecker destroys it when the pull request closes.
The preview is a separate Worker with no production routes, bindings or data.
Only the pipeline's `preview` step holds the deploy token, and the step runs no
repository install or build code.

## Production and rollback

Woodpecker's `deploy` step runs on every push to `main`. Check the pipeline result
and verify the site separately from Actions CI results. Keep the existing
`scowalt-com` Worker, routes, DNS and data intact.

Use a reviewed revert through the same protected PR path for normal application
rollback. The ADR gives the manual wrangler rollback.

## References

- [Alchemy](https://alchemy.run)
