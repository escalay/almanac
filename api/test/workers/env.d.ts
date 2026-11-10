declare namespace Cloudflare {
  // Types `exports.default` in the tests as this app's worker
  interface GlobalProps {
    mainModule: typeof import('../../src/worker.js')
  }
  interface Env {
    RATE_LIMITER: import('../../src/app.js').RateLimiter
    DEV_PLACE?: string
  }
}
