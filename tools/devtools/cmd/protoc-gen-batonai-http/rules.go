package main

import (
	"errors"
	"fmt"
	"path"
	"regexp"
	"strings"

	"google.golang.org/genproto/googleapis/api/annotations"
	"google.golang.org/protobuf/compiler/protogen"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"

	httpv1 "github.com/chovy-ai/batonai/shared/gen/batonai/http/v1"
)

var (
	literalSegment  = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*$`)
	variableSegment = regexp.MustCompile(`^\{([a-z][a-z0-9_]*)\}$`)
)

// endpoint is one validated google.api.http binding of a unary method.
type endpoint struct {
	method *protogen.Method
	verb   string
	route  string   // Hertz route pattern, e.g. /v1/things/:thing_id
	params []string // path parameters in route order; each names a scalar request field
	body   bool     // body: "*" — the JSON body fills the request; otherwise the query string does
}

// uplinkEndpoint is one validated batonai.http.v1.ws_uplink binding of a unary method.
type uplinkEndpoint struct {
	method *protogen.Method
	route  string
}

type service struct {
	service   *protogen.Service
	endpoints []endpoint
	uplinks   []uplinkEndpoint
}

// collectServices validates the public/internal split of one file and returns its public services.
// *_service.proto files must annotate every method; *_internal.proto files must annotate none.
func collectServices(file *protogen.File) ([]service, error) {
	name := file.Desc.Path()
	base := path.Base(name)
	public := strings.HasSuffix(base, "_service.proto")
	internal := strings.HasSuffix(base, "_internal.proto")
	if len(file.Services) > 0 && !public && !internal {
		return nil, fmt.Errorf("%s: a file that declares services must be named *_service.proto (public) or *_internal.proto", name)
	}
	seen := map[string]string{}
	var out []service
	for _, svc := range file.Services {
		current, err := collectService(name, svc, internal, seen)
		if err != nil {
			return nil, err
		}
		if public {
			out = append(out, current)
		}
	}
	return out, nil
}

// collectService validates one service's methods; seen tracks "VERB route" bindings across the file.
func collectService(file string, svc *protogen.Service, internal bool, seen map[string]string) (service, error) {
	current := service{service: svc}
	for _, method := range svc.Methods {
		if err := collectMethod(&current, file, svc, method, internal, seen); err != nil {
			return service{}, err
		}
	}
	return current, nil
}

func collectMethod(current *service, file string, svc *protogen.Service, method *protogen.Method, internal bool, seen map[string]string) error {
	rule, ok := proto.GetExtension(method.Desc.Options(), annotations.E_Http).(*annotations.HttpRule)
	if !ok {
		rule = nil
	}
	uplink, ok := proto.GetExtension(method.Desc.Options(), httpv1.E_WsUplink).(*httpv1.WebSocketUplinkRule)
	if !ok {
		uplink = nil
	}
	where := fmt.Sprintf("%s: %s.%s", file, svc.Desc.Name(), method.Desc.Name())
	if internal {
		if rule != nil || uplink != nil {
			return fmt.Errorf("%s: internal methods must not declare google.api.http or batonai.http.v1.ws_uplink", where)
		}
		return nil
	}
	if rule != nil && uplink != nil {
		return fmt.Errorf("%s: public methods cannot declare both google.api.http and batonai.http.v1.ws_uplink", where)
	}
	if uplink != nil {
		ep, err := parseUplink(method, uplink)
		if err != nil {
			return fmt.Errorf("%s: %w", where, err)
		}
		if err := claimRoute(seen, "GET "+ep.route, where, string(method.Desc.Name())); err != nil {
			return err
		}
		current.uplinks = append(current.uplinks, ep)
		return nil
	}
	ep, err := parseEndpoint(method, rule)
	if err != nil {
		return fmt.Errorf("%s: %w", where, err)
	}
	if err := claimRoute(seen, ep.verb+" "+ep.route, where, string(method.Desc.Name())); err != nil {
		return err
	}
	current.endpoints = append(current.endpoints, ep)
	return nil
}

func claimRoute(seen map[string]string, key, where, methodName string) error {
	if other, dup := seen[key]; dup {
		return fmt.Errorf("%s: %s is already bound by %s", where, key, other)
	}
	seen[key] = methodName
	return nil
}

func parseUplink(method *protogen.Method, rule *httpv1.WebSocketUplinkRule) (uplinkEndpoint, error) {
	if method.Desc.IsStreamingClient() || method.Desc.IsStreamingServer() {
		return uplinkEndpoint{}, errors.New("ws_uplink methods must be unary")
	}
	route, params, err := parseTemplate(method.Input, rule.GetPath())
	if err != nil {
		return uplinkEndpoint{}, err
	}
	if len(params) > 0 {
		return uplinkEndpoint{}, fmt.Errorf("ws_uplink path %q must not contain path parameters", rule.GetPath())
	}
	return uplinkEndpoint{method: method, route: route}, nil
}

func parseEndpoint(method *protogen.Method, rule *annotations.HttpRule) (endpoint, error) {
	if rule == nil {
		return endpoint{}, errors.New("public methods must declare google.api.http; move internal methods to *_internal.proto")
	}
	if method.Desc.IsStreamingClient() || method.Desc.IsStreamingServer() {
		return endpoint{}, errors.New("public methods must be unary")
	}
	if len(rule.GetAdditionalBindings()) > 0 || rule.GetResponseBody() != "" {
		return endpoint{}, errors.New("additional_bindings and response_body are not supported")
	}
	verb, template := httpPattern(rule)
	if verb == "" {
		return endpoint{}, errors.New("use one of get, post, put, patch or delete")
	}
	ep := endpoint{method: method, verb: verb}
	switch rule.GetBody() {
	case "":
	case "*":
		if verb == "GET" || verb == "DELETE" {
			return endpoint{}, fmt.Errorf("%s must not have a body", verb)
		}
		ep.body = true
	default:
		return endpoint{}, fmt.Errorf("body must be empty or \"*\", got %q", rule.GetBody())
	}
	route, params, err := parseTemplate(method.Input, template)
	if err != nil {
		return endpoint{}, err
	}
	ep.route, ep.params = route, params
	return ep, nil
}

func httpPattern(rule *annotations.HttpRule) (verb, template string) {
	switch p := rule.GetPattern().(type) {
	case *annotations.HttpRule_Get:
		return "GET", p.Get
	case *annotations.HttpRule_Post:
		return "POST", p.Post
	case *annotations.HttpRule_Put:
		return "PUT", p.Put
	case *annotations.HttpRule_Patch:
		return "PATCH", p.Patch
	case *annotations.HttpRule_Delete:
		return "DELETE", p.Delete
	}
	return "", ""
}

// parseTemplate accepts /v<n>/... paths whose segments are lowercase-hyphen literals or {field}
// variables naming singular scalar request fields. Custom verbs (":action") are rejected.
func parseTemplate(input *protogen.Message, template string) (string, []string, error) {
	segments := strings.Split(strings.TrimPrefix(template, "/"), "/")
	if !strings.HasPrefix(template, "/v") || !regexp.MustCompile(`^v[0-9]+$`).MatchString(segments[0]) {
		return "", nil, fmt.Errorf("path %q must start with a version segment such as /v1", template)
	}
	var params []string
	for i, segment := range segments {
		if m := variableSegment.FindStringSubmatch(segment); m != nil {
			if err := checkPathField(input, m[1]); err != nil {
				return "", nil, fmt.Errorf("path %q: %w", template, err)
			}
			params = append(params, m[1])
			segments[i] = ":" + m[1]
			continue
		}
		if !literalSegment.MatchString(segment) {
			return "", nil, fmt.Errorf("path %q: segment %q must be lowercase letters, digits and hyphens, or {field}; custom verbs are not allowed", template, segment)
		}
	}
	return "/" + strings.Join(segments, "/"), params, nil
}

func checkPathField(input *protogen.Message, name string) error {
	field := input.Desc.Fields().ByName(protoreflect.Name(name))
	if field == nil {
		return fmt.Errorf("%s has no field %q", input.Desc.FullName(), name)
	}
	if field.Cardinality() == protoreflect.Repeated || field.Kind() == protoreflect.MessageKind || field.Kind() == protoreflect.BytesKind {
		return fmt.Errorf("path field %q must be a singular scalar", name)
	}
	return nil
}
