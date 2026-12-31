import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createApp, TOOLS } from '../src/app.js'
import { FEATURES } from '../src/features/index.js'
import { guideFiles, guideModuleSource } from '../src/kit/index.js'
import { cliGaps, guideGaps, guideRoutes, lintOpenApi, toolRoutes, toolsRun } from '../src/kit/testing/index.js'
import { fakeUpstream, NOW } from './fixtures/open-meteo.js'

const GUIDE_DIR = fileURLToPath(new URL('../guide', import.meta.url))
const app = createApp({ env: {}, fetch: fakeUpstream(), now: () => NOW })
const request = async (path: string, init: RequestInit = {}) => app.request(path, init)
const doc = async () => (await app.request('/openapi.json')).json()

const rpc = (method: string, params: Record<string, unknown> = {}) =>
  app.request('/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2026-07-28', 'mcp-method': method, ...(method === 'tools/call' ? { 'mcp-name': String(params.name) } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } }),
  })

describe('the API', () => {
  it('documents every route to the standard, and every tool lands on one', async () => {
    expect(lintOpenApi(await doc())).toEqual([])
    expect(toolRoutes(TOOLS, await doc())).toEqual([])
    expect(cliGaps({ tools: TOOLS })).toEqual([])
  })

  it('runs every MCP tool against its route', async () => {
    const samples = Object.assign({}, ...(await Promise.all(FEATURES.map((feature) => feature.samples(request)))))
    expect(await toolsRun(TOOLS, app, samples)).toEqual([])
  })

  it('mentions only real routes in the agent guide, and fills every placeholder', async () => {
    expect(guideRoutes(guideFiles(GUIDE_DIR), await doc())).toEqual([])
    expect(guideGaps(guideFiles(GUIDE_DIR), {}, { doc: await doc(), tools: TOOLS })).toEqual([])
  })

  it('serves the guide folder as it is now (run `pnpm guide` after editing guide/)', () => {
    expect(readFileSync(new URL('../src/guide.gen.ts', import.meta.url), 'utf8')).toBe(guideModuleSource(guideFiles(GUIDE_DIR)))
  })

  it('needs no key anywhere', async () => {
    for (const path of ['/api', '/api/health', '/api/v1/today?lat=52.52&lon=13.405', '/api/v1/devices', '/openapi.json', '/llms.txt', '/llms-full.txt', '/agents/concepts.md', '/.well-known/api-catalog', '/.well-known/ai-catalog.json', '/.well-known/mcp/server-card.json', '/robots.txt']) expect((await app.request(path)).status, path).toBe(200)
    const operations = Object.values(((await doc()) as { paths: Record<string, Record<string, { security?: unknown[] }>> }).paths).flatMap((item) => Object.values(item))
    expect(operations.every((operation) => Array.isArray(operation.security) && operation.security.length === 0)).toBe(true)
  })

  it('serves MCP: lists the tools and calls one through its route', async () => {
    const list = (await (await rpc('tools/list')).json()) as { result: { tools: { name: string }[] } }
    expect(list.result.tools.map((tool) => tool.name)).toEqual(['get_today', 'list_devices'])
    const called = (await (await rpc('tools/call', { name: 'get_today', arguments: { city: 'Berlin' } })).json()) as { result: { isError?: boolean; content: { text: string }[]; structuredContent: { place: { city: string } } } }
    expect(called.result.isError ?? false).toBe(false)
    expect(called.result.content[0]!.text).toContain('fajr 05:21')
    expect(called.result.structuredContent.place.city).toBe('Berlin')
    // No location rides along with an MCP call: the tool says what to pass instead
    const bare = (await (await rpc('tools/call', { name: 'get_today', arguments: {} })).json()) as { result: { isError?: boolean; content: { text: string }[] } }
    expect(bare.result.isError).toBe(true)
    expect(bare.result.content[0]!.text).toMatch(/Pass lat and lon/)
  })
})
