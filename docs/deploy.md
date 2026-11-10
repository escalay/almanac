# Running your own

The public API and setup page are free to use. Run your own if you want a different host, limit or board list.

## The API

A Cloudflare Worker with no database and no secrets.

1. In `api/wrangler.jsonc` set `account_id` to your account, and `routes` and `vars.PUBLIC_HOST` to your host name
   (or remove `routes` and set `workers_dev` to `true` for a `*.workers.dev` address).
2. Deploy:

   ```bash
   cd api
   pnpm install
   CLOUDFLARE_API_TOKEN=<token> pnpm run deploy
   ```

   The token needs Workers Scripts Write on the account, plus Workers Routes Write and Zone Read on the zone when you
   use a custom domain. Use `pnpm run deploy`: `pnpm deploy` is a different, built-in pnpm command.
3. Check: `curl https://<host>/api/v1/today?city=Berlin` answers 200.

The place of a caller comes from Cloudflare's `request.cf`, so the API runs on Workers only.

`WAVESHARE_REFERRAL` (a query string such as `ref=abc`) is added to the buy links of `/api/v1/devices` when set, and
the answer then says `affiliate: true`. Leave it empty for plain links.

## The setup page

Static files served as Worker assets.

1. Build the firmware it offers. Only boards with a `manifest` in `web/boards.json` are exported:

   ```bash
   cd firmware
   python3 tools/export_web.py --version 1.0.0     # writes ../web/firmware/<board>/
   ```

2. In `web/wrangler.jsonc` set `account_id` and the route to yours.
3. In `web/app.js` point `API` at your API if you run one, and add your page's origin to `corsOrigins` in
   `api/src/app.ts`.
4. Deploy:

   ```bash
   cd web
   CLOUDFLARE_API_TOKEN=<token> pnpm dlx wrangler@4 deploy
   ```

Any static host works as long as it is served over HTTPS: the browser allows flashing and Web Serial only on secure
pages.

## Pointing a board at your API

Send `{"cmd":"config","api":"https://<host>"}` over serial
(`python3 firmware/tools/console.py '…'`). The default is compiled in from `firmware/src/settings.cpp`.
