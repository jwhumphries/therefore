// Dagger CI/CD pipeline for Therefore blog
package main

import (
	"context"
	"fmt"
	"strings"

	"dagger/therefore/internal/dagger"

	"golang.org/x/sync/errgroup"
)

type Therefore struct{}

const embedPlaceholder = `<!DOCTYPE html><html><head><title>Build Required</title></head><body><h1>Run bun run build in frontend/ first</h1></body></html>`

// withEmbedPlaceholder ensures the static embed directory has a file so Go builds succeed.
// This avoids requiring a frontend build just to lint or test Go code.
func (m *Therefore) withEmbedPlaceholder(source *dagger.Directory) *dagger.Directory {
	return source.
		WithNewFile("internal/static/dist/index.html", embedPlaceholder).
		WithNewFile("content/posts/.gitkeep", "")
}

func (m *Therefore) gitVersion(ctx context.Context, git *dagger.Directory) (string, error) {
	if git == nil {
		return "dev", nil
	}
	out, err := dag.Container().
		From("alpine/git:v2.56.1@sha256:e4b3f90659bd0bb4f68a3ebbefe976ec5d7b65e9299ec7f11448ecb876b719ec").
		WithMountedDirectory("/src/.git", git).
		WithWorkdir("/src").
		WithExec([]string{"git", "describe", "--tags", "--always"}).
		Stdout(ctx)
	if err != nil {
		return "dev", nil
	}
	return strings.TrimSpace(out), nil
}

// Version extracts the version from git tags
func (m *Therefore) Version(
	ctx context.Context,
	// +optional
	// +defaultPath="/.git"
	git *dagger.Directory,
) (string, error) {
	return m.gitVersion(ctx, git)
}

// frontendContainer returns a container with frontend dependencies installed and cached.
func (m *Therefore) frontendContainer(source *dagger.Directory) *dagger.Container {
	return dag.Container().
		From("ghcr.io/jwhumphries/frontend:latest@sha256:9c6c106a29e9b827b0750b2a26c554c6d5101aef0dde9de1731dcf98aefe2717").
		WithEnvVariable("BUN_INSTALL_CACHE_DIR", "/bun-cache").
		WithMountedCache("/bun-cache", dag.CacheVolume("therefore-bun-cache")).
		WithDirectory("/app", source).
		WithWorkdir("/app/frontend").
		WithExec([]string{"bun", "install", "--frozen-lockfile"})
}

// templContainer returns a Go container with the source mounted. The templ CLI
// is run via `go tool templ`, so its version always matches the templ library
// pinned in go.mod (declared with a `tool` directive) and the two can't drift.
func (m *Therefore) templContainer(source *dagger.Directory) *dagger.Container {
	return dag.Container().
		From("golang:1.27-alpine@sha256:70bd7ddea8b6cbe5d6943cde279d6b67feb10cc924fb9100d1d8757c1575b280").
		WithEnvVariable("GOCACHE", "/go-build-cache").
		WithEnvVariable("GOMODCACHE", "/go-mod-cache").
		WithMountedCache("/go-build-cache", dag.CacheVolume("go-build-cache")).
		WithMountedCache("/go-mod-cache", dag.CacheVolume("go-mod-cache")).
		WithDirectory("/app", source).
		WithWorkdir("/app")
}

// TemplGenerate runs templ generate on the source
func (m *Therefore) TemplGenerate(source *dagger.Directory) *dagger.Directory {
	return m.templContainer(source).
		WithExec([]string{"go", "tool", "templ", "generate"}).
		Directory("/app")
}

// TemplFmt formats templ files and returns the modified directory
func (m *Therefore) TemplFmt(source *dagger.Directory) *dagger.Directory {
	return m.templContainer(source).
		WithExec([]string{"go", "tool", "templ", "fmt", "."}).
		Directory("/app")
}

// Lint runs golangci-lint on the source
func (m *Therefore) Lint(ctx context.Context, source *dagger.Directory) (string, error) {
	return m.lintSource(ctx, source)
}

