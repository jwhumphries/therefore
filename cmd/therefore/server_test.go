package main

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/labstack/echo/v5"
	"github.com/spf13/afero"

	"github.com/jwhumphries/therefore/internal/config"
	"github.com/jwhumphries/therefore/internal/content"
)

var testConfig = config.Config{Addr: ":0", LogLevel: "info", BaseURL: "https://example.com"}

type testApp struct {
	e    *echo.Echo
	logs *bytes.Buffer
}

func newTestApp(t *testing.T, store content.ContentStore) testApp {
	t.Helper()
	logs := &bytes.Buffer{}
	logger := slog.New(slog.NewJSONHandler(logs, nil))
	dist := fstest.MapFS{
		"index.html":           {Data: []byte("<html>app shell</html>")},
		"posts/index.html":     {Data: []byte("<html>ssg posts</html>")},
		"assets/index-1.js":    {Data: []byte("console.log('hi')")},
		"about/index.html":     {Data: []byte("<html>ssg about</html>")},
		"posts/welcome.html":   {Data: []byte("<html>ssg welcome</html>")},
		"tags/index.html":      {Data: []byte("<html>ssg tags</html>")},
		"series/index.html":    {Data: []byte("<html>ssg series</html>")},
		"tags/philosophy.html": {Data: []byte("<html>ssg philosophy</html>")},
	}
	e, err := newServer(logger, testConfig, store, dist)
	if err != nil {
		t.Fatalf("newServer: %v", err)
	}
	return testApp{e: e, logs: logs}
}

func newEmbeddedTestApp(t *testing.T) testApp {
	t.Helper()
	store, err := newContentStore()
	if err != nil {
		t.Fatalf("newContentStore: %v", err)
	}
	return newTestApp(t, store)
}

func (a testApp) do(method, path string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	a.e.ServeHTTP(rec, httptest.NewRequest(method, path, nil))
	return rec
}

func TestRoutes(t *testing.T) {
	app := newEmbeddedTestApp(t)

	tests := []struct {
		method     string
		path       string
		wantStatus int
		wantType   string
		wantBody   string
	}{
		{http.MethodGet, "/healthz", http.StatusOK, echo.MIMEApplicationJSON, `{"status":"ok"}`},
		{http.MethodGet, "/api/posts?limit=1", http.StatusOK, echo.MIMEApplicationJSON, `"total":`},
		{http.MethodGet, "/api/posts/welcome", http.StatusOK, echo.MIMEApplicationJSON, `"htmlContent":`},
		{http.MethodGet, "/api/posts/nope", http.StatusNotFound, echo.MIMEApplicationJSON, `{"message":"post not found"}`},
		{http.MethodGet, "/api/tags", http.StatusOK, echo.MIMEApplicationJSON, `"tag":`},
		{http.MethodGet, "/api/series", http.StatusOK, echo.MIMEApplicationJSON, `"series":`},
		{http.MethodGet, "/api/nope", http.StatusNotFound, echo.MIMEApplicationJSON, `{"message":"Not Found"}`},
		{http.MethodPost, "/api/posts/nope/deeper", http.StatusNotFound, echo.MIMEApplicationJSON, `{"message":"Not Found"}`},
		{http.MethodGet, "/robots.txt", http.StatusOK, "text/plain", "Sitemap: https://example.com/sitemap.xml"},
		{http.MethodGet, "/sitemap.xml", http.StatusOK, "application/xml", "<loc>https://example.com/posts/welcome</loc>"},
		{http.MethodGet, "/assets/index-1.js", http.StatusOK, "text/javascript", "console.log"},
		{http.MethodGet, "/posts", http.StatusOK, "text/html", "ssg posts"},
		{http.MethodGet, "/posts/welcome", http.StatusOK, "text/html", "ssg welcome"},
		{http.MethodGet, "/tags/philosophy", http.StatusOK, "text/html", "ssg philosophy"},
		{http.MethodGet, "/about", http.StatusOK, "text/html", "ssg about"},
		{http.MethodGet, "/some/client/route", http.StatusOK, "text/html", "app shell"},
	}
	for _, tt := range tests {
		t.Run(tt.method+" "+tt.path, func(t *testing.T) {
			rec := app.do(tt.method, tt.path)

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d (body %s)", rec.Code, tt.wantStatus, rec.Body)
			}
			if ct := rec.Header().Get(echo.HeaderContentType); !strings.HasPrefix(ct, tt.wantType) {
				t.Fatalf("Content-Type = %q, want %q", ct, tt.wantType)
			}
			if !strings.Contains(rec.Body.String(), tt.wantBody) {
				t.Fatalf("body = %s, want it to contain %s", rec.Body, tt.wantBody)
			}
		})
	}
}

