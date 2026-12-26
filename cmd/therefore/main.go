// Package main is the entry point for the therefore CLI.
package main

import (
	"context"
	"fmt"
	"io/fs"
	"log/slog"
	"os"

	// The release image has no zoneinfo; fly.toml sets TZ.
	_ "time/tzdata"

	"github.com/spf13/afero"
	"github.com/spf13/cobra"

	embeddedcontent "github.com/jwhumphries/therefore/content"
	"github.com/jwhumphries/therefore/internal/config"
	"github.com/jwhumphries/therefore/internal/content"
	"github.com/jwhumphries/therefore/internal/renderer"
	"github.com/jwhumphries/therefore/internal/views"
	"github.com/jwhumphries/therefore/version"
)

func main() {
	if err := newRootCmd(afero.NewOsFs()).ExecuteContext(context.Background()); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func newRootCmd(fsys afero.Fs) *cobra.Command {
	var configFile string
	cmd := &cobra.Command{
		Use:           "therefore",
		Short:         "A philosophy/theology blog platform",
		Long:          `Therefore is a blog platform for philosophy and theology content, built with Go + templ backend and React + DaisyUI frontend.`,
		Version:       version.Version,
		SilenceUsage:  true,
		SilenceErrors: true,
		Args:          cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			cfg, logger, err := setup(cmd, fsys, configFile)
			if err != nil {
				return err
			}
			return runServer(cmd.Context(), logger, cfg)
		},
	}
	flags := cmd.PersistentFlags()
	flags.StringVar(&configFile, "config", "", "yaml config file (default ./therefore.yaml if present)")
	flags.String("port", ":8080", "server address")
	flags.String("log-level", "info", "log level (debug, info, warn, error)")
	flags.String("base-url", "http://localhost:8080", "public base URL for sitemap and SEO")

	cmd.AddCommand(newSSGCmd(fsys, &configFile))
	return cmd
}

// setup loads the config and builds the one logger every command uses.
func setup(cmd *cobra.Command, fsys afero.Fs, configFile string) (config.Config, *slog.Logger, error) {
	cfg, err := config.Load(fsys, configFile, cmd.Flags())
	if err != nil {
		return config.Config{}, nil, err
	}
	logger := slog.New(slog.NewJSONHandler(cmd.OutOrStdout(), &slog.HandlerOptions{Level: cfg.Level()}))
	return cfg, logger, nil
}

func newContentStore() (content.ContentStore, error) {
	postsSubFS, err := fs.Sub(embeddedcontent.PostsFS, "posts")
	if err != nil {
		return nil, fmt.Errorf("loading embedded posts: %w", err)
	}
	return content.NewEmbeddedStore(afero.FromIOFS{FS: postsSubFS}, renderer.New(views.ShortcodeRenderers()))
}
