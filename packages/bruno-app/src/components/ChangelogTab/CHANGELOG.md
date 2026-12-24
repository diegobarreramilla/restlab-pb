## What's New in RestLab

RestLab is a local-first API client. Your collections stay in plain files on your disk, and the app asks for no account.

### Nothing leaves your machine unless you start it

* **No telemetry.** The analytics code was removed, not just switched off.
* **No announcements.** The notifications bell, which only showed announcements from another project's server, is gone.
* **Images from other servers wait for you.** A collection's documentation loads them only when you press Load.
* **OAuth2 works on your machine.** The sign-in redirect returns to a short-lived local address, so no web page has to hand the code back to the app.

### A failed request points at the cause

* **A 500 offers a way forward.** Connect your server's logs from the response itself. Send again and RestLab shows the likely cause and opens the line of code.
* **Drift knows fields, types and headers.** With an OpenAPI description, the collection's overview lists what each request lacks, sends without it being described, or sends with another type.
* **`restlab check`** looks for problems in a collection from the terminal, and `--drift` compares it with your project. Its exit code makes a CI job fail.

### Documentation you can hand over

* **One light file, no connection.** Generate Docs writes a page with search, code samples, your saved examples and an environment switch. It works for one folder too, and prints to PDF.
* **Secrets stay out.** Tokens and passwords written by hand become variables, and RestLab tells you how many.
* **From the terminal.** `restlab docs generate` writes the same page, or Markdown for a repository or an AI agent.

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

### Housekeeping

* The app is now called RestLab. Collection files keep the same formats and still open in other tools that read them.
* Help, Support and the error screens link to RestLab's own guide, issue tracker and source code, and to no other project.
* RestLab has its own application icon.
