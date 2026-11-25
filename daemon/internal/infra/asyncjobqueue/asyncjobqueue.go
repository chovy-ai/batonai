// Package asyncjobqueue runs daemon jobs in order per key, with bounded global concurrency.
package asyncjobqueue

import "context"

// Service queues a job. Jobs get the daemon lifetime context. The queue logs failures and
// work dropped on shutdown. Enqueue can be called concurrently.
type Service interface {
	Enqueue(key string, fn func(context.Context) error)
}
