# Therefore

A philosophy and theology blog. Go (Echo v5, cobra, viper, slog) JSON API
over markdown posts embedded in the binary, serving a React 19 SPA (Vite,
react-router, TanStack Query, Tailwind 4, DaisyUI 5), with templ pages
pre-rendered for crawlers. Built from the app-base `spa/` template.

## Commands

- `task dev` / `task dev:logs` / `task dev:stop`: the dev stack on :8080.
- `task check`: every check through Dagger. Run it before pushing.
- `task lint`, `task test`, `task fmt`, `task generate`, `task build`, `task release`.
- `task ssg`: pre-render the SEO pages into `internal/static/dist` with the host's Go, after `task generate`.
- `task release:tag TAG=vX.Y.Z` cuts a release; `task deploy:fly` and `task deploy:helm` deploy a published digest or chart. Never put secrets in `fly.toml`, `chart/values.yaml` or the Taskfile.
- Do not run bun or node on the host; use the containers or Dagger.

## Conventions

This app follows the app-base stack docs; read them before changing
structure, tooling or CI:

- [stack.md](https://github.com/jwhumphries/app-base/blob/main/docs/stack.md): versions, where each is pinned, how the pieces fit
- [conventions.md](https://github.com/jwhumphries/app-base/blob/main/docs/conventions.md): Go, React/TS and templ rules, and which lint rule enforces each
- [ci.md](https://github.com/jwhumphries/app-base/blob/main/docs/ci.md): the pre-push attestation and the reusable workflows
- [deploy-fly.md](https://github.com/jwhumphries/app-base/blob/main/docs/deploy-fly.md), [deploy-helm.md](https://github.com/jwhumphries/app-base/blob/main/docs/deploy-helm.md): releases and deploys

The lint configs (`.golangci.yml`, `frontend/eslint.config.js`) enforce most of them.

## Deviations from app-base

- **No database.** Posts are the only data: `content/posts/` is embedded by
  `content/embed.go`, and `internal/content.EmbeddedStore` parses and renders
  every post once at startup behind the `ContentStore` interface. No GORM,
  no `dataDir` or `chownData`, no volume. fly runs `therefore-blog` in `iad`
  and scales to zero.
- **SSG through the app-base hook.** `dagger.toml` sets `templ = true`,
  `goInclude = "content/**"` (the Go container needs the posts) and a `hook`
  that runs `go run ./cmd/therefore ssg --base-url https://faith.john-humphries.com`
  after the Vite build and before `go build`. `internal/ssg` reads Vite's
  `index.html` for the CSS and JS entry, renders the templ pages in
  `internal/views/ssg*.templ` for `/`, `/posts`, `/posts/:slug`, `/tags`,
  `/tags/:tag`, `/series` and `/about`, and writes them beside `index.html`
  in `internal/static/dist`, so they are embedded. `handlers.SPAHandler`
  serves the pre-rendered file for those routes and falls back to
  `index.html`. Canonical URLs come from the hook's `--base-url`, not
  `THEREFORE_BASE_URL`: change both if the domain moves. The dev stack does
  not serve SSG pages (Vite serves its own `index.html`); use `task generate`
  then `task ssg` to look at them.
- **SSG data seeds the query cache.** Each SSG page carries a
  `<script id="__SSG_DATA__">` with the API responses for that page
  (`pageData` in `internal/ssg/generator.go`). `frontend/src/api/ssgData.ts`
  reads and removes it (`takeSSGData`) and stores it under the query keys the
  pages use on first render (`seedQueryCache`). `main.tsx` uses `createRoot`,
  not `hydrateRoot`: the SSG markup is for crawlers and first paint, and React
  renders over it from the seeded cache without fetching. A change to an API
  response or a query key must keep `pageData` and `seedQueryCache` in step
  (`ssgData.test.tsx`).
- **Posts and shortcodes.** A post is `content/posts/<slug>.md` or a bundle
  `content/posts/<slug>/index.md` whose sibling files are served at
  `/posts/:slug/:filename`; relative image paths are rewritten to that.
  Frontmatter is `internal/content/post.go`'s `PostMeta` (`title`, `slug`, `publishDate`,
  `draft`, `tags`, `series`, `summary`, `author`, `citations`). A post is
  published when `draft` is false and `publishDate` is not in the future.
  Shortcodes (`{{name attr="v"}}...{{/name}}`) are cut out by
  `internal/renderer` before Goldmark and rendered by
  `internal/views/shortcodes.templ` and `shortcode_renderers.go`;
  [SHORTCODES.md](SHORTCODES.md) is the author's reference, so update it with
  any shortcode change. Interactive ones carry `data-component` and are wired
  up by vanilla TS in `frontend/src/components/hydration/` (registry in
  `index.ts`), which clears `data-hydrated` on cleanup so re-renders hydrate
  again.
- **Extra routes.** `/robots.txt` and `/sitemap.xml` (`internal/handlers/seo.go`,
  from `THEREFORE_BASE_URL`) and the bundle assets; Vite proxies them in dev.
- **DaisyUI theme.** Brodie (`frontend/src/themes/brodie.css`) switches on
  `data-theme` on `<html>`. DaisyUI's `timeline` component is excluded because
  the timeline shortcode uses the same class names.
- **Embedded tzdata.** `cmd/therefore` imports `time/tzdata`; the release
  image has no zoneinfo and fly sets `TZ=America/New_York`.

## Configuration

`THEREFORE_*` env vars (or `therefore.yaml` / `--config`), validated in
`internal/config`: `PORT` (`:8080`; the key is `port`, not the template's
`addr`), `LOG_LEVEL` (`info`) and `BASE_URL` (`http://localhost:8080`, used
for the sitemap and robots.txt). Flags: `--port`, `--log-level`,
`--base-url`.
