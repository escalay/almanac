import type { Feature } from '../index.js'
import { registerToday } from './handlers.js'
import { TAG } from './routes.js'
import { TODAY_TOOLS } from './tools.js'

export const todayFeature: Feature = {
  name: 'today',
  tag: TAG,
  register: registerToday,
  tools: TODAY_TOOLS,
  samples: async () => ({ get_today: { lat: 52.52, lon: 13.405, tz: 'Europe/Berlin' } }),
}
