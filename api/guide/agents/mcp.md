# MCP

Almanac as {{mcp.count}} MCP tool (spec 2026-07-28), which is one call to the API route. No key is needed.

## Connect

```json
{ "mcpServers": { "almanac": { "type": "http", "url": "{{origin}}/mcp" } } }
```

A call through MCP carries no location, so the tool needs a place: `lat` and `lon` (with `tz` when you know it), or
`city`. It answers with four lines (place and dates, prayer times, moon, weather), then the route's JSON as
`structuredContent`. Errors come back as tool results with `isError: true` and the problem's code and detail.

## Without an MCP client

Plain HTTP works: one POST per call, no `initialize` and no session. The `Accept` header must name both types (a
406 says so otherwise), and the reply is one server-sent event whose `data:` line is the JSON-RPC answer.

```
POST {{origin}}/mcp
Content-Type: application/json
Accept: application/json, text/event-stream

{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_today","arguments":{"lat":52.52,"lon":13.405,"tz":"Europe/Berlin"}}}
```

`tools/list` in place of `tools/call` (and no `params`) lists the tool with its input schema.

## Tools

{{mcp.tools}}
