package ssg

import (
	"io/fs"
	"log/slog"
	"slices"
	"strings"
	"testing"

	"therefore/internal/content"
	"therefore/internal/renderer"
	"therefore/internal/views"

	"github.com/spf13/afero"
)

const viteIndex = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Test App</title>
  <script type="module" crossorigin src="/assets/index-D8lXkOQ0.js"></script>
  <link rel="stylesheet" crossorigin href="/assets/index-C8lXkOQ0.css">
</head>
<body>
</body>
</html>`

func writeFile(tb testing.TB, fsys afero.Fs, path, data string) {
	tb.Helper()
	if err := afero.WriteFile(fsys, path, []byte(data), 0o644); err != nil {
		tb.Fatalf("write %s: %v", path, err)
	}
}

func TestParseViteAssets(t *testing.T) {
	fsys := afero.NewMemMapFs()
	writeFile(t, fsys, "/dist/index.html", viteIndex)
	g := New(fsys, slog.New(slog.DiscardHandler), nil, "http://example.com", "/dist")

	if err := g.parseViteAssets(); err != nil {
		t.Fatalf("parseViteAssets failed: %v", err)
	}

	if !slices.Equal(g.cssLinks, []string{"/assets/index-C8lXkOQ0.css"}) {
		t.Errorf("cssLinks = %v, want [/assets/index-C8lXkOQ0.css]", g.cssLinks)
	}
	if g.jsEntry != "/assets/index-D8lXkOQ0.js" {
		t.Errorf("jsEntry = %s, want /assets/index-D8lXkOQ0.js", g.jsEntry)
	}
}

func TestGenerateWithoutViteBuildFails(t *testing.T) {
	g := New(afero.NewMemMapFs(), slog.New(slog.DiscardHandler), nil, "http://example.com", "/dist")

	if err := g.Generate(t.Context()); err == nil || !strings.Contains(err.Error(), "index.html") {
		t.Fatalf("Generate error = %v, want a missing index.html error", err)
	}
}

func TestGenerate(t *testing.T) {
	posts := afero.NewMemMapFs()
	writeFile(t, posts, "hello.md", `---
title: Hello World
slug: hello
summary: A first post.
publishDate: 2024-01-02T00:00:00Z
tags:
  - ethics
series: Basics
---
Some *markdown* body.`)
	store, err := content.NewEmbeddedStore(posts, renderer.New(views.ShortcodeRenderers()))
	if err != nil {
		t.Fatalf("NewEmbeddedStore: %v", err)
	}

	fsys := afero.NewMemMapFs()
	writeFile(t, fsys, "/dist/index.html", viteIndex)
	g := New(fsys, slog.New(slog.DiscardHandler), store, "https://example.com/", "/dist")

	if err := g.Generate(t.Context()); err != nil {
		t.Fatalf("Generate: %v", err)
	}

	var got []string
	if err := afero.Walk(fsys, "/dist", func(path string, info fs.FileInfo, err error) error {
		if err == nil && !info.IsDir() {
			got = append(got, path)
		}
		return err
	}); err != nil {
		t.Fatal(err)
	}
	want := []string{
		"/dist/about/index.html",
		"/dist/index.html",
		"/dist/posts/hello.html",
		"/dist/posts/index.html",
		"/dist/series/index.html",
		"/dist/tags/ethics.html",
		"/dist/tags/index.html",
	}
	if !slices.Equal(got, want) {
		t.Fatalf("generated files = %v, want %v", got, want)
	}

	page, err := afero.ReadFile(fsys, "/dist/posts/hello.html")
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range []string{
		"Hello World — Therefore",
		`href="https://example.com/posts/hello"`,
		"/assets/index-C8lXkOQ0.css",
		"/assets/index-D8lXkOQ0.js",
		"<em>markdown</em>",
	} {
		if !strings.Contains(string(page), s) {
			t.Errorf("posts/hello.html lacks %q", s)
		}
	}
}

func BenchmarkParseViteAssets(b *testing.B) {
	fsys := afero.NewMemMapFs()
	writeFile(b, fsys, "/dist/index.html", viteIndex)

	for b.Loop() {
		g := New(fsys, slog.New(slog.DiscardHandler), nil, "http://example.com", "/dist")
		if err := g.parseViteAssets(); err != nil {
			b.Fatalf("parseViteAssets failed: %v", err)
		}
	}
}
