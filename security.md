## Security

**English** | [Español](docs/security/security_es.md)

Routejay handles API keys, tokens and private URLs, so security problems are treated as the most urgent kind of bug.

## Reporting a vulnerability

Use GitHub's **private vulnerability reporting** on the repository: [Report a vulnerability](https://github.com/diegobarreramilla/routejay-pb/security/advisories/new) (*Security → Report a vulnerability*). Only the maintainer sees the report.

**Please do not report security vulnerabilities in public issues or discussions.**

Include as much as you can:

- **Type of issue** (for example a secret sent in clear, a file read outside the collection, a malicious npm package).
- **Affected files** and where in the code (commit, branch or path).
- **Any special configuration** needed to reproduce it.
- **Steps to reproduce** and, if you have one, a proof of concept.
- **Impact:** what an attacker could do with it.

## What to expect

- **Supported versions:** the latest published release. Fixes come out in a new release, not as patches for older ones.
- **First answer:** within 7 days, saying whether the problem was reproduced.
- **Fix:** a confirmed problem goes ahead of any other work. If it needs more than 90 days, the report is updated with the reason.
- **Disclosure:** once the fixed release is out, an advisory is published, with credit to you if you want it. Please keep the details private until then.

## What is in scope

Everything in this repository, and in particular the places where Routejay's promise could break:

- a network connection the user did not start (see [`docs/privacy/network-inventory.md`](docs/privacy/network-inventory.md));
- secrets reaching an AI provider, a log or an export without the redaction and the preview;
- the OAuth2 loopback receiver, the `routejay://` scheme and the viewers that open local files.

Vulnerabilities in Bruno itself should also be reported to the Bruno project, following its own security policy.
