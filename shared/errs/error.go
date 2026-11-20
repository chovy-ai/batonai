// Package errs defines immutable, coded errors shared by the daemon and server.
package errs

import (
	"errors"
	"fmt"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
)

const modulePath = "github.com/chovy-ai/batonai/"

// Error is a sentinel with a stable code and optional per-occurrence log fields.
type Error struct {
	code   int32
	reason string
	msg    string
	source string
	at     string
	fields []any
}

// New defines a package-level sentinel. All arguments must be literals.
func New(code int32, reason, msg string) *Error {
	source := ""
	if pc, _, _, ok := runtime.Caller(1); ok {
		source = callerPackage(pc)
	}
	return &Error{code: code, reason: reason, msg: msg, source: source}
}

// Code returns the stable numeric business code.
func (e *Error) Code() int32 { return e.code }

// Reason returns the code's stable name for logging.
func (e *Error) Reason() string { return e.reason }

// Source identifies the package that defined the sentinel.
func (e *Error) Source() string { return e.source }

// At identifies the file and line of the last With call, if any.
func (e *Error) At() string { return e.at }

// Fields returns a copy of the occurrence's log fields.
func (e *Error) Fields() []any { return slices.Clone(e.fields) }

func (e *Error) Error() string { return e.msg }

// With returns a copy with the call site and log fields. Keys must be strings.
func (e *Error) With(keyValues ...any) *Error {
	occurrence := *e
	occurrence.fields = append(slices.Clone(e.fields), keyValues...)
	if pc, file, line, ok := runtime.Caller(1); ok {
		if pkg := callerPackage(pc); pkg != "" {
			file = pkg + "/" + filepath.Base(file)
		}
		occurrence.at = fmt.Sprintf("%s:%d", file, line)
	}
	return &occurrence
}

// Is matches sentinels and their copies by code.
func (e *Error) Is(target error) bool {
	coded, ok := target.(*Error)
	return ok && coded != nil && e.code == coded.code
}

// Find returns the first coded error in the error chain.
func Find(err error) (*Error, bool) {
	return errors.AsType[*Error](err)
}

func callerPackage(pc uintptr) string {
	function := runtime.FuncForPC(pc)
	if function == nil {
		return ""
	}
	name, found := strings.CutPrefix(function.Name(), modulePath)
	if !found {
		return ""
	}
	dir, pkg := filepath.Split(name)
	pkg, _, _ = strings.Cut(pkg, ".")
	return dir + pkg
}