func TestHealthzIsNotRequestLogged(t *testing.T) {
	app := newEmbeddedTestApp(t)

	app.do(http.MethodGet, "/healthz")
	app.do(http.MethodGet, "/api/tags")

	logs := app.logs.String()
	if strings.Contains(logs, "/healthz") {
		t.Fatalf("healthz was request-logged: %s", logs)
	}
	if !strings.Contains(logs, `"msg":"request","method":"GET","path":"/api/tags","status":200`) {
		t.Fatalf("request log missing /api/tags: %s", logs)
	}
}

type failingStore struct{ content.ContentStore }

var errStoreDown = errors.New("store is down")

func (failingStore) ListPosts(context.Context, content.ListOptions) ([]*content.Post, int, error) {
	return nil, 0, errStoreDown
}

func TestServerErrorIsLoggedWithCause(t *testing.T) {
	app := newTestApp(t, failingStore{})

	rec := app.do(http.MethodGet, "/api/posts")

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"message":"failed to list posts"}` {
		t.Fatalf("body = %s, want the generic message", got)
	}
	logs := app.logs.String()
	if !strings.Contains(logs, `"msg":"request failed"`) || !strings.Contains(logs, "store is down") {
		t.Fatalf("5xx not logged with its cause: %s", logs)
	}
}

func TestVersionFlag(t *testing.T) {
	cmd := newRootCmd(afero.NewMemMapFs())
	out := &bytes.Buffer{}
	cmd.SetOut(out)
	cmd.SetArgs([]string{"--version"})

	if err := cmd.Execute(); err != nil {
		t.Fatalf("--version: %v", err)
	}
	if got := out.String(); got != "therefore version dev\n" {
		t.Fatalf("--version printed %q", got)
	}
}

func TestSetupAppliesLogLevel(t *testing.T) {
	cmd := newRootCmd(afero.NewMemMapFs())
	if err := cmd.ParseFlags([]string{"--log-level", "warn"}); err != nil {
		t.Fatal(err)
	}

	_, logger, err := setup(cmd, afero.NewMemMapFs(), "")
	if err != nil {
		t.Fatalf("setup: %v", err)
	}

	if logger.Enabled(t.Context(), slog.LevelInfo) || !logger.Enabled(t.Context(), slog.LevelWarn) {
		t.Fatal("logger does not apply log_level warn")
	}
}

func TestSSGCommand(t *testing.T) {
	fsys := afero.NewMemMapFs()
	if err := afero.WriteFile(fsys, "/dist/index.html", []byte(`<script type="module" src="/assets/index-1.js"></script>`), 0o644); err != nil {
		t.Fatal(err)
	}
	cmd := newRootCmd(fsys)
	out := &bytes.Buffer{}
	cmd.SetOut(out)
	cmd.SetArgs([]string{"ssg", "--output", "/dist", "--base-url", "https://faith.example.com", "--log-level", "debug"})

	if err := cmd.ExecuteContext(t.Context()); err != nil {
		t.Fatalf("ssg: %v", err)
	}

	page, err := afero.ReadFile(fsys, "/dist/posts/welcome.html")
	if err != nil {
		t.Fatalf("welcome page not generated: %v", err)
	}
	if !strings.Contains(string(page), "https://faith.example.com/posts/welcome") {
		t.Fatal("welcome page does not use --base-url")
	}
	if !strings.Contains(out.String(), `"msg":"generated page"`) {
		t.Fatalf("debug logs missing at --log-level debug: %s", out)
	}
}

func TestSSGCommandNeedsViteBuild(t *testing.T) {
	cmd := newRootCmd(afero.NewMemMapFs())
	cmd.SetOut(&bytes.Buffer{})
	cmd.SetArgs([]string{"ssg", "--output", "/dist"})

	if err := cmd.ExecuteContext(t.Context()); err == nil || !strings.Contains(err.Error(), "run Vite build first") {
		t.Fatalf("ssg error = %v, want the missing output directory", err)
	}
}
