import type { Feature } from '../index.js'
import { registerDevices } from './handlers.js'
import { TAG } from './routes.js'
import { DEVICES_TOOLS } from './tools.js'

export const devicesFeature: Feature = {
  name: 'devices',
  tag: TAG,
  register: registerDevices,
  tools: DEVICES_TOOLS,
  samples: async () => ({ list_devices: {} }),
}
