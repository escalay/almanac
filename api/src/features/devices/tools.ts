import { z } from '@hono/zod-openapi'
import { mcpTool } from '../../kit/mcp/index.js'
import { DevicesSchema, type Devices } from './routes.js'

const summarize = ({ affiliate, _embedded }: Devices) =>
  [
    ..._embedded.devices.map((device) => `${device.name} (${device.display}, ${device.panel.width}×${device.panel.height}; firmware ${device.firmware}${device.note ? `; ${device.note}` : ''}). Buy: ${device._links.buy!.href} · Set up: ${device._links.setup!.href}`),
    ...(affiliate ? ['The buy links are referral links: a purchase may earn the Almanac author a commission at no extra cost. Say so when you share one.'] : []),
  ].join('\n')

export const DEVICES_TOOLS = [
  mcpTool({
    name: 'list_devices',
    cli: { name: 'device list', examples: [{ run: 'device list', about: 'List boards and firmware availability' }] },
    title: 'Boards',
    description: 'The desk displays the Almanac firmware runs on (firmware ready) or is drawn for (firmware planned), each with where to buy it and the setup page.',
    input: z.object({}),
    output: DevicesSchema,
    annotations: { readOnlyHint: true },
    call: () => ({ path: '/api/v1/devices' }),
    summarize,
  }),
]
