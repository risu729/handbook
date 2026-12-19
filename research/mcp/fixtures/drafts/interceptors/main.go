// Fixed synthetic interceptor for the pinned Interceptors Go reference.
package main

import (
	"context"
	"encoding/json"
	"log"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/modelcontextprotocol/ext-interceptors/go/sdk/interceptors"
	"github.com/modelcontextprotocol/ext-interceptors/go/sdk/interceptors/extension"
)

func main() {
	s := mcp.NewServer(&mcp.Implementation{Name: "synthetic-interceptor-reference", Version: "0.1"}, nil)
	e := extension.New()
	e.AddInterceptor(&interceptors.Validator{
		Metadata: interceptors.Metadata{
			Name: "synthetic_fixed_validator",
			Mode: interceptors.ModeActive,
			Hooks: []interceptors.Hook{{
				Events: []string{interceptors.EventToolsCall},
				Phase:  interceptors.PhaseRequest,
			}},
		},
		Handler: func(_ context.Context, inv *interceptors.Invocation) (*interceptors.ValidationResult, error) {
			var p struct {
				Method string `json:"method"`
				Params struct {
					Name      string `json:"name"`
					Arguments struct {
						Sample string `json:"sample"`
					} `json:"arguments"`
				} `json:"params"`
			}
			raw, ok := inv.Payload.(json.RawMessage)
			allowed := ok && json.Unmarshal(raw, &p) == nil &&
				inv.Event == interceptors.EventToolsCall && inv.Phase == interceptors.PhaseRequest &&
				p.Method == "tools/call" && p.Params.Name == "synthetic_tool" &&
				p.Params.Arguments.Sample == "SYNTHETIC_ALLOW"
			return &interceptors.ValidationResult{Valid: allowed}, nil
		},
	})
	if err := e.Install(s); err != nil {
		log.Fatal(err)
	}
	if err := s.Run(context.Background(), &mcp.StdioTransport{}); err != nil {
		log.Fatal(err)
	}
}
