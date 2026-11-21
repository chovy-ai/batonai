# Asynchronous job queue

Jobs execute in submission order for each key. Distinct keys can run in parallel, with at most eight active jobs across the daemon. A job receives the queue lifetime context. The conversation service transfers the originating request's trace context into that context.

Failures and panics are logged. When the daemon stops, the queue cancels active jobs, logs dropped jobs, and waits for workers within the shutdown budget.
