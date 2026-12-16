package main

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/spf13/afero"
	"github.com/spf13/cobra"

	"github.com/jwhumphries/therefore/internal/config"
	"github.com/jwhumphries/therefore/internal/ssg"
)

func newSSGCmd(fsys afero.Fs, configFile *string) *cobra.Command {
	var outDir string
	cmd := &cobra.Command{
		Use:   "ssg",
		Short: "Generate static HTML pages for SEO",
		Long: `Generate static HTML pages at build time for SEO.

This command reads the content store and Vite's built assets, then generates
pre-rendered HTML pages for all routes. These pages include full content for
search engine crawlers while maintaining the React SPA experience for users
with JavaScript enabled.

The generated pages are written to the same directory as Vite's output
(internal/static/dist by default), so they get embedded into the binary.`,
		Args: cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			cfg, logger, err := setup(cmd, fsys, *configFile)
			if err != nil {
				return err
			}
			return runSSG(cmd.Context(), fsys, logger, cfg, outDir)
		},
	}
	cmd.Flags().StringVar(&outDir, "output", "internal/static/dist", "output directory for generated files")
	return cmd
}

func runSSG(ctx context.Context, fsys afero.Fs, logger *slog.Logger, cfg config.Config, outDir string) error {
	if ok, err := afero.DirExists(fsys, outDir); err != nil || !ok {
		return fmt.Errorf("output directory %s does not exist; run Vite build first", outDir)
	}

	store, err := newContentStore()
	if err != nil {
		return fmt.Errorf("initializing content store: %w", err)
	}

	if err := ssg.New(fsys, logger, store, cfg.BaseURL, outDir).Generate(ctx); err != nil {
		return fmt.Errorf("generating static pages: %w", err)
	}
	return nil
}
