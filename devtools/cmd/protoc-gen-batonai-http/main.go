// Command protoc-gen-batonai-http generates the gateway's forwarding code from google.api.http
// annotations on cloud server protos, and rejects files that break the public/internal split.
//
// Input is a CodeGeneratorRequest on stdin; output is one Go file per proto file that declares a
// public service. It has no side effects beyond its response. See docs/server-design.md §5.5 and §13.4.
package main

import (
	"fmt"

	"google.golang.org/protobuf/compiler/protogen"
	"google.golang.org/protobuf/types/pluginpb"
)

func main() {
	var target string
	opts := protogen.Options{ParamFunc: func(name, value string) error {
		if name != "target" {
			return fmt.Errorf("unknown parameter %q", name)
		}
		target = value
		return nil
	}}
	opts.Run(func(plugin *protogen.Plugin) error {
		plugin.SupportedFeatures = uint64(pluginpb.CodeGeneratorResponse_FEATURE_PROTO3_OPTIONAL)
		if target != "gateway" {
			return fmt.Errorf("unsupported target %q; use target=gateway", target)
		}
		for _, file := range plugin.Files {
			if !file.Generate {
				continue
			}
			services, err := collectServices(file)
			if err != nil {
				return err
			}
			if len(services) == 0 {
				continue
			}
			generateGateway(plugin, file, services)
		}
		return nil
	})
}
