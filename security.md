## Security

**English** | [Español](docs/security/security_es.md)

RestLab handles API keys, tokens and private URLs, so security problems are treated as the most urgent kind of bug.

## Reporting a vulnerability

RestLab does not have a public repository yet. Until it does, report a vulnerability privately to the maintainer rather than in any public place. Once the repository is public, use GitHub's **private vulnerability reporting** on it (*Security → Report a vulnerability*); this file will be updated with the link.

**Please do not report security vulnerabilities in public issues or discussions.**

Include as much as you can:

- **Type of issue** (for example a secret sent in clear, a file read outside the collection, a malicious npm package).
- **Affected files** and where in the code (commit, branch or path).
- **Any special configuration** needed to reproduce it.
- **Steps to reproduce** and, if you have one, a proof of concept.
- **Impact:** what an attacker could do with it.

## What is in scope

Everything in this repository, and in particular the places where RestLab's promise could break:

- a network connection the user did not start (see [`docs/privacy/network-inventory.md`](docs/privacy/network-inventory.md));
- secrets reaching an AI provider, a log or an export without the redaction and the preview;
- the OAuth2 loopback receiver, the `restlab://` scheme and the viewers that open local files.

Vulnerabilities in Bruno itself should also be reported to the Bruno project, following its own security policy.
