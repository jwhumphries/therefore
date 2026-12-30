// Package renderer provides the Goldmark-based markdown rendering pipeline.
package renderer

import (
	"bytes"

	"github.com/yuin/goldmark/v2/extension"
	"github.com/yuin/goldmark/v2/parser"
	"github.com/yuin/goldmark/v2/renderer/html"

	highlighting "github.com/yuin/goldmark-highlighting/v3"
)

// GoldmarkRenderer wraps the goldmark parser and HTML renderer.
type GoldmarkRenderer struct {
	parser parser.Parser
	html   html.Renderer
}

// NewGoldmarkRenderer creates a new Goldmark-based markdown renderer.
func NewGoldmarkRenderer() *GoldmarkRenderer {
	return &GoldmarkRenderer{
		parser: parser.New(
			parser.WithExtensions(
				extension.NewGFMParser(),
				extension.NewTypographerParser(),
				extension.NewFootnoteParser(),
				highlighting.NewParser(),
			),
			parser.WithAutoHeadingID(),
		),
		html: html.New(
			html.WithExtensions(
				extension.NewGFMHTMLRenderer(),
				extension.NewFootnoteHTMLRenderer(),
				highlighting.NewHTMLRenderer(highlighting.WithStyle("dracula")),
			),
			html.WithUnsafe(), // Allow raw HTML in markdown
		),
	}
}

// Convert converts markdown to HTML without shortcode processing.
func (g *GoldmarkRenderer) Convert(source []byte) ([]byte, error) {
	var buf bytes.Buffer
	if err := g.html.Render(&buf, source, g.parser.Parse(source)); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}
