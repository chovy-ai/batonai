// Command goarch checks Go module, layer, DAG, SQL ownership, and migration boundaries.
package main

import (
	"context"
	"flag"
	"fmt"
	"os"

	"github.com/chovy-ai/batonai/devtools/internal/archcheck"
)

func main() {
	root := flag.String("root", ".", "repository root directory")
	skipMigrations := flag.Bool("skip-migrations", false, "skip git-based migration immutability check")
	flag.Parse()

	violations, err := archcheck.RunWithOptions(context.Background(), *root, archcheck.Options{
		SkipMigrations: *skipMigrations,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "goarch failed: %v\n", err)
		os.Exit(1)
	}
	if len(violations) > 0 {
		for _, v := range violations {
			fmt.Fprintln(os.Stderr, v.String())
		}
		os.Exit(1)
	}
	fmt.Println("Go architecture checks passed.")
}
