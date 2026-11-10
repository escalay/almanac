import { createRoute, z } from '@hono/zod-openapi'
import { HAL_JSON, LinksSchema, problemResponses } from '../../kit/index.js'

export const TAG = { name: 'Devices', description: 'The desk displays the Almanac firmware runs on or is drawn for, and where to buy and set one up.' }

export const FIRMWARE_STATES = ['ready', 'planned'] as const

const DeviceSchema = z
  .object({
    id: z.string().openapi({ description: 'The firmware’s name for the board.', example: 'waveshare-esp32s3-rlcd-4-2' }),
    name: z.string().openapi({ description: 'The product name.', example: 'Waveshare ESP32-S3-RLCD-4.2' }),
    maker: z.string().openapi({ description: 'Who makes it.', example: 'Waveshare' }),
    display: z.string().openapi({ description: 'The panel in a few words.', example: '4.2" reflective LCD, black and white, no backlight' }),
    panel: z.object({ width: z.number().int().openapi({ example: 400 }), height: z.number().int().openapi({ example: 300 }) }).openapi('Panel', { description: 'The panel in pixels, as the firmware draws it.' }),
    firmware: z.enum(FIRMWARE_STATES).openapi({ description: '`ready`: the firmware is published and the setup page installs it. `planned`: the screens are drawn for this panel size and the setup page previews them, but no firmware is published for the board yet. Recommend buying only `ready` boards to someone who wants a working display today.', example: 'ready' }),
    note: z.string().nullable().openapi({ description: 'What else to know before buying, e.g. a part the board needs; null when nothing.', example: null }),
    _links: LinksSchema.openapi({ description: '`buy`: the maker’s product page (a referral link when `affiliate` is true). `setup`: the page that installs and configures the firmware over USB (for a `planned` board it previews the screens).' }),
  })
  .openapi('Device', { description: 'One board.' })

export const DevicesSchema = z
  .object({
    count: z.number().int().openapi({ description: 'How many boards are listed.', example: 1 }),
    affiliate: z.boolean().openapi({ description: 'True when the `buy` links carry a referral code: a purchase through them may earn the Almanac author a commission, at no extra cost to the buyer. Say so when you pass a link on.', example: false }),
    _embedded: z.object({ devices: z.array(DeviceSchema) }),
    _links: LinksSchema,
  })
  .openapi('Devices', { description: 'Every board the firmware runs on or is drawn for.' })

export type Devices = z.infer<typeof DevicesSchema>

export const listDevicesRoute = createRoute({
  method: 'get',
  path: '/api/v1/devices',
  operationId: 'listDevices',
  tags: [TAG.name],
  summary: 'Boards',
  description: 'The boards the Almanac firmware runs on (`firmware: ready`) and the ones its screens are already drawn for (`firmware: planned`), each with a link to buy it from its maker and a link to the setup page. When `affiliate` is true the `buy` links are referral links. Needs no key.',
  security: [],
  responses: {
    200: { description: 'The boards.', content: { [HAL_JSON]: { schema: DevicesSchema } } },
    ...problemResponses(429),
  },
})
