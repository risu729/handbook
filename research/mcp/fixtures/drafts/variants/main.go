// Synthetic stdio probe built on the pinned upstream experimental variants implementation.
package main

import (
	"context"
	"github.com/modelcontextprotocol/experimental-ext-variants/go/sdk/variants"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	"log"
)

type Args struct{}
type Output struct {
	Marker string `json:"marker"`
}

func fixture(id string) *mcp.Server {
	s := mcp.NewServer(&mcp.Implementation{Name: id, Version: "0.1.0"}, &mcp.ServerOptions{PageSize: 1})
	for _, tool := range []string{id + "_probe", id + "_second"} {
		mcp.AddTool(s, &mcp.Tool{Name: tool, Description: "Returns a fixed synthetic marker only."}, func(context.Context, *mcp.CallToolRequest, Args) (*mcp.CallToolResult, Output, error) {
			return nil, Output{Marker: "SYNTHETIC_VARIANT_" + id}, nil
		})
	}
	return s
}
func main() {
	s := variants.NewServer(&mcp.Implementation{Name: "synthetic-variant-proof", Version: "0.1.0"})
	s.WithVariant(variants.ServerVariant{ID: "alpha", Description: "Synthetic alpha", Status: variants.Stable}, fixture("alpha"), 0)
	s.WithVariant(variants.ServerVariant{ID: "beta", Description: "Synthetic beta", Status: variants.Experimental}, fixture("beta"), 1)
	if err := s.Run(context.Background(), &mcp.StdioTransport{}); err != nil {
		log.Fatal(err)
	}
}
