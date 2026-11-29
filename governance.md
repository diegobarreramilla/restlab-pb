## Governance

**English** | [Español](docs/governance/governance_es.md)

RestLab is a maintainer-led fork of Bruno. This document says how decisions are made and what does not change.

### What does not change

These rules come before any feature, and a change that breaks one is not accepted:

1. **Local-first.** No account, no telemetry, and no network call the user did not start. A new outbound connection must be started by the user or sit behind a preference that is off by default, and it is listed in [`docs/privacy/network-inventory.md`](docs/privacy/network-inventory.md).
2. **AI is optional.** Off by default, invisible while off, with the user's own key or a local model, secrets redacted with a preview, and never running in the background.
3. **Useful without AI.** Nothing that nags, interrupts or advertises paid tiers.
4. **Collections keep loading.** Files written by Bruno or by an older RestLab open and save without losing data.

### How decisions are made

- **The plan** lives in [`docs/ROADMAP.md`](docs/ROADMAP.md): each goal says why it exists, how it is done and when it counts as done. Open decisions are listed there with a recommendation, and each one is recorded when it is taken.
- **New ideas** go to [`docs/superpowers/ideas/`](docs/superpowers/ideas/) and enter the roadmap only if they strengthen the promise or make the app useful without AI, reuse something that exists, and have a checkable "done when".
- **What was done each day**, how it was checked and what is pending is in [`docs/sessions/`](docs/sessions/README.md).
- **Bruno's changes** are brought in one by one after review, never merged wholesale ([`docs/upstream-sync.md`](docs/upstream-sync.md)).

### Contributions

Bug reports and ideas are welcome once the repository is public. Pull requests should follow [contributing.md](contributing.md). The maintainer decides what enters the product, weighing it against the rules above; a contribution can be good and still not fit.

### Commercial versions

There are none. If one is ever considered, what stays free forever will be written down and published **before** any paid code is written (roadmap §11.5).
