<br />
<img src="assets/brand/app-icon.svg" width="80" alt="Routejay"/>

### Routejay: a local-first API client

**English** | [Español](docs/readme/readme_es.md)

A desktop API client that reads your project: when a request fails, it shows what your server logged and the line of code behind it.

**[Download for Windows, macOS and Linux](https://github.com/diegobarreramilla/routejay-pb/releases)** · [Guide](docs/guide/README.md) · [Command line](#command-line)

> The first public release is not out yet. Until then, build Routejay from source (see [Development](#development)).

![A 500 response next to what the server logged while answering, with a link to the line of code](assets/images/routejay.en.webp)

Routejay is an open-source desktop client for exploring and testing APIs. It is a fork of [Bruno](https://github.com/usebruno/bruno) (MIT) built around one promise: **local-first**.

- **No account and no telemetry.** Nothing is measured about you.
- **No network call you did not start, except the update check.** The requests you send go to the servers you enter. Once a day Routejay asks GitHub for the list of its releases, sending nothing about you, so security fixes reach you; strict network mode stops even that. Everything else that could reach the network (AI, looking up a server's OpenAPI description) is off until you turn it on. [`docs/privacy/network-inventory.md`](docs/privacy/network-inventory.md) lists every outbound connection and where it comes from.
- **Your collections are plain files** in a folder you choose, ready for Git. Collections made with Bruno open and save without changes.
- **Worth using without AI.** AI is optional, off by default, uses your own key or a local model, and shows exactly what it would send before it sends it.

## What Routejay adds to Bruno

**Privacy you can check**
- *Privacy* in Preferences shows where every piece of data lives on disk and what can connect, with a **strict network mode** that blocks the app's windows from loading anything from another machine and counts what it blocked.
- OAuth2 tokens are received on a loopback address of your machine; an offline badge appears without a connection, and requests retry when it comes back.

**Help when a request fails, without AI**
- A plain explanation of common failures (certificates, DNS, refused connections, proxies, timeouts) with the setting that fixes them.
- **Compare** two responses of the same request side by side.
- A **collection check** that finds undefined variables, variables missing from some environments, requests without a URL and duplicate names, and a **secrets check** that finds keys stored in plain text.

**Your project next to your requests**
- **Server logs** beside each response, read from a Docker container or a file. A 500 says the likely cause and opens the line of code.
- **Code drift:** which saved requests no longer match your project's routes and, with an OpenAPI description, which headers, parameters and body fields they lack or send with another type. `routejay check --drift` says the same in CI.
- A **local MCP server**, off until you turn it on, gives your own coding agent the last failure and the drift.

**Less typing**
- **Route suggestions** while you type a URL, from the OpenAPI description synced with the collection, the collection's own requests, the server (when you ask) or the **source code of your backend project** (Express, NestJS, Next.js, FastAPI, Flask, Django, Spring Boot, ASP.NET Core, Go, Laravel, Ruby on Rails).
- Faithful **OpenAPI import** with a report of anything it could not carry over, like the Postman and Insomnia imports.

**Git without the terminal**
- A *Git* tab per collection: changes with a visual diff, commit, branches, a history graph, blame by field, stashes, remotes, and merge conflicts resolved request by request or part by part.

**Nothing lost**
- Unsaved changes come back after a crash, including requests that were never saved.
- A copy of the `.bru` files is kept after migrating a collection to YAML, for as many days as you choose.

**A quieter interface**
- Fewer notices: only errors and actions without a visible result show one.
- The tab bar can be hidden.

How to use it (AI, OAuth2, where your data lives, reporting a problem): [the Routejay guide](docs/guide/README.md).

## Development

Routejay is an Electron and React app in an npm workspaces monorepo. You need the Node version pinned in [`.nvmrc`](.nvmrc).

```bash
nvm use
npm i --legacy-peer-deps
npm run setup      # builds the shared packages
npm run dev        # runs Electron and the React app together
```

The full guide (project structure, tests, linting, pull requests) is in [contributing.md](contributing.md).

### Command line

The CLI in `packages/routejay-cli` runs collections from a terminal or CI with the same engine as the app. The command is `routejay`; `bru` still works as an alias:

```bash
routejay run                      # every request in the collection
routejay run request.bru          # a single request
routejay run folder --env Local   # a folder against an environment
routejay check --drift ../api     # what no longer matches your project
routejay import openapi --source spec.yaml --output ./collection
```

Package names (`@routejay/*`), folders and the `.bru` and `.yml` formats keep Bruno's names so that collections stay compatible.

## Relationship with Bruno

Routejay keeps Bruno's file formats and takes selected fixes from it one by one; it does not merge Bruno wholesale.

`Bruno` and its logo are trademarks of their owners and are not used by Routejay. Bruno's MIT copyright notice is kept in [license.md](license.md), and the *About* window says that Routejay is based on Bruno.

## Contributing and security

- How to work on Routejay: [contributing.md](contributing.md) · how the project decides: [governance.md](governance.md)
- Reporting a vulnerability: [security.md](security.md)

## License

[MIT](license.md), as Bruno.
