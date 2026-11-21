// Package trace tracks daemon request context with W3C trace propagation.
package trace

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"

	"go.opentelemetry.io/otel/propagation"
	sdk "go.opentelemetry.io/otel/sdk/trace"
	"go.opentelemetry.io/otel/trace"
)

// Header is the response metadata key used by tools to find daemon access logs.
const Header = "X-Trace-Id"

// Tracer creates request spans bound to one daemon instance.
type Tracer interface {
	Start(context.Context, string, http.Header) (context.Context, trace.Span)
}

type session struct{ tracer trace.Tracer }

// New creates a tracer without registering a global provider or configuring an exporter.
func New() Tracer {
	provider := sdk.NewTracerProvider()
	return session{tracer: provider.Tracer("batonai.daemon")}
}

func (s session) Start(ctx context.Context, name string, header http.Header) (context.Context, trace.Span) {
	ctx = (propagation.TraceContext{}).Extract(ctx, propagation.HeaderCarrier(header))
	return s.tracer.Start(ctx, name, trace.WithSpanKind(trace.SpanKindServer))
}

// ID returns the current trace ID or an empty string for untraced work.
func ID(ctx context.Context) string {
	span := trace.SpanContextFromContext(ctx)
	if !span.IsValid() {
		return ""
	}
	return span.TraceID().String()
}

// Parent serializes the current span to the traceparent value inherited by child processes.
func Parent(ctx context.Context) string {
	carrier := propagation.MapCarrier{}
	(propagation.TraceContext{}).Inject(ctx, carrier)
	return carrier.Get("traceparent")
}

// WithParent carries a request's span into lifetime-owned background work.
func WithParent(ctx context.Context, parent string) context.Context {
	return (propagation.TraceContext{}).Extract(ctx, propagation.MapCarrier{"traceparent": parent})
}

type handler struct{ next slog.Handler }

// WithContext adds trace and span IDs to records written with the supplied context.
func WithContext(next slog.Handler) slog.Handler { return handler{next: next} }

func (h handler) Enabled(ctx context.Context, level slog.Level) bool {
	return h.next.Enabled(ctx, level)
}

//nolint:gocritic // The slog.Handler interface requires a slog.Record value.
func (h handler) Handle(ctx context.Context, record slog.Record) error {
	if span := trace.SpanContextFromContext(ctx); span.IsValid() {
		record.AddAttrs(slog.String("trace_id", span.TraceID().String()), slog.String("span_id", span.SpanID().String()))
	}
	if err := h.next.Handle(ctx, record); err != nil {
		return fmt.Errorf("write traced log: %w", err)
	}
	return nil
}

func (h handler) WithAttrs(attrs []slog.Attr) slog.Handler { return handler{h.next.WithAttrs(attrs)} }

func (h handler) WithGroup(name string) slog.Handler { return handler{h.next.WithGroup(name)} }
