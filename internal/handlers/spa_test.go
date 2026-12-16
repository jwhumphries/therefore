package handlers

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"testing/fstest"

	"github.com/labstack/echo/v5"
)

func TestSPAWithoutBuildIsNotFound(t *testing.T) {
	spa, err := NewSPAHandler(fstest.MapFS{".gitkeep": {Data: nil}})
	if err != nil {
		t.Fatalf("NewSPAHandler without index.html: %v", err)
	}
	e := echo.New()
	e.GET("/*", spa.Handler())

	for _, path := range []string{"/", "/posts/some-post", "/somewhere"} {
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusNotFound {
			t.Errorf("GET %s = %d, want 404 when the frontend is not built", path, rec.Code)
		}
	}
}

func TestSPAWithBuildFallsBackToIndex(t *testing.T) {
	spa, err := NewSPAHandler(fstest.MapFS{"index.html": {Data: []byte("<html>app shell</html>")}})
	if err != nil {
		t.Fatalf("NewSPAHandler: %v", err)
	}
	e := echo.New()
	e.GET("/*", spa.Handler())

	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/somewhere", nil))
	if rec.Code != http.StatusOK || rec.Body.String() != "<html>app shell</html>" {
		t.Fatalf("GET /somewhere = %d %q, want the app shell", rec.Code, rec.Body)
	}
}
