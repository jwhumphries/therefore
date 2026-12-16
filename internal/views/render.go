// Package views provides templ templates and rendering utilities.
package views

import (
	"bytes"
	"context"

	"github.com/a-h/templ"
)

// RenderToString renders a templ component to a string.
func RenderToString(ctx context.Context, component templ.Component) (string, error) {
	var buf bytes.Buffer
	if err := component.Render(ctx, &buf); err != nil {
		return "", err
	}
	return buf.String(), nil
}