func (m *Therefore) lintSource(ctx context.Context, source *dagger.Directory) (string, error) {
	templSource := m.TemplGenerate(source)
	return dag.Container().
		From("golangci/golangci-lint:v2.14.0-alpine@sha256:25925c95ebdc7aee39ecc0e6f4f33ac27b9a91718bc65fdf18a1a5c4c9325ee4").
		WithEnvVariable("GOCACHE", "/go-build-cache").
		WithEnvVariable("GOMODCACHE", "/go-mod-cache").
		WithEnvVariable("GOLANGCI_LINT_CACHE", "/golangci-lint-cache").
		WithMountedCache("/go-build-cache", dag.CacheVolume("go-build-cache")).
		WithMountedCache("/go-mod-cache", dag.CacheVolume("go-mod-cache")).
		WithMountedCache("/golangci-lint-cache", dag.CacheVolume("golangci-lint-cache")).
		WithDirectory("/app", m.withEmbedPlaceholder(templSource)).
		WithWorkdir("/app").
		WithExec([]string{"golangci-lint", "run", "./..."}).
		Stdout(ctx)
}

// Test runs Go tests
func (m *Therefore) Test(ctx context.Context, source *dagger.Directory) (string, error) {
	return m.testSource(ctx, source)
}

func (m *Therefore) testSource(ctx context.Context, source *dagger.Directory) (string, error) {
	templSource := m.TemplGenerate(source)
	return dag.Container().
		From("golang:1.27-alpine@sha256:70bd7ddea8b6cbe5d6943cde279d6b67feb10cc924fb9100d1d8757c1575b280").
		WithEnvVariable("GOCACHE", "/go-build-cache").
		WithEnvVariable("GOMODCACHE", "/go-mod-cache").
		WithMountedCache("/go-build-cache", dag.CacheVolume("go-build-cache")).
		WithMountedCache("/go-mod-cache", dag.CacheVolume("go-mod-cache")).
		WithDirectory("/app", m.withEmbedPlaceholder(templSource)).
		WithWorkdir("/app").
		WithExec([]string{"go", "test", "-v", "./..."}).
		Stdout(ctx)
}

// Fmt formats Go code and returns the modified directory
func (m *Therefore) Fmt(source *dagger.Directory) *dagger.Directory {
	return dag.Container().
		From("golang:1.27-alpine@sha256:70bd7ddea8b6cbe5d6943cde279d6b67feb10cc924fb9100d1d8757c1575b280").
		WithDirectory("/app", source).
		WithWorkdir("/app").
		WithExec([]string{"go", "fmt", "./..."}).
		Directory("/app")
}

// Typecheck runs TypeScript type checking
func (m *Therefore) Typecheck(ctx context.Context, source *dagger.Directory) (string, error) {
	return m.frontendContainer(source).
		WithExec([]string{"bun", "run", "typecheck"}).
		Stdout(ctx)
}

// LintFrontend runs ESLint on the frontend
func (m *Therefore) LintFrontend(ctx context.Context, source *dagger.Directory) (string, error) {
	return m.frontendContainer(source).
		WithExec([]string{"bun", "run", "lint"}).
		Stdout(ctx)
}

// TestFrontend runs Vitest frontend tests
func (m *Therefore) TestFrontend(ctx context.Context, source *dagger.Directory) (string, error) {
	return m.frontendContainer(source).
		WithExec([]string{"bun", "run", "test"}).
		Stdout(ctx)
}

// FmtFrontend formats frontend code and returns the modified directory
func (m *Therefore) FmtFrontend(source *dagger.Directory) *dagger.Directory {
	return m.frontendContainer(source).
		WithExec([]string{"bun", "run", "lint", "--fix"}).
		Directory("/app")
}

// BuildFrontend compiles the React/TypeScript frontend with Vite
func (m *Therefore) BuildFrontend(source *dagger.Directory) *dagger.Directory {
	return m.frontendContainer(source).
		WithExec([]string{"bun", "run", "build"}).
		Directory("/app/internal/static/dist")
}

// SSG generates pre-rendered HTML pages for SEO.
// It runs after the frontend is built, using Vite's output to extract asset references.
func (m *Therefore) SSG(
	source *dagger.Directory,
	frontendDist *dagger.Directory,
	// +optional
	// +default="https://faith.john-humphries.com"
	baseURL string,
) *dagger.Directory {
	// Generate templ code first
	templSource := m.TemplGenerate(source)

	// Merge frontend dist into source so SSG can read Vite's index.html
	sourceWithFrontend := templSource.WithDirectory("internal/static/dist", frontendDist)

	// Run SSG command with base URL for correct meta tags and links
	return dag.Container().
		From("golang:1.27-alpine@sha256:70bd7ddea8b6cbe5d6943cde279d6b67feb10cc924fb9100d1d8757c1575b280").
		WithEnvVariable("GOCACHE", "/go-build-cache").
		WithEnvVariable("GOMODCACHE", "/go-mod-cache").
		WithMountedCache("/go-build-cache", dag.CacheVolume("go-build-cache")).
		WithMountedCache("/go-mod-cache", dag.CacheVolume("go-mod-cache")).
		WithDirectory("/app", sourceWithFrontend).
		WithWorkdir("/app").
		WithExec([]string{"go", "run", "./cmd/therefore", "ssg", "--base-url", baseURL}).
		Directory("/app/internal/static/dist")
}

