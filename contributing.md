## Contributing to Routejay

**English** | [Español](docs/contributing/contributing_es.md)

Thank you for looking to improve Routejay. Before changing behaviour, read the project rules in [`.claude/CLAUDE.md`](.claude/CLAUDE.md): Routejay is local-first, AI stays optional and off by default, and collections on disk must keep loading.

### Technology Stack

Routejay is built using React and Electron, on Bruno's code base.

Libraries we use

- CSS - Tailwind
- Code Editors - Codemirror
- State Management - Redux
- Icons - Tabler Icons
- Forms - formik
- Schema Validation - Yup
- Request Client - axios
- Filesystem Watcher - chokidar
- i18n - i18next

> [!IMPORTANT]
> You need the Node version pinned in `.nvmrc` (v24). The project uses npm workspaces.

### Project Structure

All packages live under `packages/`:

| Package | Description |
| --- | --- |
| `routejay-app` | React frontend (renderer) |
| `routejay-electron` | Electron desktop app (main process) |
| `routejay-cli` | Command line interface to run collections |
| `routejay-common` | Shared utilities |
| `routejay-requests` | Request handling (auth, network, etc.) |
| `routejay-converters` | Import/export converters (Postman, Insomnia, OpenAPI, etc.) |
| `routejay-filestore` | File storage and parsing of collection files |
| `routejay-io` | Writes a converted collection to disk |
| `routejay-sqlite` | SQLite storage layer |
| `routejay-lang` | `.bru` language parser |
| `routejay-toml` | TOML parser |
| `routejay-schema` / `routejay-schema-types` | Schema validation and shared types |
| `routejay-js` | Script, test, vars and assert runtimes |
| `routejay-query` | Query with deep navigation, filter and map support |
| `routejay-graphql-docs` | GraphQL documentation explorer |
| `routejay-tests` | Test collection and server used by CLI tests |

End-to-end (Playwright) tests live in the top-level `tests/` directory.

## Development

Routejay is a desktop app. Below are the instructions to run it.

> Note: We use React for the frontend and rsbuild for build and dev server.

### Local Development

#### 1. Setup

```bash
# use the node version from .nvmrc
nvm use

# install dependencies and build all packages
npm run setup
```

`npm run setup` does the following for you:

- removes existing `node_modules` directories
- installs dependencies (`npm i --legacy-peer-deps`) and platform-specific native modules
- builds the shared packages: `graphql-docs`, `routejay-query`, `routejay-common`, `routejay-converters`, `routejay-requests`, `schema-types`, `routejay-filestore`, `routejay-io` and `routejay-sqlite`
- bundles the JS sandbox libraries for `routejay-js`

#### 2. Run the app

```bash
# run electron and react app concurrently
npm run dev

# or, with hot-reload of the electron main process
npm run dev:watch
```

You can also run them separately:

```bash
# run react app (terminal 1)
npm run dev:web

# run electron app (terminal 2)
npm run dev:electron
```

#### Rebuilding shared packages

`npm run dev` does **not** rebuild the shared packages. If you change one of them (e.g. `routejay-common`, `routejay-requests`, `routejay-filestore`, `routejay-sqlite`), rebuild it so the app picks up your changes:

```bash
npm run build:routejay-common
npm run build:routejay-requests
npm run build:routejay-filestore
npm run build:routejay-io
npm run build:routejay-sqlite

# or run a watcher while developing
npm run watch:common
npm run watch:requests
npm run watch:converters
```

#### Customize Electron `userData` path

In development the app keeps its data in a `routejay-dev` folder (`~/.config/routejay-dev` on Linux, `%APPDATA%\routejay-dev` on Windows, `~/Library/Application Support/routejay-dev` on macOS), apart from an installed Routejay, so both can be open at once.

If `ELECTRON_USER_DATA_PATH` env-variable is present and its development mode, then `userData` path is modified accordingly.

e.g.

```sh
ELECTRON_USER_DATA_PATH=$(realpath ~/Desktop/routejay-test) npm run dev:electron
```

This will create a `routejay-test` folder on your Desktop and use it as the `userData` path.

### Troubleshooting

You might encounter a `Unsupported platform` error when you run `npm install`. To fix this, you will need to delete `node_modules` and `package-lock.json` and run `npm install`. This should install all the necessary packages needed to run the app.

```shell
# Delete node_modules in sub-directories
find ./ -type d -name "node_modules" -print0 | while read -d $'\0' dir; do
  rm -rf "$dir"
done

# Delete package-lock in sub-directories
find . -type f -name "package-lock.json" -delete
```

### Testing

Please add tests along with your changes:

- **Unit tests** (Jest) for logic changes — place them in the package you're changing.
- **End-to-end tests** (Playwright) for user-facing changes in the app — see the [Playwright testing guide](docs/playwright-testing-guide.md).

#### Unit tests

```bash
# run tests for a single package
npm run test --workspace=packages/routejay-app
npm run test --workspace=packages/routejay-electron
npm run test --workspace=packages/routejay-cli
npm run test --workspace=packages/routejay-common
npm run test --workspace=packages/routejay-requests
npm run test --workspace=packages/routejay-converters
npm run test --workspace=packages/routejay-filestore
npm run test --workspace=packages/routejay-io
npm run test --workspace=packages/routejay-sqlite
npm run test --workspace=packages/routejay-js
npm run test --workspace=packages/routejay-lang
npm run test --workspace=packages/routejay-schema
npm run test --workspace=packages/routejay-query
npm run test --workspace=packages/routejay-toml

# run a single test file
npm run test --workspace=packages/routejay-app -- path/to/file.spec.js

# run tests over all workspaces
npm test --workspaces --if-present
```

#### End-to-end tests

```bash
# run the e2e test suite
npm run test:e2e

# run a single e2e test file
npx playwright test tests/collection/create/create-collection.spec.ts --project=default
```

On a Wayland desktop add `PLAYWRIGHT_ELECTRON_ARGS="--ozone-platform=x11"`, or the Electron window can stay hidden and every click times out.

### Linting

```bash
npm run lint:fix
```

Please also follow the [coding standards](CODING_STANDARDS.md).

### Bringing fixes from Bruno

Fixes from Bruno are picked one by one, never merged wholesale. Each picked fix names its Bruno commit in the message. Bruno's packages are called `bruno-*` and `@usebruno/*`; here they are `routejay-*` and `@routejay/*`, so rename the paths and imports of a patch before applying it.

### Raising Pull Requests

- Please keep the PR's small and focused on one thing
- Please add unit and/or e2e tests that cover your change where applicable
- Please follow the format of creating branches
  - feature/[feature name]: This branch should contain changes for a specific feature
    - Example: feature/dark-mode
  - bugfix/[bug name]: This branch should contain only bug fixes for a specific bug
    - Example bugfix/bug-1
