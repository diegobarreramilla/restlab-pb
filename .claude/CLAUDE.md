# Project Guide

**Routejay** — an open-source API client (Electron + React + Redux) that started as a fork of Bruno (MIT) and is now its own project and repository (`github.com/diegobarreramilla/routejay-pb`, not a GitHub fork; Bruno's history is kept). The `.bru`/`.yml` formats, `bruno.json`, `extensions.bruno` and the `bru` script object keep Bruno's names so collections stay compatible; do not rename them.

## Routejay direction (read before changing behavior)

The maintainer's plan and working notes are not in this repository; a local `CLAUDE.local.md` says where they are.

- **Product promise:** local-first. No account, no telemetry, no network call the user did not start, with one stated exception: once a day the app reads the list of Routejay releases to find updates (nothing about the user sent; mandatory security updates are always looked for, optional ones follow `updates.automatic`; strict network mode stops it — `src/app/auto-update.js`, decided by the owner on 2026-12-22). Any other new outbound request must be user-initiated or behind an opt-in preference that defaults to **off**.
- **AI is optional and on demand.** Off by default, no UI visible when off, bring-your-own-key, secrets redacted before sending, never runs in the background.
- **The app must be worth using without AI.** Do not add features that nag, interrupt, or advertise paid tiers.
- **Backward compatibility:** collections on disk must keep loading (see `.claude/rules/dsl-changes.md`).
- **v1 scope** (M0 base, M1 local-first, M-P performance, M2 AI opt-in, M3 route autocomplete, M4 file attach, M5 UI, M6 polish). Out of scope for v1: public extension API, full AI agent, cloud collaboration. (Reading routes from a project's source code was out of scope and was brought in by the owner on 2026-11-14.)
- **Upstream sync:** pull selected fixes from Bruno only, case by case, through the `upstream` remote. Do not merge upstream wholesale.
- **Own places:** repository, issues and docs (`docs/guide/`) are set in `utils/branding` and `routejay-electron/src/branding.js`; never link to Bruno's site, docs, issues or community.

Routejay is an API client — keep the rest of this guide's rules.

Routejay is an API **client**, not a server: it sends requests and handles responses (auth, params, headers, bodies, environments, cookies). Judge every behavior and edge case by "what should a *client* do here?" — surface malformed or hostile responses clearly and stay robust; don't enforce server-side correctness.

## Quick Commands

```bash
npm run dev              # Run electron + react concurrently
npm run dev:watch        # Same, with hot-reload of the electron main process
npm run storybook        # Component dev (routejay-app)
npm run lint:fix         # ESLint fix
npm test --workspaces    # Unit tests (Jest) across all packages
```

Full script list: root `package.json`. Setup: `nvm use && npm i --legacy-peer-deps && npm run setup` (Node **v24.22.3**, see `.nvmrc`).

### Running a single test

```bash
# Single unit test (Jest) — scope to the workspace, pass a path/pattern after --
npm test --workspace=packages/routejay-app -- path/to/file.spec.js
npm test --workspace=packages/routejay-requests -- -t "test name pattern"

# Single e2e test (Playwright) — a project flag is REQUIRED (config has no default)
npx playwright test tests/collection/create-collection.spec.ts --project=default
npx playwright test --project=default -g "test name pattern"
```

Prefer the smallest scope — one workspace, one spec — over `--workspaces` or the full e2e run.

### Building shared packages

`npm run dev` does **not** rebuild the shared packages (routejay-common, routejay-requests,
routejay-filestore, routejay-io, routejay-sqlite, routejay-converters, routejay-query, routejay-schema-types,
routejay-graphql-docs).
After editing one, rebuild it or run its watcher, or the app won't pick up changes:

```bash
npm run build:routejay-common      # also :routejay-requests, :routejay-filestore, :routejay-io, :routejay-sqlite, etc.
npm run watch:common            # also watch:requests, watch:converters
```

## Key Architecture

- **Main process entry**: `packages/routejay-electron/src/index.js`
- **Renderer + Redux store**: `packages/routejay-app/src/providers/ReduxStore/`
- Packages live under `packages/`, with top-level `tests/` and `playwright/`.

## Testing

- **Unit**: Jest, config per-package (`packages/*/jest.config.js`); routejay-app uses jsdom + `jest.setup.js`.
- **E2E**: Playwright — fixtures, helpers, isolation rules, and pitfalls live in
  `.claude/rules/testing.md`; use the `write-e2e-test` skill when adding specs.

## Coding Standards

Full list: `CODING_STANDARDS.md`. Mechanical style (indent, quotes, semicolons, no trailing
commas, arrow-param parens) is ESLint-enforced — run `npm run lint:fix`, don't hand-police it.
Non-obvious project rules worth holding:

- React: avoid `useEffect` (prefer derived state / custom hooks); import hooks by name, never `React.useX`; a component is controlled XOR uncontrolled; Tailwind for layout, styled-components `theme` for colors.
- Every component owns a directory — `<ComponentName>/index.js(x)`, never `<ComponentName>.js(x)`.
- Extract for readability or clear reuse; avoid only indirection that adds no payoff. Add `data-testid` attributes for Playwright selectors.

## Detailed rules & references

Path-scoped rules in `.claude/rules/` auto-attach when you touch matching files:
`architecture.md` (`@routejay/*` dependency boundaries, manifests), `routejay-app-layout.md` (routejay-app
module layout), `electron-ipc.md` (IPC handlers + startup), `redux-store.md` (slices/middleware),
`sqlite.md` (`@routejay/sqlite` — migrations, statements, per-statement IPC), `testing.md` (e2e
patterns & gotchas), `cross-platform.md` (Windows file/process/path pitfalls), `dsl-changes.md`
(on-disk `.bru`/`.yml` format & backward compat), `feature-parity.md` (co-related features —
app↔CLI twins, converter/shim/level/protocol pairs), `conventions.md` (readability, reuse,
replacement & pre-submit hygiene).

Read on demand (not auto-loaded): `.claude/reference/architecture.md` — the monorepo map, request
pipeline, sandbox, core types, and dependency versions. Consult it before cross-package or
architectural work.
