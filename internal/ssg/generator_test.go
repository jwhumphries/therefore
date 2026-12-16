package ssg

import (
	"bytes"
	"encoding/json"
	"io/fs"
	"log/slog"
	"slices"
	"strings"
	"testing"

	"github.com/spf13/afero"

	"github.com/jwhumphries/therefore/internal/content"
	"github.com/jwhumphries/therefore/internal/handlers"
	"github.com/jwhumphries/therefore/internal/renderer"
	"github.com/jwhumphries/therefore/internal/views"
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

const scriptPost = `---
title: Ending </script> early
slug: breakout
summary: "A summary with </script><script>alert(1)</script> in it."
publishDate: 2024-02-03T00:00:00Z
tags:
  - ethics
---
Raw HTML: <script>var s = "</script>";</script> and <!-- --> & friends.`

func generate(t *testing.T) (afero.Fs, content.ContentStore) {
	t.Helper()
	posts := afero.NewMemMapFs()
	writeFile(t, posts, "breakout.md", scriptPost)
	writeFile(t, posts, "hello.md", `---
title: Hello World
slug: hello
summary: A first post.
publishDate: 2024-01-02T00:00:00Z
tags:
  - ethics
series: Basics
---
Body.`)
	store, err := content.NewEmbeddedStore(posts, renderer.New(views.ShortcodeRenderers()))
	if err != nil {
		t.Fatalf("NewEmbeddedStore: %v", err)
	}
	fsys := afero.NewMemMapFs()
	writeFile(t, fsys, "/dist/index.html", viteIndex)
	if err := New(fsys, slog.New(slog.DiscardHandler), store, "https://example.com", "/dist").Generate(t.Context()); err != nil {
		t.Fatalf("Generate: %v", err)
	}
	return fsys, store
}

// ssgData returns the text of the page's __SSG_DATA__ script, cut at the
// first </script> exactly as an HTML parser would.
func ssgData(t *testing.T, fsys afero.Fs, path string) []byte {
	t.Helper()
	page, err := afero.ReadFile(fsys, path)
	if err != nil {
		t.Fatal(err)
	}
	const open = `<script id="__SSG_DATA__" type="application/json">`
	_, rest, ok := bytes.Cut(page, []byte(open))
	if !ok {
		t.Fatalf("%s has no __SSG_DATA__ script", path)
	}
	data, _, ok := bytes.Cut(rest, []byte("</script>"))
	if !ok {
		t.Fatalf("%s: __SSG_DATA__ script is not closed", path)
	}
	return data
}

func mustJSON(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func TestSSGDataMatchesAPI(t *testing.T) {
	fsys, store := generate(t)
	ctx := t.Context()

	list := func(opts content.ListOptions) *handlers.ListPostsResponse {
		posts, total, err := store.ListPosts(ctx, opts)
		if err != nil {
			t.Fatal(err)
		}
		r := handlers.NewListPostsResponse(posts, total)
		return &r
	}
	detail := func(slug string) *handlers.PostResponse {
		post, err := store.GetPost(ctx, slug)
		if err != nil {
			t.Fatal(err)
		}
		html, err := views.RenderToString(ctx, views.Article(post, post.HTMLContent)) //nolint:contextcheck // templ gets ctx at Render; the generated closure reads it from its input
		if err != nil {
			t.Fatal(err)
		}
		r := handlers.NewPostResponse(post, html)
		return &r
	}
	tags, err := store.GetTags(ctx)
	if err != nil {
		t.Fatal(err)
	}
	series, err := store.GetSeries(ctx)
	if err != nil {
		t.Fatal(err)
	}

	tests := map[string]pageData{
		"/dist/posts/index.html": {
			Posts:  list(content.ListOptions{Limit: 10}),
			Series: handlers.NewSeriesResponse(series),
		},
		"/dist/posts/breakout.html": {Post: detail("breakout")},
		"/dist/tags/ethics.html": {
			Posts: list(content.ListOptions{Tag: "ethics", Limit: 6, SortBy: content.SortByDate, SortOrder: content.SortDesc}),
			Tag:   "ethics",
		},
		"/dist/tags/index.html":   {Tags: handlers.NewTagsResponse(tags)},
		"/dist/series/index.html": {Series: handlers.NewSeriesResponse(series)},
	}
	for path, want := range tests {
		t.Run(path, func(t *testing.T) {
			raw := ssgData(t, fsys, path)
			var got pageData
			if err := json.Unmarshal(raw, &got); err != nil {
				t.Fatalf("__SSG_DATA__ is not JSON: %v\n%s", err, raw)
			}
			if g, w := mustJSON(t, got), mustJSON(t, want); g != w {
				t.Errorf("__SSG_DATA__ =\n%s\nwant\n%s", g, w)
			}
		})
	}

	if got := string(ssgData(t, fsys, "/dist/posts/breakout.html")); !strings.Contains(got, `Ending \u003c/script\u003e early`) {
		t.Errorf("post title not escaped in __SSG_DATA__: %s", got)
	}
}

func TestPagesWithoutDataHaveNoSSGScript(t *testing.T) {
	fsys, _ := generate(t)
	for _, path := range []string{"/dist/index.html", "/dist/about/index.html"} {
		page, err := afero.ReadFile(fsys, path)
		if err != nil {
			t.Fatal(err)
		}
		if bytes.Contains(page, []byte("__SSG_DATA__")) {
			t.Errorf("%s has an __SSG_DATA__ script", path)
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
