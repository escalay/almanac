import type { OpenAPIHono } from '@hono/zod-openapi'
import { linksOf, originOf } from '../../kit/index.js'
import { listDevicesRoute, type Devices } from './routes.js'

/** `referral` is the query string the maker's affiliate programme gave (`key=value`), added to each buy link. */
export type DevicesContext = { referral: string | undefined }

export const SETUP_URL = 'https://almanac-setup.aaho.cloud/'

const CATALOG = [
  {
    id: 'waveshare-esp32s3-rlcd-4-2',
    name: 'Waveshare ESP32-S3-RLCD-4.2',
    maker: 'Waveshare',
    display: '4.2" reflective LCD, black and white, no backlight',
    panel: { width: 400, height: 300 },
    firmware: 'ready',
    note: null,
    productUrl: 'https://www.waveshare.com/esp32-s3-rlcd-4.2.htm',
  },
  {
    id: 'seeed-xiao-epaper-7-5',
    name: 'Seeed Studio XIAO 7.5" ePaper Panel',
    maker: 'Seeed Studio',
    display: '7.5" e-paper, black and white, with battery and case',
    panel: { width: 800, height: 480 },
    firmware: 'planned',
    note: null,
    productUrl: 'https://www.seeedstudio.com/XIAO-7-5-ePaper-Panel-p-6416.html',
  },
  {
    id: 'waveshare-epaper-5-83',
    name: 'Waveshare 5.83" e-Paper',
    maker: 'Waveshare',
    display: '5.83" e-paper, black and white, raw panel',
    panel: { width: 648, height: 480 },
    firmware: 'planned',
    note: 'A bare panel: it also needs Waveshare’s e-Paper ESP32 Driver Board (https://www.waveshare.com/e-paper-esp32-driver-board.htm).',
    productUrl: 'https://www.waveshare.com/5.83inch-e-paper.htm',
  },
  {
    id: 'waveshare-esp32s3-touch-lcd-4',
    name: 'Waveshare ESP32-S3-Touch-LCD-4',
    maker: 'Waveshare',
    display: '4" square colour LCD, backlit',
    panel: { width: 480, height: 480 },
    firmware: 'planned',
    note: null,
    productUrl: 'https://www.waveshare.com/esp32-s3-touch-lcd-4.htm',
  },
] as const

const withReferral = (productUrl: string, referral: string | undefined) => {
  const url = new URL(productUrl)
  for (const [key, value] of new URLSearchParams(referral ?? '')) url.searchParams.set(key, value)
  return url.toString()
}

export const devices = (referral: string | undefined): Omit<Devices, '_links'> => ({
  count: CATALOG.length,
  affiliate: Boolean(referral),
  _embedded: {
    devices: CATALOG.map(({ productUrl, ...device }) => ({
      ...device,
      _links: {
        buy: { href: withReferral(productUrl, referral), title: `Buy the ${device.name} from ${device.maker}`, type: 'text/html' },
        setup: { href: `${SETUP_URL}?board=${device.id}`, title: device.firmware === 'ready' ? 'Install and configure the firmware over USB' : 'Preview the screens at this panel’s size', type: 'text/html' },
      },
    })),
  },
})

export const registerDevices = (app: OpenAPIHono, context: DevicesContext) => {
  app.openapi(listDevicesRoute, (c) => c.json({ ...devices(context.referral), _links: linksOf(originOf(c), { self: '/api/v1/devices' }) }, 200))
}
