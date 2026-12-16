// Package ssg provides static site generation for SEO.
package ssg

import (
	"context"
	"fmt"
	"log/slog"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"therefore/internal/content"
	"therefore/internal/views"

	"github.com/spf13/afero"
)

var (
	cssRegex        = regexp.MustCompile(`<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["']`)
	cssRegexReverse = regexp.MustCompile(`<link[^>]+href=["']([^"']+\.css)["'][^>]*>`)
	jsRegex         = regexp.MustCompile(`<script[^>]+type=["']module["'][^>]+src=["']([^"']+)["']`)
	jsRegexReverse  = regexp.MustCompile(`<script[^>]+src=["']([^"']+\.js)["'][^>]+type=["']module["']`)
)

// Generator produces static HTML files for SEO.
type Generator struct {
	fs      afero.Fs
	logger  *slog.Logger
	store   content.ContentStore
	baseURL string
	outDir  string

	// Parsed from Vite's index.html
	cssLinks []string
	jsEntry  string
}

// New creates a new SSG generator that reads Vite's index.html from outDir
// and writes the pages beside it, both through fsys.
func New(fsys afero.Fs, logger *slog.Logger, store content.ContentStore, baseURL, outDir string) *Generator {
	return &Generator{
		fs:      fsys,
		logger:  logger,
		store:   store,
		baseURL: strings.TrimRight(baseURL, "/"),
		outDir:  outDir,
	}
}

// Generate produces all static HTML files.
func (g *Generator) Generate(ctx context.Context) error {
	// Parse Vite's index.html to extract asset references
	if err := g.parseViteAssets(); err != nil {
		return fmt.Errorf("parsing vite assets: %w", err)
	}

	g.logger.Info("starting ssg generation", "outDir", g.outDir, "baseUrl", g.baseURL)

	// Generate splash page
	if err := g.generateSplashPage(ctx); err != nil {
		return fmt.Errorf("generating splash page: %w", err)
	}

	// Generate posts list page
	if err := g.generateHomePage(ctx); err != nil {
		return fmt.Errorf("generating home page: %w", err)
	}

	// Generate individual post pages
	if err := g.generatePostPages(ctx); err != nil {
		return fmt.Errorf("generating post pages: %w", err)
	}

	// Generate tags pages
	if err := g.generateTagsPages(ctx); err != nil {
		return fmt.Errorf("generating tags pages: %w", err)
	}

	// Generate series page
	if err := g.generateSeriesPage(ctx); err != nil {
		return fmt.Errorf("generating series page: %w", err)
	}

	// Generate about page
	if err := g.generateAboutPage(ctx); err != nil {
		return fmt.Errorf("generating about page: %w", err)
	}

	g.logger.Info("ssg generation complete")
	return nil
}

// parseViteAssets reads the Vite-built index.html to extract CSS and JS references.
func (g *Generator) parseViteAssets() error {
	indexPath := filepath.Join(g.outDir, "index.html")
	data, err := afero.ReadFile(g.fs, indexPath)
	if err != nil {
		return fmt.Errorf("reading index.html: %w", err)
	}

	html := string(data)

	// Extract CSS links: <link rel="stylesheet" ... href="/assets/...">
	cssMatches := cssRegex.FindAllStringSubmatch(html, -1)
	for _, match := range cssMatches {
		if len(match) > 1 {
			g.cssLinks = append(g.cssLinks, match[1])
		}
	}

	// Also try the reverse order: href before rel
	cssMatches2 := cssRegexReverse.FindAllStringSubmatch(html, -1)
	for _, match := range cssMatches2 {
		if len(match) > 1 && !slices.Contains(g.cssLinks, match[1]) {
			g.cssLinks = append(g.cssLinks, match[1])
		}
	}

	// Extract JS entry: <script type="module" src="/assets/...">
	jsMatches := jsRegex.FindAllStringSubmatch(html, -1)
	if len(jsMatches) > 0 && len(jsMatches[0]) > 1 {
		g.jsEntry = jsMatches[0][1]
	}

	// Also try reverse order
	if g.jsEntry == "" {
		jsMatches2 := jsRegexReverse.FindAllStringSubmatch(html, -1)
		if len(jsMatches2) > 0 && len(jsMatches2[0]) > 1 {
			g.jsEntry = jsMatches2[0][1]
		}
	}

	g.logger.Debug("parsed vite assets", "css", g.cssLinks, "js", g.jsEntry)
	return nil
}

