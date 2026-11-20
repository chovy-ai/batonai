package errs

var (
	// ErrInternal represents failures without a registered business code.
	ErrInternal = New(100001, "internal", "internal error")
	// ErrInvalidArgument represents invalid request input.
	ErrInvalidArgument = New(100002, "invalid_argument", "invalid argument")
	// ErrUnauthenticated represents missing or invalid credentials.
	ErrUnauthenticated = New(100003, "unauthenticated", "authentication required")
	// ErrForbidden represents a disallowed origin or host.
	ErrForbidden = New(100004, "forbidden", "origin or host is not allowed")
	// ErrMethodNotFound represents an unknown RPC method.
	ErrMethodNotFound = New(100005, "method_not_found", "method not found")
	// ErrTimeout represents an expired request deadline.
	ErrTimeout = New(100006, "timeout", "request timed out")
	// ErrCancelled represents a cancelled request.
	ErrCancelled = New(100007, "cancelled", "request cancelled")
	// ErrUnavailable represents an unreachable or stopping service.
	ErrUnavailable = New(100008, "unavailable", "service unavailable")
)
