package views

import (
	"bytes"
	"context"
	"strings"

	"github.com/jwhumphries/therefore/internal/renderer"
)

// ShortcodeRenderers returns a map of shortcode renderers for use with the markdown renderer.
func ShortcodeRenderers() map[string]renderer.ShortcodeRenderer {
	s := shortcodes{inline: renderer.NewGoldmarkRenderer()}
	return map[string]renderer.ShortcodeRenderer{
		"figure":            renderFigure,
		"quote":             s.renderQuote,
		"sidenote":          s.renderSidenote,
		"cite":              renderCite,
		"term":              s.renderTerm,
		"parallel":          s.renderParallel,
		"timeline":          renderTimeline,
		"scripture":         s.renderScripture,
		"scripture-compare": s.renderScriptureCompare,
	}
}

// shortcodes holds the goldmark renderer for inline markdown within shortcode content.
type shortcodes struct {
	inline *renderer.GoldmarkRenderer
}

// inlineMarkdown converts inline markdown to HTML, stripping the wrapping <p> tags
func (s shortcodes) inlineMarkdown(content string) string {
	html, err := s.inline.Convert([]byte(content))
	if err != nil {
		return content
	}
	// Strip wrapping <p> tags that goldmark adds
	result := strings.TrimSpace(string(html))
	result = strings.TrimPrefix(result, "<p>")
	result = strings.TrimSuffix(result, "</p>")
	return result
}

func renderFigure(sc renderer.Shortcode, _ *renderer.RenderContext) string {
	var buf bytes.Buffer
	_ = Figure(sc.Attrs["src"], sc.Attrs["caption"], sc.Attrs["alt"]).Render(context.Background(), &buf)
	return buf.String()
}

func (s shortcodes) renderQuote(sc renderer.Shortcode, _ *renderer.RenderContext) string {
	var buf bytes.Buffer
	content := s.inlineMarkdown(sc.Content)
	_ = Quote(sc.Attrs["author"], sc.Attrs["source"], content).Render(context.Background(), &buf)
	return buf.String()
}

func (s shortcodes) renderSidenote(sc renderer.Shortcode, _ *renderer.RenderContext) string {
	var buf bytes.Buffer
	content := s.inlineMarkdown(sc.Content)
	_ = Sidenote(sc.Attrs["id"], content).Render(context.Background(), &buf)
	return buf.String()
}

func (s shortcodes) renderParallel(sc renderer.Shortcode, _ *renderer.RenderContext) string {
	// Split content on "---" delimiter
	parts := strings.SplitN(sc.Content, "---", 2)
	var left, right string
	if len(parts) >= 1 {
		left = s.inlineMarkdown(strings.TrimSpace(parts[0]))
	}
	if len(parts) >= 2 {
		right = s.inlineMarkdown(strings.TrimSpace(parts[1]))
	}

	var buf bytes.Buffer
	_ = Parallel(sc.Attrs["left"], sc.Attrs["right"], left, right).Render(context.Background(), &buf)
	return buf.String()
}

func (s shortcodes) renderTerm(sc renderer.Shortcode, _ *renderer.RenderContext) string {
	var buf bytes.Buffer
	content := s.inlineMarkdown(sc.Content)
	_ = Term(sc.Attrs["word"], sc.Attrs["origin"], content).Render(context.Background(), &buf)
	return buf.String()
}

func renderTimeline(sc renderer.Shortcode, _ *renderer.RenderContext) string {
	var buf bytes.Buffer
	events := ParseTimelineEvents(sc.Content)
	_ = Timeline(sc.Attrs["start"], sc.Attrs["end"], events).Render(context.Background(), &buf)
	return buf.String()
}

func (s shortcodes) renderScripture(sc renderer.Shortcode, _ *renderer.RenderContext) string {
	// Process inline markdown first, then inject verse number <sup> tags
	// so goldmark doesn't strip the raw HTML
	content := s.inlineMarkdown(strings.TrimSpace(sc.Content))
	content = formatVerseNumbers(content)
	content = applyScriptureDropCap(content)
	poetry := sc.Attrs["format"] == "poetry"

	var buf bytes.Buffer
	_ = Scripture(sc.Attrs["ref"], sc.Attrs["version"], content, poetry).Render(context.Background(), &buf)
	return buf.String()
}

func (s shortcodes) renderScriptureCompare(sc renderer.Shortcode, _ *renderer.RenderContext) string {
	// Split content on "---" — first section = pinned, rest = alternates
	sections := strings.Split(sc.Content, "---")
	if len(sections) < 2 {
		return ""
	}

	processSection := func(section string) string {
		content := s.inlineMarkdown(strings.TrimSpace(section))
		content = formatVerseNumbers(content)
		content = applyScriptureDropCap(content)
		return content
	}

	pinnedContent := processSection(sections[0])

	var altContents []string
	for _, section := range sections[1:] {
		altContents = append(altContents, processSection(section))
	}

	// Parse comma-separated alt version names
	var altVersions []string
	if alts := sc.Attrs["alts"]; alts != "" {
		for _, v := range strings.Split(alts, ",") {
			altVersions = append(altVersions, strings.TrimSpace(v))
		}
	}

	// Pad altVersions if fewer names than sections
	for len(altVersions) < len(altContents) {
		altVersions = append(altVersions, "")
	}

	poetry := sc.Attrs["format"] == "poetry"

	var buf bytes.Buffer
	_ = ScriptureCompare(sc.Attrs["ref"], sc.Attrs["pinned"], altVersions, pinnedContent, altContents, poetry).Render(context.Background(), &buf)
	return buf.String()
}

func renderCite(sc renderer.Shortcode, ctx *renderer.RenderContext) string {
	text := sc.Attrs["text"]
	url := sc.Attrs["url"]

	// Check if using an alias from frontmatter citations
	if alias := sc.Attrs["alias"]; alias != "" && ctx != nil && ctx.Citations != nil {
		if citation, ok := ctx.Citations[alias]; ok {
			text = citation.Text
			url = citation.URL
		}
	}

	var buf bytes.Buffer
	_ = CitationRef(text, url).Render(context.Background(), &buf)
	return buf.String()
}