func (g *Generator) generateSplashPage(ctx context.Context) error {
	pageData := views.SSGPageData{
		Title:       "Therefore",
		Description: "A blog exploring ideas at the intersection of philosophy and theology.",
		URL:         g.baseURL,
		OGType:      "website",
		PageContent: views.SSGSplashPage(),
		CSSLinks:    g.cssLinks,
		JSEntry:     g.jsEntry,
		BaseURL:     g.baseURL,
	}

	// Splash page replaces the default index.html
	return g.writePage(ctx, "index.html", pageData)
}

func (g *Generator) generateHomePage(ctx context.Context) error {
	posts, _, err := g.store.ListPosts(ctx, content.ListOptions{Limit: 10})
	if err != nil {
		return fmt.Errorf("listing posts: %w", err)
	}

	pageData := views.SSGPageData{
		Title:       "Latest Posts — Therefore",
		Description: "Browse the latest posts on Therefore.",
		URL:         g.baseURL + "/posts",
		OGType:      "website",
		PageContent: views.SSGLayout(views.SSGHomePage(posts)), //nolint:contextcheck // templ gets ctx at Render; the generated closure reads it from its input
		SSGData: map[string]any{
			"posts": postsToJSON(posts),
			"total": len(posts),
		},
		CSSLinks: g.cssLinks,
		JSEntry:  g.jsEntry,
		BaseURL:  g.baseURL,
	}

	return g.writePage(ctx, "posts/index.html", pageData)
}

func (g *Generator) generatePostPages(ctx context.Context) error {
	posts, _, err := g.store.ListPosts(ctx, content.ListOptions{})
	if err != nil {
		return fmt.Errorf("listing posts: %w", err)
	}

	for _, post := range posts {
		if err := g.generatePostPage(ctx, post); err != nil {
			return fmt.Errorf("generating post %s: %w", post.Meta.Slug, err)
		}
	}

	g.logger.Info("generated post pages", "count", len(posts))
	return nil
}

func (g *Generator) generatePostPage(ctx context.Context, post *content.Post) error {
	articleHTML, err := views.RenderToString(ctx, views.Article(post, post.HTMLContent)) //nolint:contextcheck // templ gets ctx at Render; the generated closure reads it from its input
	if err != nil {
		return fmt.Errorf("rendering article: %w", err)
	}

	pageData := views.SSGPageData{
		Title:       post.Meta.Title + " — Therefore",
		Description: post.Meta.Summary,
		URL:         g.baseURL + "/posts/" + post.Meta.Slug,
		OGType:      "article",
		PublishedAt: post.Meta.PublishDate.Format("2006-01-02T15:04:05Z07:00"),
		PageContent: views.SSGLayout(views.SSGPostPage(post, articleHTML)), //nolint:contextcheck // templ gets ctx at Render; the generated closure reads it from its input
		SSGData: map[string]any{
			"post": postToJSON(post),
		},
		CSSLinks: g.cssLinks,
		JSEntry:  g.jsEntry,
		BaseURL:  g.baseURL,
	}

	return g.writePage(ctx, fmt.Sprintf("posts/%s.html", post.Meta.Slug), pageData)
}

func (g *Generator) generateTagsPages(ctx context.Context) error {
	tags, err := g.store.GetTags(ctx)
	if err != nil {
		return fmt.Errorf("listing tags: %w", err)
	}

	// Tags list page
	pageData := views.SSGPageData{
		Title:       "Tags — Therefore",
		Description: "Browse all tags on Therefore.",
		URL:         g.baseURL + "/tags",
		OGType:      "website",
		PageContent: views.SSGLayout(views.SSGTagsPage(tags)), //nolint:contextcheck // templ gets ctx at Render; the generated closure reads it from its input
		CSSLinks:    g.cssLinks,
		JSEntry:     g.jsEntry,
		BaseURL:     g.baseURL,
	}

	if err := g.writePage(ctx, "tags/index.html", pageData); err != nil {
		return err
	}

	// Individual tag pages
	for _, tag := range tags {
		if err := g.generateTagPage(ctx, tag.Tag); err != nil {
			return fmt.Errorf("generating tag page %s: %w", tag.Tag, err)
		}
	}

	g.logger.Info("generated tag pages", "count", len(tags)+1)
	return nil
}

