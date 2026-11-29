package envelope_test

import (
	"encoding/json"
	"testing"

	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"

	"github.com/chovy-ai/batonai/shared/envelope"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	_ "github.com/chovy-ai/batonai/shared/gen/batonai/server/v1"
)

func TestResponseDescriptors(t *testing.T) {
	t.Parallel()
	for _, name := range []protoreflect.FullName{"batonai.daemon.v1", "batonai.server.v1"} {
		methods := 0
		protoregistry.GlobalFiles.RangeFilesByPackage(name, func(file protoreflect.FileDescriptor) bool {
			for i := range file.Services().Len() {
				service := file.Services().Get(i)
				for j := range service.Methods().Len() {
					methods++
					checkMethod(t, service.Methods().Get(j))
				}
			}
			return true
		})
		if methods == 0 {
			t.Errorf("no methods found in %s", name)
		}
	}
}

func checkMethod(t *testing.T, method protoreflect.MethodDescriptor) {
	t.Helper()
	if method.IsStreamingClient() || method.IsStreamingServer() {
		t.Errorf("%s must be unary", method.FullName())
	}
	response := method.Output()
	fields := response.Fields()
	stem := method.Name()
	if response.Name() == method.Parent().Name()+method.Name()+"Response" && hasMethodCollision(method) {
		stem = method.Parent().Name() + method.Name()
	}
	if response.Name() != stem+"Response" || fields.Len() != 4 {
		t.Errorf("%s output %s must be its own Response with exactly four fields", method.FullName(), response.FullName())
	}
	for i, want := range []struct {
		name protoreflect.Name
		kind protoreflect.Kind
	}{
		{"code", protoreflect.Int32Kind},
		{"msg", protoreflect.StringKind},
		{"trace_id", protoreflect.StringKind},
		{"data", protoreflect.MessageKind},
	} {
		field := fields.ByNumber(protoreflect.FieldNumber(i + 1))
		if field == nil || field.Name() != want.name || field.Kind() != want.kind ||
			field.Cardinality() != protoreflect.Optional || field.ContainingOneof() != nil || field.HasOptionalKeyword() {
			t.Errorf("%s: field %d must be singular %s %s", response.FullName(), i+1, want.kind, want.name)
			continue
		}
		if want.name == "data" {
			data := field.Message()
			if data.FullName() != "google.protobuf.Empty" &&
				(data.Name() != stem+"Data" || data.ParentFile() != response.ParentFile()) {
				t.Errorf("%s data must be %sData in the same file or google.protobuf.Empty", response.FullName(), stem)
			}
		}
	}
}

func hasMethodCollision(method protoreflect.MethodDescriptor) bool {
	count := 0
	protoregistry.GlobalFiles.RangeFilesByPackage(method.ParentFile().Package(), func(file protoreflect.FileDescriptor) bool {
		for i := range file.Services().Len() {
			if file.Services().Get(i).Methods().ByName(method.Name()) != nil {
				count++
			}
		}
		return true
	})
	return count > 1
}

func TestFillClearsDataOnFailure(t *testing.T) {
	t.Parallel()
	message := &daemonv1.IssueStreamTicketResponse{Data: &daemonv1.IssueStreamTicketData{Ticket: "fixture"}}
	envelope.Fill(message, 0, "ok", "trace")
	if message.GetCode() != 0 || message.GetMsg() != "ok" || message.GetTraceId() != "trace" || message.GetData().GetTicket() != "fixture" {
		t.Fatalf("unexpected success: %v", message)
	}
	envelope.Fill(message, 100001, "internal error", "trace")
	data, err := (protojson.MarshalOptions{EmitUnpopulated: true, UseProtoNames: true}).Marshal(message)
	if err != nil {
		t.Fatal(err)
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(data, &fields); err != nil || string(fields["data"]) != "null" || string(fields["code"]) != "100001" {
		t.Fatalf("unexpected failure: %s (%v)", data, err)
	}
}
