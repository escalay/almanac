# Setup page

Static files, no build step: the flasher, the USB configurer and the live preview. See the `web/` section of the
root [`AGENTS.md`](../AGENTS.md) and [`docs/deploy.md`](../docs/deploy.md).

```bash
python3 -m http.server 8137      # http://127.0.0.1:8137
```

`ink.wasm` is built from `../firmware/lib/ink` by `../firmware/tools/wasm/build.sh`. `firmware/` here is produced by
`../firmware/tools/export_web.py` and is not committed.
