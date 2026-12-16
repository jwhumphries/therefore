package main

import (
	"context"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"

	"github.com/jwhumphries/therefore/internal/config"
	"github.com/jwhumphries/therefore/internal/content"
	"github.com/jwhumphries/therefore/internal/handlers"
	"github.com/jwhumphries/therefore/internal/static"
	"github.com/jwhumphries/therefore/version"
)

func runServer(ctx context.Context, logger *slog.Logger, cfg config.Config) error {
	ctx, stop := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)
	defer stop()

	store, err := newContentStore()
	if err != nil {
		return err
	}
	dist, err := fs.Sub(static.DistFS, "dist")
	if err != nil {
		return fmt.Errorf("loading static assets: %w", err)
	}
	e, err := newServer(logger, cfg, store, dist)
	if err != nil {
		return err
	}

	logger.Info("starting server", "addr", cfg.Addr, "version", version.Version)
	return echo.StartConfig{
		Address:         cfg.Addr,
		HideBanner:      true,
		HidePort:        true,
		GracefulTimeout: 10 * time.Second,
		BeforeServeFunc: func(s *http.Server) error {
			s.ReadHeaderTimeout = 10 * time.Second
			return nil
		},
	}.Start(ctx, e)
}

// newServer builds Echo with its middleware and the one route table. It has
// no side effects, so tests build it too.
func newServer(logger *slog.Logger, cfg config.Config, store content.ContentStore, dist fs.FS) (*echo.Echo, error) {
	e := echo.NewWithConfig(echo.Config{
		Logger:           logger,
		HTTPErrorHandler: handlers.ErrorHandler(logger),
		IPExtractor:      echo.ExtractIPFromXFFHeader(),
	})

	spa, err := handlers.NewSPAHandler(dist)
	if err != nil {
		return nil, fmt.Errorf("initializing SPA handler: %w", err)
	}

	e.Use(middleware.Recover())
	e.Use(middleware.RequestID())
	e.Use(requestLogger(logger))
	e.Use(middleware.Gzip())
	e.Use(middleware.Secure())

	e.GET("/healthz", healthHandler)

	api := handlers.NewAPIHandler(store)
	apiGroup := e.Group("/api")
	apiGroup.GET("/posts", api.ListPosts)
	apiGroup.GET("/posts/:slug", api.GetPost)
	apiGroup.GET("/tags", api.ListTags)
	apiGroup.GET("/series", api.ListSeries)
	apiGroup.RouteNotFound("/*", func(*echo.Context) error { return echo.ErrNotFound })

	// Post bundle assets (images, etc.)
	e.GET("/posts/:slug/:filename", api.GetPostAsset)

	e.GET("/robots.txt", handlers.RobotsTxtHandler(cfg.BaseURL))
	e.GET("/sitemap.xml", handlers.SitemapHandler(store, cfg.BaseURL))

	e.GET("/assets/*", spa.ServeAssets())
	// SPA fallback: pre-rendered SSG pages, then index.html for client-side routing.
	e.GET("/*", spa.Handler())
	return e, nil
}

func healthHandler(c *echo.Context) error {
	return c.JSON(http.StatusOK, map[string]string{"status": "ok"})
}

func requestLogger(logger *slog.Logger) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			req := c.Request()
			if req.URL.Path == "/healthz" {
				return next(c)
			}
			// Snapshot before next: the SPA fallback may rewrite the path.
			method, path, start := req.Method, req.URL.Path, time.Now()
			err := next(c)
			_, status := echo.ResolveResponseStatus(c.Response(), err)
			logger.Info("request",
				"method", method,
				"path", path,
				"status", status,
				"duration", time.Since(start).String(),
				"requestId", c.Response().Header().Get(echo.HeaderXRequestID),
			)
			return err
		}
	}
}
