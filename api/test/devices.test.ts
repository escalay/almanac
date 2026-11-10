import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { Devices } from '../src/features/devices/routes.js'
import { fakeUpstream, NOW } from './fixtures/open-meteo.js'

const devicesWith = async (env: { WAVESHARE_REFERRAL?: string }) => {
  const response = await createApp({ env, fetch: fakeUpstream(), now: () => NOW }).request('/api/v1/devices')
  expect(response.status).toBe(200)
  return (await response.json()) as Devices
}

describe('GET /api/v1/devices', () => {
  it('lists each board with where to buy it and where to set it up', async () => {
    const { count, affiliate, _embedded } = await devicesWith({})
    expect(count).toBe(_embedded.devices.length)
    expect(affiliate).toBe(false)
    const board = _embedded.devices.find((device) => device.id === 'waveshare-esp32s3-rlcd-4-2')!
    expect(board.panel).toEqual({ width: 400, height: 300 })
    expect(board.firmware).toBe('ready')
    expect(board._links.buy!.href).toBe('https://www.waveshare.com/esp32-s3-rlcd-4.2.htm')
    expect(board._links.setup!.href).toBe('https://almanac-setup.aaho.cloud/?board=waveshare-esp32s3-rlcd-4-2')
  })

  it('marks boards without published firmware as planned, each still with a buy link', async () => {
    const planned = (await devicesWith({}))._embedded.devices.filter((device) => device.firmware === 'planned')
    expect(planned.map((device) => [device.panel.width, device.panel.height])).toEqual([[800, 480], [648, 480], [480, 480]])
    for (const device of planned) expect(device._links.buy!.href).toMatch(/^https:\/\/www\.(seeedstudio|waveshare)\.com\//)
  })

  it('adds the referral code to every buy link and says the links are affiliate links', async () => {
    const { affiliate, _embedded } = await devicesWith({ WAVESHARE_REFERRAL: 'ref=abc123' })
    expect(affiliate).toBe(true)
    for (const device of _embedded.devices) expect(new URL(device._links.buy!.href).searchParams.get('ref')).toBe('abc123')
  })
})
