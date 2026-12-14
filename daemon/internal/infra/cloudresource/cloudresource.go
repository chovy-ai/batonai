// Package cloudresource downloads cloud resource module files into a local verified cache.
//
// Providers read message attachments from the returned local paths.
package cloudresource

import "context"

// Service is concurrency-safe. Fetch does network and disk IO and must run outside transactions.
type Service interface {
	// Fetch returns the local path of each resource ID, in the given order. A resource already in
	// the local cache is not downloaded again. Others are downloaded through the short-lived access
	// URLs the server signs and checked against their size and SHA-256 before entering the cache.
	// Fetch fails when the cloud server is not configured, a resource is missing on the server or
	// a download does not match; the error is not coded and callers attach their own reason.
	Fetch(ctx context.Context, resourceIDs []string) ([]string, error)
}
