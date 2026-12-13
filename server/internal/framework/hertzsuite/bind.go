package hertzsuite

import (
	"fmt"
	"strconv"

	"github.com/cloudwego/hertz/pkg/app"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"

	"github.com/chovy-ai/batonai/shared/errs"
)

// bind fills req from the JSON body (Body endpoints) or the query string, then from path parameters,
// which take precedence. Failures wrap errs.ErrInvalidArgument with the reason in the log fields.
func bind(c *app.RequestContext, req proto.Message, e *Endpoint) error {
	var err error
	if e.Body {
		err = bindBody(c.Request.Body(), req)
	} else {
		err = bindQuery(c, req)
	}
	if err != nil {
		return err
	}
	for _, name := range e.Params {
		if err := setField(req, name, c.Param(name)); err != nil {
			return err
		}
	}
	return nil
}

func bindBody(body []byte, req proto.Message) error {
	if len(body) == 0 {
		return nil
	}
	if err := protojson.Unmarshal(body, req); err != nil {
		return fmt.Errorf("decode request body: %w: %w", errs.ErrInvalidArgument.With("problem", "decode body"), err)
	}
	return nil
}

func bindQuery(c *app.RequestContext, req proto.Message) error {
	var err error
	c.QueryArgs().VisitAll(func(key, value []byte) {
		if err == nil {
			err = setField(req, string(key), string(value))
		}
	})
	return err
}

// setField parses raw into the scalar field with the given proto name. Repeated fields append,
// so a query key may repeat. Message, map and bytes fields cannot come from the URL.
func setField(req proto.Message, name, raw string) error {
	m := req.ProtoReflect()
	fd := m.Descriptor().Fields().ByName(protoreflect.Name(name))
	if fd == nil {
		return fmt.Errorf("bind %s: %w", name, errs.ErrInvalidArgument.With("problem", "unknown field", "field", name))
	}
	if fd.IsMap() || fd.Kind() == protoreflect.MessageKind || fd.Kind() == protoreflect.GroupKind || fd.Kind() == protoreflect.BytesKind {
		return fmt.Errorf("bind %s: %w", name, errs.ErrInvalidArgument.With("problem", "field cannot be set from the URL", "field", name))
	}
	v, err := parseScalar(fd, raw)
	if err != nil {
		return fmt.Errorf("bind %s: %w: %w", name, errs.ErrInvalidArgument.With("problem", "invalid value", "field", name), err)
	}
	if fd.IsList() {
		m.Mutable(fd).List().Append(v)
	} else {
		m.Set(fd, v)
	}
	return nil
}

func parseScalar(fd protoreflect.FieldDescriptor, raw string) (protoreflect.Value, error) {
	switch fd.Kind() {
	case protoreflect.StringKind:
		return protoreflect.ValueOfString(raw), nil
	case protoreflect.BoolKind:
		v, err := strconv.ParseBool(raw)
		return protoreflect.ValueOfBool(v), err
	case protoreflect.Int32Kind, protoreflect.Sint32Kind, protoreflect.Sfixed32Kind:
		v, err := strconv.ParseInt(raw, 10, 32)
		return protoreflect.ValueOfInt32(int32(v)), err
	case protoreflect.Int64Kind, protoreflect.Sint64Kind, protoreflect.Sfixed64Kind:
		v, err := strconv.ParseInt(raw, 10, 64)
		return protoreflect.ValueOfInt64(v), err
	case protoreflect.Uint32Kind, protoreflect.Fixed32Kind:
		v, err := strconv.ParseUint(raw, 10, 32)
		return protoreflect.ValueOfUint32(uint32(v)), err
	case protoreflect.Uint64Kind, protoreflect.Fixed64Kind:
		v, err := strconv.ParseUint(raw, 10, 64)
		return protoreflect.ValueOfUint64(v), err
	case protoreflect.FloatKind:
		v, err := strconv.ParseFloat(raw, 32)
		return protoreflect.ValueOfFloat32(float32(v)), err
	case protoreflect.DoubleKind:
		v, err := strconv.ParseFloat(raw, 64)
		return protoreflect.ValueOfFloat64(v), err
	case protoreflect.EnumKind:
		if value := fd.Enum().Values().ByName(protoreflect.Name(raw)); value != nil {
			return protoreflect.ValueOfEnum(value.Number()), nil
		}
		v, err := strconv.ParseInt(raw, 10, 32)
		if err != nil || fd.Enum().Values().ByNumber(protoreflect.EnumNumber(v)) == nil {
			return protoreflect.Value{}, fmt.Errorf("unknown %s value %q", fd.Enum().FullName(), raw)
		}
		return protoreflect.ValueOfEnum(protoreflect.EnumNumber(v)), nil
	case protoreflect.BytesKind, protoreflect.MessageKind, protoreflect.GroupKind:
		return protoreflect.Value{}, fmt.Errorf("unsupported kind %s", fd.Kind())
	default:
		return protoreflect.Value{}, fmt.Errorf("unsupported kind %s", fd.Kind())
	}
}