func (g *Generator) generateTagPage(ctx context.Context, tag string) error {
	posts, total, err := g.store.ListPosts(ctx, content.ListOptions{Tag: tag, Limit: 6})
	if err != nil {
		return fmt.Errorf("listing posts for tag: %w", err)
	}

	pageData := views.SSGPageData{
		Title:       fmt.Sprintf("Posts tagged \"%s\" — Therefore", tag),
		Description: fmt.Sprintf("All posts tagged \"%s\" on Therefore.", tag),
		URL:         g.baseURL + "/tags/" + tag,
		OGType:      "website",
		PageContent: views.SSGLayout(views.SSGTagPage(tag, posts, total)), //nolint:contextcheck // templ gets ctx at Render; the generated closure reads it from its input
		SSGData: map[string]any{
			"posts": postsToJSON(posts),
			"total": total,
			"tag":   tag,
		},
		CSSLinks: g.cssLinks,
		JSEntry:  g.jsEntry,
		BaseURL:  g.baseURL,
	}

	return g.writePage(ctx, fmt.Sprintf("tags/%s.html", tag), pageData)
}

func (g *Generator) generateSeriesPage(ctx context.Context) error {
	series, err := g.store.GetSeries(ctx)
	if err != nil {
		return fmt.Errorf("listing series: %w", err)
	}

	pageData := views.SSGPageData{
		Title:       "Series — Therefore",
		Description: "Browse all series on Therefore.",
		URL:         g.baseURL + "/series",
		OGType:      "website",
		PageContent: views.SSGLayout(views.SSGSeriesPage(series)), //nolint:contextcheck // templ gets ctx at Render; the generated closure reads it from its input
		CSSLinks:    g.cssLinks,
		JSEntry:     g.jsEntry,
		BaseURL:     g.baseURL,
	}

	if err := g.writePage(ctx, "series/index.html", pageData); err != nil {
		return err
	}

	g.logger.Info("generated series page")
	return nil
}

func (g *Generator) generateAboutPage(ctx context.Context) error {
	pageData := views.SSGPageData{
		Title:       "About — Therefore",
		Description: "About Therefore — a blog exploring philosophy and theology.",
		URL:         g.baseURL + "/about",
		OGType:      "website",
		PageContent: views.SSGLayout(views.SSGAboutPage()), //nolint:contextcheck // templ gets ctx at Render; the generated closure reads it from its input
		CSSLinks:    g.cssLinks,
		JSEntry:     g.jsEntry,
		BaseURL:     g.baseURL,
	}

	return g.writePage(ctx, "about/index.html", pageData)
}

func (g *Generator) writePage(ctx context.Context, relPath string, data views.SSGPageData) error {
	fullPath := filepath.Join(g.outDir, relPath)

	// Ensure directory exists
	dir := filepath.Dir(fullPath)
	if err := g.fs.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("creating directory: %w", err)
	}

	// Render page
	html, err := views.RenderToString(ctx, views.SSGPage(data)) //nolint:contextcheck // templ gets ctx at Render; the generated closure reads it from its input
	if err != nil {
		return fmt.Errorf("rendering page: %w", err)
	}

	// Write file
	if err := afero.WriteFile(g.fs, fullPath, []byte(html), 0o644); err != nil {
		return fmt.Errorf("writing file: %w", err)
	}

	g.logger.Debug("generated page", "path", relPath)
	return nil
}

// Helper functions

// postToJSON converts a Post to a JSON-serializable map matching the API response.
func postToJSON(p *content.Post) map[string]any {
	m := map[string]any{
		"slug":        p.Meta.Slug,
		"title":       p.Meta.Title,
		"summary":     p.Meta.Summary,
		"publishDate": p.Meta.PublishDate.Format("2006-01-02T15:04:05Z07:00"),
		"tags":        p.Meta.Tags,
		"readingTime": p.Meta.WordCount / 200,
		"htmlContent": p.HTMLContent,
	}
	if p.Meta.Series != "" {
		m["series"] = p.Meta.Series
	}
	if p.Meta.Author.Name != "" {
		m["author"] = map[string]string{
			"name":   p.Meta.Author.Name,
			"avatar": p.Meta.Author.Avatar,
			"bio":    p.Meta.Author.Bio,
		}
	}
	return m
}

func postsToJSON(posts []*content.Post) []map[string]any {
	result := make([]map[string]any, len(posts))
	for i, p := range posts {
		// List items don't include htmlContent
		result[i] = map[string]any{
			"slug":        p.Meta.Slug,
			"title":       p.Meta.Title,
			"summary":     p.Meta.Summary,
			"publishDate": p.Meta.PublishDate.Format("2006-01-02T15:04:05Z07:00"),
			"tags":        p.Meta.Tags,
			"readingTime": p.Meta.WordCount / 200,
		}
		if p.Meta.Series != "" {
			result[i]["series"] = p.Meta.Series
		}
	}
	return result
}
