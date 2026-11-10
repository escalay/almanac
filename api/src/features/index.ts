/**
 * Every feature of the app, one folder each:
 *   routes.ts    OpenAPI contracts (createRoute)
 *   handlers.ts  request → computation → HAL answer, errors as problems
 *   tools.ts     MCP tools over the routes
 *   index.ts     the feature: register, tools, sample tool arguments for the tests
 * The app keeps no state, so no feature has a schema or a repo.
 */
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { McpTool } from '../kit/mcp/index.js'
import type { TodayContext } from './today/handlers.js'
import { todayFeature } from './today/index.js'
import type { DevicesContext } from './devices/handlers.js'
import { devicesFeature } from './devices/index.js'
// kit:imports

export type FeatureContext = TodayContext & DevicesContext

export type Feature = {
  name: string
  /** The OpenAPI tag its routes carry. */
  tag: { name: string; description: string }
  register: (app: OpenAPIHono, context: FeatureContext) => void
  tools: McpTool[]
  /** Sample arguments for each of its tools, for `toolsRun`. */
  samples: (request: (path: string, init?: RequestInit) => Promise<Response>) => Promise<Record<string, Record<string, unknown>>>
}

export const FEATURES: Feature[] = [
  todayFeature,
  devicesFeature,
  // kit:features
]