// BuildBinary builds the Go binary
func (m *Therefore) BuildBinary(source *dagger.Directory, version string) *dagger.Container {
	return dag.Container().
		From("golang:1.27-alpine@sha256:70bd7ddea8b6cbe5d6943cde279d6b67feb10cc924fb9100d1d8757c1575b280").
		WithEnvVariable("GOCACHE", "/go-build-cache").
		WithEnvVariable("GOMODCACHE", "/go-mod-cache").
		WithMountedCache("/go-build-cache", dag.CacheVolume("go-build-cache")).
		WithMountedCache("/go-mod-cache", dag.CacheVolume("go-mod-cache")).
		WithDirectory("/app", source).
		WithWorkdir("/app").
		WithExec([]string{
			"go", "build",
			"-ldflags", "-X github.com/jwhumphries/therefore/version.Version=" + strings.TrimSpace(version),
			"-o", "/therefore",
			"./cmd/therefore/",
		})
}

// Build runs the full build pipeline
func (m *Therefore) Build(
	ctx context.Context,
	source *dagger.Directory,
	// +optional
	// +defaultPath="/.git"
	git *dagger.Directory,
	// +optional
	version string,
) (*dagger.Container, error) {
	// Get version from git if not provided
	if version == "" {
		v, err := m.gitVersion(ctx, git)
		if err != nil {
			return nil, fmt.Errorf("version detection failed: %w", err)
		}
		version = v
	}

	// Run lint and test
	if _, err := m.lintSource(ctx, source); err != nil {
		return nil, fmt.Errorf("lint failed: %w", err)
	}

	if _, err := m.testSource(ctx, source); err != nil {
		return nil, fmt.Errorf("test failed: %w", err)
	}

	// Generate templ files
	templSource := m.TemplGenerate(source)

	// Build frontend assets
	frontendDist := m.BuildFrontend(templSource)

	// Generate SSG pages (pre-rendered HTML for SEO)
	ssgDist := m.SSG(source, frontendDist, "https://faith.john-humphries.com")

	// Merge SSG dist (which includes frontend + pre-rendered pages) into source
	fullSource := templSource.WithDirectory("internal/static/dist", ssgDist)

	// Build binary
	return m.BuildBinary(fullSource, version), nil
}

// Release creates a minimal release container
func (m *Therefore) Release(
	ctx context.Context,
	source *dagger.Directory,
	// +optional
	// +defaultPath="/.git"
	git *dagger.Directory,
	// +optional
	version string,
) (*dagger.Container, error) {
	binaryContainer, err := m.Build(ctx, source, git, version)
	if err != nil {
		return nil, err
	}

	binary := binaryContainer.File("/therefore")

	return dag.Container().
		From("alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf").
		WithExec([]string{"apk", "add", "--no-cache", "tzdata", "ca-certificates"}).
		WithFile("/usr/local/bin/therefore", binary).
		WithExec([]string{"sh", "-c", "echo 'nonroot:x:10001:10001:NonRoot User:/:/sbin/nologin' >> /etc/passwd"}).
		WithEnvVariable("TZ", "America/New_York").
		WithEnvVariable("THEREFORE_PORT", ":8080").
		WithExposedPort(8080).
		WithUser("10001").
		WithEntrypoint([]string{"/usr/local/bin/therefore"}), nil
}

// Check runs all checks (lint, test, typecheck, lint-frontend)
func (m *Therefore) Check(ctx context.Context, source *dagger.Directory) error {
	g, ctx := errgroup.WithContext(ctx)

	g.Go(func() error {
		_, err := m.Lint(ctx, source)
		return err
	})
	g.Go(func() error {
		_, err := m.LintFrontend(ctx, source)
		return err
	})
	g.Go(func() error {
		_, err := m.Typecheck(ctx, source)
		return err
	})
	g.Go(func() error {
		_, err := m.Test(ctx, source)
		return err
	})
	g.Go(func() error {
		_, err := m.TestFrontend(ctx, source)
		return err
	})

	return g.Wait()
}
