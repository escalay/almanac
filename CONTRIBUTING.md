# Contributing

Issues and pull requests are welcome. For anything larger than a fix, open an issue first so we can agree on the shape.

## What helps most

- **A photo of an untested board running.** The README lists boards that build but have never been run. Flash one
  (`pio run -e <env> -t upload` in `firmware/`), and post what the panel shows, working or not.
- **A new board.** Follow [docs/adding-a-board.md](docs/adding-a-board.md). A port is accepted as "works" only with a
  photo of the panel drawing.
- **A new screen.** Follow [docs/adding-a-screen.md](docs/adding-a-screen.md) and include the rendered PNGs.

## Before you open a pull request

| You changed | Run |
|---|---|
| `api/` | `pnpm typecheck && pnpm test` (and `pnpm guide` after editing `api/guide/`) |
| `firmware/lib/ink` | `./tools/render.sh` and look at the PNGs, then `./tools/wasm/build.sh` so the browser preview matches |
| anything in `firmware/` | `pio run` for every env you touched; CI builds all of them |
| `web/` | open the page locally and check the console is clean |

## Conventions

- [Conventional Commits](https://www.conventionalcommits.org): `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`.
  One logical change per commit.
- The API's response only ever gains fields: `/api/v1` is a promise to devices already in the field.
- `firmware/lib/ink` stays free of Arduino, heap allocation and the C++ standard library; it has to build for a
  microcontroller, a desktop and WebAssembly from one source.
- Only open-licensed fonts, with the licence text beside the font file.
- Comments say what a thing does in one line. Reasoning belongs in the pull request.

Each part has an `AGENTS.md` with its layout, invariants and gotchas; read the one for the part you are changing.

## Conduct

Be kind and assume good faith. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
