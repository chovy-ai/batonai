// Package persistence stores delegation metadata and participates in the shared transaction.
package persistence

import "fmt"

func operationError(operation string, err error) error {
	if err == nil {
		return nil
	}
	return fmt.Errorf("%s: %w", operation, err)
}
