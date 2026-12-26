# Therefore

Translating ancient faith into modern action.

A philosophy and theology blog: a React SPA (Vite, DaisyUI) served by a Go
JSON API (Echo v5), with posts written in markdown under `content/posts/`
(shortcodes: [SHORTCODES.md](SHORTCODES.md)) and pages pre-rendered for
search engines. Built from the app-base `spa/` template.

Host tools: git, docker, [go-task](https://taskfile.dev), dagger and Go.
bun runs only in containers.

## Run

```sh
task dev        # http://localhost:8080: Vite with HMR, proxying the API to Go (air)
task dev:logs   # follow both containers
task dev:stop   # stop; caches and node_modules stay in named volumes
```

Config is `THEREFORE_*` environment variables (`PORT`, `LOG_LEVEL`,
`BASE_URL`) or an optional `therefore.yaml` (`--config`).

## Test and build

```sh
task check      # Go lint + tests (-race), ESLint, typecheck, Prettier, Vitest
task lint       # golangci-lint and ESLint only
task test       # Go tests and Vitest only
task fmt        # format Go and frontend code in place
task generate   # Vite build into internal/static/dist
task ssg        # pre-render the SEO pages into internal/static/dist (after task generate)
task build      # bin/therefore with the frontend and SEO pages embedded
task release    # release image loaded into Docker as therefore:<version>
```

Everything runs through the shared Dagger module (`dagger.json` toolchain
`app-base`), whose build runs the `ssg` step after the Vite build.

## Release and deploy

```sh
task setup                              # once per clone: attested pre-push hook
task release:tag TAG=v0.1.0             # tag origin/main; the release workflow publishes
task deploy:fly DIGEST=sha256:<digest>  # deploy or roll back a published digest
```

Production is the fly.io app `therefore-blog` at
https://faith.john-humphries.com. Details: app-base `docs/ci.md` and
`docs/deploy-fly.md`.
