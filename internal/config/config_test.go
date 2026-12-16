package config

import (
	"path/filepath"
	"strings"
	"testing"

	"github.com/spf13/afero"
	"github.com/spf13/pflag"
)

func testFlags(t *testing.T, args ...string) *pflag.FlagSet {
	t.Helper()
	flags := pflag.NewFlagSet("test", pflag.ContinueOnError)
	flags.String("port", ":8080", "")
	flags.String("log-level", "info", "")
	flags.String("base-url", "http://localhost:8080", "")
	if err := flags.Parse(args); err != nil {
		t.Fatal(err)
	}
	return flags
}

func TestLoad(t *testing.T) {
	defaults := Config{Addr: ":8080", LogLevel: "info", BaseURL: "http://localhost:8080"}
	tests := []struct {
		name    string
		env     map[string]string
		yaml    string
		args    []string
		want    Config
		wantErr string
	}{
		{
			name: "defaults",
			want: defaults,
		},
		{
			name: "fly.toml environment overrides defaults",
			env: map[string]string{
				"THEREFORE_PORT":      ":9000",
				"THEREFORE_LOG_LEVEL": "debug",
				"THEREFORE_BASE_URL":  "https://faith.john-humphries.com",
			},
			want: Config{Addr: ":9000", LogLevel: "debug", BaseURL: "https://faith.john-humphries.com"},
		},
		{
			name: "yaml file overrides defaults",
			yaml: "log_level: warn\nbase_url: https://example.com\n",
			want: Config{Addr: ":8080", LogLevel: "warn", BaseURL: "https://example.com"},
		},
		{
			name: "environment beats yaml",
			env:  map[string]string{"THEREFORE_LOG_LEVEL": "error"},
			yaml: "log_level: warn\n",
			want: Config{Addr: ":8080", LogLevel: "error", BaseURL: "http://localhost:8080"},
		},
		{
			name: "set flags beat environment",
			env:  map[string]string{"THEREFORE_BASE_URL": "https://env.example.com", "THEREFORE_LOG_LEVEL": "warn"},
			args: []string{"--base-url", "https://flag.example.com", "--port", ":7000"},
			want: Config{Addr: ":7000", LogLevel: "warn", BaseURL: "https://flag.example.com"},
		},
		{
			name:    "bad log level",
			env:     map[string]string{"THEREFORE_LOG_LEVEL": "loud"},
			wantErr: `log_level "loud"`,
		},
		{
			name:    "relative base url",
			args:    []string{"--base-url", "faith.example.com"},
			wantErr: `base_url "faith.example.com"`,
		},
		{
			name:    "empty port",
			yaml:    "port: \"\"\n",
			wantErr: "port is required",
		},
		{
			name:    "malformed yaml",
			yaml:    "log_level: [\n",
			wantErr: "read config",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			for k, v := range tt.env {
				t.Setenv(k, v)
			}
			fsys := afero.NewMemMapFs()
			if tt.yaml != "" {
				path, err := filepath.Abs("therefore.yaml")
				if err != nil {
					t.Fatal(err)
				}
				if err := afero.WriteFile(fsys, path, []byte(tt.yaml), 0o600); err != nil {
					t.Fatal(err)
				}
			}

			got, err := Load(fsys, "", testFlags(t, tt.args...))

			if tt.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
					t.Fatalf("Load error = %v, want it to contain %q", err, tt.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatalf("Load: %v", err)
			}
			if got != tt.want {
				t.Fatalf("Load = %+v, want %+v", got, tt.want)
			}
		})
	}
}

func TestLoadWithoutFlags(t *testing.T) {
	cfg, err := Load(afero.NewMemMapFs(), "", nil)
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if cfg.Addr != ":8080" {
		t.Fatalf("Addr = %q, want :8080", cfg.Addr)
	}
}

func TestLoadExplicitFileMustExist(t *testing.T) {
	if _, err := Load(afero.NewMemMapFs(), "/etc/therefore/missing.yaml", nil); err == nil {
		t.Fatal("Load of a missing --config file succeeded, want an error")
	}
}

func TestLoadExplicitFile(t *testing.T) {
	fsys := afero.NewMemMapFs()
	path := "/etc/therefore/custom.yml"
	if err := afero.WriteFile(fsys, path, []byte("port: :7000\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	cfg, err := Load(fsys, path, nil)
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if cfg.Addr != ":7000" {
		t.Fatalf("Addr = %q, want :7000", cfg.Addr)
	}
}

func TestLevel(t *testing.T) {
	cfg := Config{LogLevel: "debug"}
	if got := cfg.Level().String(); got != "DEBUG" {
		t.Fatalf("Level = %s, want DEBUG", got)
	}
}
