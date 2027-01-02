# Routejay guide

**English** | [Español](README_es.md)

Routejay is a desktop client for exploring and testing APIs. This guide covers what makes it different and the few things you may need to set up. *Help › Documentation* in the app opens this page.

- [Opening it for the first time](#opening-it-for-the-first-time)
- [The local-first promise](#the-local-first-promise)
- [Your project next to your requests](#your-project-next-to-your-requests)
- [Your coding agent](#your-coding-agent)
- [Testing authorization](#testing-authorization)
- [Import what the browser recorded](#import-what-the-browser-recorded)
- [Run a collection with data](#run-a-collection-with-data)
- [Mark an environment as production](#mark-an-environment-as-production)
- [Git](#git)
- [Vim mode](#vim-mode)
- [Large responses](#large-responses)
- [Turning on AI and seeing what it sends](#turning-on-ai-and-seeing-what-it-sends)
- [OAuth2: the callback address](#oauth2-the-callback-address)
- [Where everything lives on disk](#where-everything-lives-on-disk)
- [Reporting a problem](#reporting-a-problem)

## Opening it for the first time

Download Routejay only from [its releases on GitHub](https://github.com/diegobarreramilla/routejay-pb/releases). The installers are not signed with an Apple or Microsoft certificate, so the system warns you the first time. Each release has a `SHA256SUMS` file. To check that your download is the published file, compare its line there with the result of:

- **Linux:** `sha256sum <file>`
- **macOS:** `shasum -a 256 <file>`
- **Windows (PowerShell):** `Get-FileHash <file>`

Then, if the sums match:

- **macOS (beta).** The macOS version goes through automated tests but still needs thorough testing on real Macs: if something fails, [tell us](https://github.com/diegobarreramilla/routejay-pb/issues). Open the file, and close the warning that says Apple could not check it. Go to *System Settings › Privacy & Security*, scroll down to the message about Routejay and choose **Open Anyway**. The button is there for about an hour after the attempt. macOS may ask once for the installer and once more for the app.
- **Windows.** If *Windows protected your PC* appears, choose **More info** and then **Run anyway**.
- **Linux.** Make the AppImage executable before opening it: `chmod +x routejay_*.AppImage`. The `.deb` and `.rpm` packages install with your system's package manager.

Do not turn Gatekeeper or SmartScreen off for Routejay: these steps allow this app and nothing else.

## The local-first promise

- **No account and no telemetry.** Routejay measures nothing about you.
- **No network call you did not start, except the update check.** The requests you send go to the servers you enter. Once a day Routejay asks GitHub for the list of its releases, sending nothing about you: security fixes always install when you close the app, and other versions do too unless you turn off *Preferences › Updates › Install updates automatically*. Strict network mode stops the check. Apart from that, the only thing that repeats in the background is the OpenAPI sync of a collection, and only when you gave it a URL. AI and looking up a server's routes stay off until you use them.
- **Your collections are plain files** (`.bru` or `.yml`) in a folder you choose, ready for Git. Collections made with Bruno open and save without changes.

To check it yourself, open *Preferences › General › Privacy*:

- **Where your data lives** lists the app data folder and the folder of every open collection, with buttons to copy the path or open it.
- **What can connect** lists everything that can reach the network or read your requests, and whether AI and the local agent server are on.
- **Strict network mode** stops Routejay's windows from loading anything from another machine (a remote image in the docs, a page shown as HTML) and pauses the OpenAPI sync. The requests you send, token requests and Git keep working. Privacy counts what was blocked since the app started; normally it is zero.

Every outbound connection and the code it comes from is listed in [`docs/privacy/network-inventory.md`](../privacy/network-inventory.md) (in Spanish).

## Your project next to your requests

A collection's *Overview* starts with **Your project**. Each row is optional, and nothing is read until you choose it.

- **The code.** Choose your API's folder. Routejay reads its routes (Express, NestJS, Next.js, FastAPI, Flask, Django, Spring Boot, ASP.NET Core, Go, Laravel, Ruby on Rails or an OpenAPI file) to suggest them as you type an address, and lists the saved requests that no longer match. With an OpenAPI description it also compares query parameters, headers and body fields: what is missing, unknown or of another type. It never shows the values you send. If every request adds the same start (`/api`) to the routes in the code, Routejay takes it as set outside it, by a proxy for example; `routejay check --drift` says so. While there are differences, the sidebar shows how many beside *Requests*. Click the number to see them.
  - **Create the requests that are missing.** From the routes no request calls, Routejay creates the ones you choose, in folders and with the server you say. It sends none of them.
  - **Add what a request lacks.** With an OpenAPI description, *Propose fix* adds the required parameters, headers and body fields a request does not send, with the example values of the description. You see the change first, and it stays unsaved until you save the request.
  - **Read what each route takes.** The code gives methods and paths. If your API publishes an OpenAPI description while it runs, open the project's row and choose *Read what each route takes from the running server…*: bodies, parameters and authentication come from there, once, when you ask. The code still says which routes exist.
  - **Prepare the environment.** When your requests use `{{baseUrl}}` or another variable that nothing defines, choose *Prepare environment…*. Routejay proposes one with the address where your project listens, found in `launchSettings.json`, `application.yml`, `package.json`, your code, `docker-compose.yml` or `.env.example`, and lists the variables left to fill in. It never opens your real `.env`, and creates nothing until you confirm.
  - **Several backends, or Docker.** If the folder holds more than one backend, Routejay asks which one this collection calls. And if a running container answers on an address of the project, it offers to show its logs too, in the same step. Only the names and ports of your containers are read, when you choose the folder.
- **The server's logs.** Choose a Docker container or a log file. After each response, the *Server* tab shows only what was written while the server was answering.
- **Diagnosis: the line of code that answered.** With your server's folder linked, the answer has a *Diagnosis* tab. On top is what to look at first: the line of your server that failed, turned the request down or answered it. To see it, start your server with `node --inspect` and press *Connect*. Each send then lists the functions it went through; open one to see its code, with what was not run dimmed. It works with Node.js 20 or later, in JavaScript and TypeScript, and only with functions of the linked folder. Requests answered at the same time are kept apart. Routejay connects only during each send, only to this computer (`127.0.0.1`), and is off again when you close the app. A send takes a little longer to start while it is on. The port of `--inspect` lets any program on your computer control that server: use it only while you develop.
- **Your agent.** Turn on the local MCP server so your own coding agent can read the last failure and the differences with the code.

When a response is a **500**, Routejay offers to connect the logs right there. Once connected, send again: it shows the likely cause and opens the line of code.

The same comparison runs in a terminal or in CI, and exits with code 14 when there is something to review:

```bash
routejay check --drift ../my-api
```

`routejay routes ../my-api` lists the requests that are missing. Add `--create` to create them, or `--complete` with the file of a request to add what its route requires.

## Following a value from one request to the next

A request often needs something another one answered: the token of the login, the id of the order just created. Routejay reads that from the collection itself, with nothing to draw or set up: a request **gives** the variables it saves after its response (in its variables, or with `bru.setVar` and `bru.setEnvVar` in a script) and **uses** the ones written as `{{name}}`.

- Over each request, a thread shows the environment it starts from, the requests that give it values, and who uses its response. A solid line means the value is there; a dashed one, that it is not yet.
- **Send the steps it needs** sends, in order, only the ones whose value is missing. When nothing is missing it sends them all again. It stops at the first one that fails and says which.
- The count of values opens a table with each one, what it is now and where it comes from. Secrets stay hidden.
- The **Journey** module (Alt+8) shows the whole collection joined that way. Choose a request to see what it takes and gives, and to send everything up to it.
- To repeat a path as a test, choose its last request there. **Open in Runs** prepares a run with only those steps, in order. **Copy command** gives the same for the terminal or CI, with the environment you have chosen. Add tests or assertions to the steps: without them, a step passes whenever the server answers, even with an error code. The command reads the saved files, and secret values are not in them: pass those with `--env-var name=value`.
- In Runs, Routejay warns when a request goes before the one that gives it a value, and **Sort** puts them in order. The requests you choose and their order stay on your computer for the next time you open the app; **Reset**, above the list, goes back to all of them. They are not written to the files, so a run of the whole collection in the terminal follows the order of the collection. Add `--sort-by-values` to `routejay run` to put them in order there too.
- When the server answers 401 and the credentials come from another request, the response offers **Send “Log in” and repeat**: it sends that request, and then yours with the new token. It names what it will send, and sends nothing until you press it.
- The Journey module also finds **possible connections**: HTTP and GraphQL requests that send a fixed value found in the response of another one, received since you opened the app or saved as an example. Choose which ones to connect, and then save the requests. The ones marked as doubtful match only by name or by a very common value, so they start unchosen. Values set in the collection or a folder, and XML or text bodies, are not looked at.

Sending the steps really sends them: if one creates an order, it creates another each time. Values built inside a script with a name that is not written out, such as `bru.setVar(name, …)`, cannot be followed.

## Turn a good answer into a test

When an answer is right, choose *This is right* in its menu, or *Turn this answer into a test* in the Tests tab. Routejay writes a test that fails when the status, a field or a value is no longer the same.

- **What always changes is left out.** A `GET` is sent once more, and what differs between the two answers is only checked by its type. Other methods are not sent again: dates, identifiers and tokens are recognised by their form.
- **You see all it writes.** The values are listed before you accept, and you can leave out any of them, or all. What looks like a credential or is in a secret variable is never written; an e-mail address, only if you check it.
- **Lists** are checked by the fields of their items, not by their values.

It is ordinary code in the request's *Tests*, so you can edit it, and `routejay run` runs it too. Doing it again replaces the earlier one.

## Documenting your API

1. Open the menu of the collection, or of a folder, and choose **Generate Docs**.
2. Tick the environments to include and press **Generate**. You get a single HTML file.
3. Open it, send it, or upload it to any file server.

The page has search, code in four languages and your saved examples. A token or password written by hand becomes a variable, but look at the page before you publish it: a secret in a field with an ordinary name can go unnoticed. To leave something out, give it the tag `no-docs`.

Whoever reads it can press **Download** to take it all as PDF, as Markdown, or as a collection to open in Routejay.

From the terminal: `routejay docs generate`, or `routejay docs generate --format markdown`.

## Mock servers

A mock server answers on your computer in place of the real one, so you can build a front end or test an error before the backend exists. It listens only on this computer and never calls another one.

Create it from the **Mock Servers** section of the sidebar, the menu of a collection or the menu of an API spec:

- **From a collection.** Each saved example becomes a response. A request without examples answers 200 with an empty JSON until you change it, and Routejay says how many there are.
- **From an API spec.** Each status the OpenAPI file describes becomes a response, with its example or data made from its schema. The paths hang from the address in `servers`: with `https://api.test/v1`, `/pets` answers at `/v1/pets`.
- **Standalone.** You write the responses.

When a route has several responses, **rules** choose one by a query parameter, a header or a field of the body. A response without rules answers whatever the others do not. Examples of the same route with different query parameters get their rules on their own.

The **Request Log** shows each call, the response that was chosen and why. Mock servers are saved in the `mocks/` folder of the workspace, so they are still there when you open the app again, and you can keep them in git.

## Your coding agent

*Preferences › Agent* turns on a local MCP server that Claude Code, Codex, Cursor or another agent you already use can call. It is off by default, listens only on `127.0.0.1` and asks for a token; the same screen gives the command or the configuration to copy.

The agent can read the last failed request (with the server's log lines and the route in your code) and the differences between your requests and the project, with secret values hidden. It can also check the open collections for problems and see where a request takes its values from: it gets names, never the values of variables. It can send a request again exactly as you last sent it, and propose a change to one or a test made from its last response. A sent POST, PUT or DELETE changes data on your server again. What it proposes stays unsaved until you review it. When routes of your project have no request, it can take you to the collection's *Overview*, where you choose which to create.

## Testing authorization

**Test authorization…**, in a request's menu, sends it again without credentials, or with the credentials of another environment (another user). It shows only the status and size of each answer, runs no script and leaves your cookies alone. It works against your computer; for any other host, Routejay asks you to say it is yours. *Save as a request in Security* keeps the test in the collection.

## Import what the browser recorded

Record a site in the browser's developer tools (*Network*), save the recording as a HAR file and import it like any other collection, or with `routejay import har --source recording.har --output .`

- **Only the API calls arrive**, once each. Images, styles, scripts and pages stay out. With several servers, each gets its folder.
- **No cookie, token or password is imported.** A recording holds your session, so Routejay puts a secret variable in place of each one, empty, and tells you which to fill in. It recognizes them by their name and by their shape: look over the requests before sharing the collection.
- **Files you uploaded** are not in the recording. Choose them again.

### Paste a request

Paste any of these in the URL bar, or in *New Request › From copied text*, and Routejay fills in the request: a cURL command, a `fetch` call (from the browser or from your code), a raw HTTP request, one entry of a HAR, or a line of a server's log. A log only has the path, so the request keeps the server it had. Code is read, never run: a value it does not know becomes a variable, such as `{{userId}}`. Any other text is pasted as it is.

## Run a collection with data

In the runner, *Data › Choose a CSV or JSON file* repeats the run once for each row. Each column is a variable: with a `user` column, write `{{user}}` in the request or `bru.getVar("user")` in a script. From the terminal:

```bash
routejay run --csv-file-path users.csv
routejay run folder --json-file-path users.json --iteration-count 5
```

- **The file.** A CSV has the names of the columns in its first line, separated by commas, semicolons or tabs. A JSON is a list of objects. The app and the terminal read it the same way.
- **Each row starts clean.** What a script keeps with `bru.setVar` is gone in the next row. What it saves in an environment stays, as in any run, and so do the cookies.
- **Fewer rows, or no file.** With a file, the number of iterations says how many of its first rows to run. Without one, it repeats the run that many times.
- **Reports.** The JSON, JUnit and HTML reports say which iteration each result belongs to. The rows are not copied into them, but the requests sent with their values are.

## Mark an environment as production

In the environments editor, the shield next to an environment's name marks it as production. It then shows in red wherever it is chosen, and Routejay asks before sending anything that can change data with it:

- POST, PUT, PATCH, DELETE and GraphQL mutations, also when a script sends them, with `bru.sendRequest` or, in safe mode, with `axios`. Reads go out without a question.
- gRPC calls and WebSockets, always: nothing in them says whether they write.
- A folder or collection run asks once, and the answer holds for the whole run.
- Your coding agent can only read in production.

An environment that inherits from a marked one counts too. The mark is yours: it is kept in the app data folder, so your team does not see it and the `routejay` command does not ask. A script in developer mode that uses its own HTTP library is not covered.

## Git

The **Git** module shows the changes, history and branches of the collection in front of you, and can commit, fetch, pull and push with the `git` installed on your computer. Changes are shown as requests; *Show as text* gives the raw file. In a conflict, choose a side or mix both part by part.

If the repository's own configuration, or that of a submodule, runs commands (filters, hooks, helpers), Routejay lists them and runs no git there until you press *Trust this repository*. Do it only if you know where the folder came from.

## Vim mode

*Preferences › Keybindings › Vim mode in code editors*. Bodies, scripts, tests, documentation and files open in Vim's normal mode; text fields stay as they are.

## Large responses

From 10 MB, Routejay shows the first part of the response at once. *Show all* loads the rest, up to 50 MB, and *Save to file* works at any size. The filter searches the whole response.

## Turning on AI and seeing what it sends

AI is off by default and nothing about it shows until you turn it on. Routejay has no AI service of its own: you bring a key from a provider, or a model running on your machine.

1. Open *Preferences › AI* and switch on **AI Features**.
2. Choose where the answers come from:
   - **OpenAI or Anthropic:** paste your API key in that provider's card. *Test connection* checks it. Keys are encrypted with your system's keychain before they are saved.
   - **A model on your machine:** under *OpenAI-Compatible Endpoints*, add the **Ollama (local)** preset (`http://localhost:11434/v1`). It needs no key, and nothing leaves your machine.
   - **Any other OpenAI-compatible service:** add an endpoint with its address and, if it asks for one, a key.
3. Use it where you need it: the *AI Assistant* panel to ask about a request, or the *Generate* buttons of the script and test editors.

**Inline autocomplete** in the script editors sends your code while you type, so it has its own switch in *Preferences › AI*, also off by default.

### What is sent

Before anything goes to a provider, Routejay hides what looks secret: sensitive headers and parameters, passwords in URLs, values shaped like credentials (tokens, API keys, private keys), and the values of secret variables. Of a response, only its shape is sent (keys and types), not its values. You can add your own header and variable names to hide in *Preferences › AI*.

To see it for yourself:

- **See exactly what will be sent** in the AI Assistant opens the text that would go out, with every hidden value marked and counted.
- **Review before sending** (*Preferences › AI*) shows that same preview every time and waits for you to press *Send*.

Hidden values are replaced by markers such as `<redacted:1>`, and Routejay puts the real values back in what the assistant writes, so applying a suggestion never wipes a real value. A secret with no recognizable shape inside free text may not be detected; that is what the preview is for.

## OAuth2: the callback address

For the *Authorization Code* and *Implicit* grants, Routejay receives the provider's reply on your own machine. The default callback address is:

```
http://127.0.0.1:47831/oauth2/callback
```

1. In your provider's settings (the OAuth application you created at GitHub, Google, Auth0…), add that address to the allowed redirect or callback URLs.
2. In the request's *Auth* tab, choose OAuth 2.0 and leave *Callback URL* at its default.
3. Press **Get Access Token** and sign in.

By default the sign-in happens in a Routejay window. To use your usual browser instead (handy when you are already signed in there, or for passkeys), turn on *Use System Browser for OAuth2 Authorization* in *Preferences › General*. Routejay then listens on `127.0.0.1` only until the reply arrives, you cancel, or five minutes pass.

- **Port 47831 already in use:** change the port in *Callback URL* and register the new address with your provider.
- **Write `127.0.0.1`, not `localhost`:** only the numeric address is treated as local.
- Tokens are saved encrypted and reused after a restart, so you do not have to sign in again each time.

## Where everything lives on disk

| What | Where |
|---|---|
| Collections, requests, collection and folder settings, environments | The collection's folder, which you chose. Plain `.bru` or `.yml` files |
| Environment values marked as secret | Not in the collection: encrypted in the app data folder, so they stay out of Git |
| Preferences, global environments, saved OAuth2 tokens and AI keys (both encrypted) | The app data folder |
| Unsaved changes, kept so they come back after a crash | The app data folder |
| The copy of the `.bru` files made when a collection is migrated to YAML | The app data folder, kept for the days set in *Preferences › General* (30 by default) |

The app data folder depends on your system. *Preferences › General › Privacy › Where your data lives* shows the exact path. For an installed Routejay it is usually:

- Linux: `~/.config/Routejay`
- macOS: `~/Library/Application Support/Routejay`
- Windows: `%APPDATA%\Routejay`

Uninstalling Routejay does not delete this folder, nor your collections: your data is still there if you install it again. To remove everything, delete the folder yourself.

### Portable mode

To carry Routejay on a USB drive, or use it on a computer without leaving anything behind, create a folder named **`routejay-data`** next to the app: beside the `.exe` on Windows (the `…_win_portable.exe` download runs without installing), beside the `.AppImage` file on Linux, or beside `Routejay.app` on macOS. When Routejay starts and finds that folder, it keeps everything there instead of the folders above: preferences, environments, secrets, history and caches, and new collections go to `routejay-data/collections`. Secrets stay encrypted with the system's keychain, so they only open on the computer that saved them. A portable copy does not install updates by itself; it tells you when there is one.

## Reporting a problem

Open an issue at **[github.com/diegobarreramilla/routejay-pb/issues](https://github.com/diegobarreramilla/routejay-pb/issues)**. *Preferences › Support › Report Issues* goes to the same place, and some screens open it with the details already filled in:

- **The developer console** (the *Dev Tools* button in the status bar): an error's details have a *Report Issue* button, with the message and stack trace filled in.
- **The import report** for Postman and Insomnia: *Report on GitHub* lists what could not be imported. Checking *Include failed request data* adds those requests too.

Before you send it, read what was filled in and remove anything private: an error message or a request can contain a URL, a header or a token. Add the diagnostic information: *Help › Copy Diagnostic Information…* (or *Preferences › Support*) shows your Routejay, Electron and system versions and a few settings, never addresses, paths, names or keys, and copies that text once you have read it.

To report a security vulnerability, do not open a public issue: follow [security.md](../../security.md).
