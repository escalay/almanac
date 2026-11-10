## What changes

## How it was checked

- [ ] `api/`: `pnpm typecheck && pnpm test`
- [ ] `firmware/`: `pio run` for the envs touched; `./tools/render.sh` and the PNGs looked at after a renderer change
- [ ] `web/`: opened locally, console clean
- [ ] Ran on hardware (which board, photo attached), or says plainly that it did not
