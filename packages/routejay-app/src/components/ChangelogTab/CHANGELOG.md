## What's New in Routejay

Routejay is a local-first API client. Your collections stay in plain files on your disk, and the app asks for no account.

### Nothing leaves your machine unless you start it

* **No telemetry.** The analytics code was removed, not just switched off.
* **No announcements.** The notifications bell, which only showed announcements from another project's server, is gone.
* **One exception, once a day.** Routejay reads the list of its own releases to find updates, and sends nothing about you. Strict network mode stops it.
* **Images from other servers wait for you.** A collection's documentation loads them only when you press Load.
* **OAuth2 works on your machine.** The sign-in redirect returns to a short-lived local address, so no web page has to hand the code back to the app.

### A failed request points at the cause

* **A 500 offers a way forward.** Connect your server's logs from the response itself. Send again and Routejay shows the likely cause and opens the line of code.
* **See the line that answered.** With your Node.js server connected, the Diagnosis tab of an answer shows the line that answered, turned the request down or failed, and the functions it went through. It is off until you connect it, and only ever connects to your own computer.
* **An expired session is one click.** When the server rejects the token and another request of the collection gives it, the response offers to send that one and repeat yours.
* **Your requests connect themselves.** The Journey module finds the fixed values that another response has, such as a token or an order number, and replaces the ones you accept with variables, all at once.
* **A path becomes a test.** In the Journey module, take a request and all the steps it needs to Runs, in order, or copy the command that runs them in the terminal or in CI.
* **Runs in the right order.** Runs tells you when a request goes before the one that gives it a value, and sorts them for you. The requests you choose and their order are still there when you open the app again.
* **Drift knows fields, types and headers.** With an OpenAPI description, the collection's overview lists what each request lacks, sends without it being described, or sends with another type.
* **And adds what is missing.** Accept the proposed fix and the request gains the required parameters, headers and fields it lacks, with the example values of the description.
* **You see it without looking for it.** Beside Requests, the sidebar says how many differences there are with your project. Click them to see the list.
* **More backends.** Routejay also reads the routes of NestJS, Next.js, Django, Go (Gin, Echo, Fiber, Chi, Gorilla Mux and `net/http`), Laravel and Ruby on Rails.
* **Code and logs in one step.** Choose your project's folder and Routejay asks which backend the collection calls, when there are several, and offers the logs of the Docker container that answers for it.
* **A collection from your code.** Choose your project's folder and Routejay creates the requests that are missing, without sending any. If your server publishes an OpenAPI description, it can read there what each route takes.
* **The environment is prepared for you.** Routejay finds the port where your project listens and the variables your requests lack, and creates the environment once you review it. It never opens your real `.env`.
* **`routejay check`** looks for problems in a collection from the terminal, and `--drift` compares it with your project. Its exit code makes a CI job fail.

### Your own coding agent can use Routejay

* **A local MCP server.** Turn it on in Preferences › Agent and Claude Code, Codex, Cursor or another agent can read the last failed request, with its server log lines and the route in your code. It listens only on your computer and is off until you turn it on.
* **It proposes, you decide.** The agent can send a request again to check its fix, and leaves its changes to your requests unsaved for you to review. Secret values stay hidden from it.

### Mock servers

* **An API that answers before it exists.** Create a mock server from a collection's examples or from an OpenAPI file, and choose the answer with rules. It listens only on your computer.

### Test who can read what

Test authorization, in a request's menu, sends it again without credentials or as another environment, and shows whether the server refuses. It works against your computer and the servers you say are yours.

### This is right

Turn a good answer into a test with one click. Routejay sends a GET again to leave out what always changes, and shows you every value before writing it.

### Run with data

* **Once for each row.** Choose a CSV or JSON file in the runner and its columns become variables. Each row has its own results, and starts without the variables of the one before.
* **The same in the terminal** with `--csv-file-path`, `--json-file-path` and `--iteration-count`.

### Production asks before it changes

* **Mark an environment as production** with the shield in the environments editor. It shows in red, and Routejay asks before a POST, PUT, PATCH, DELETE, GraphQL mutation, gRPC call or WebSocket goes out with it, scripts included.
* **A run asks once**, and your coding agent can only read there.

### Git, without leaving the app

* **Changes, history and branches** of a collection, shown as requests instead of raw text.
* **Conflicts part by part.** Keep your headers and their body, and see who changed each one.
* **Nothing runs by surprise.** A repository whose own configuration runs commands is not touched until you trust it.

### Come from Postman without losing work

Collections in the v2.0, v2.1 and v3 formats are imported, with a report of anything that could not be carried over.

### Bring in what the browser recorded

* **Import a HAR file** and get its API calls as a collection, once each and without images, styles or scripts.
* **Your session stays out.** Cookies, tokens and passwords become empty secret variables, and Routejay tells you which to fill in.
* **Paste what you have.** The URL bar and the new request dialog read a cURL command, a `fetch` call, a raw HTTP request, an entry of a HAR or a line of your server's log.

### Documentation you can hand over

* **One light file, no connection.** Generate Docs writes a page with search, code samples, your saved examples and an environment switch. It works for one folder too, and prints to PDF.
* **Whoever gets it takes it their way.** The Download button offers PDF, Markdown or the collection to open in Routejay, and says what each one is for. The page has a new look, light and dark.
* **Secrets stay out.** Tokens and passwords written by hand become variables, and Routejay tells you how many.
* **From the terminal.** `routejay docs generate` writes the same page, or Markdown for a repository or an AI agent.

### Large responses open at once

The first part of a response over 10 MB shows immediately, with buttons to show it all or save it to a file.

### You always know when you are offline

A short label at the top of the window says when the computer has no route to the network, and a brief "Back online" appears when it returns. Features that were waiting for the network resume by themselves.

### AI is optional and does nothing until you ask

* **Off by default.** With it off, no AI control is visible and nothing is sent anywhere.
* **Bring your own key, or run locally.** OpenAI, Anthropic, any OpenAI-compatible service, or a local model such as Ollama with no key.
* **See what would be sent.** The "What's sent" view shows the exact text, with secrets already hidden, before you press Send.
* **Review before sending.** Turn on a confirmation step to approve every AI request.
* **Secrets are hidden, and put back for you.** Tokens, passwords and keys in your requests are replaced with numbered placeholders before sending. When the assistant rewrites a script, the real values return when you apply the change.
* **Autocomplete is a separate switch** and stays off until you enable it.

### The app adapts to you

* **English and Spanish**, themes you can import, and Vim mode in the code editors (Preferences › Keybindings).
* **Portable mode.** Create a `routejay-data` folder next to the app and everything stays in it, ready for a USB drive.
* **Updates on your terms.** Install, postpone or skip a version. Security fixes always install, when you close the app.

### Housekeeping

* The licences of everything Routejay is built with are in Preferences › Support.
* The app is now called Routejay. Collection files keep the same formats and still open in other tools that read them.
* Help, Support and the error screens link to Routejay's own guide, issue tracker and source code, and to no other project.
* Routejay has its own application icon.
