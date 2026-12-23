### Publishing RestLab

**English** | [Español](docs/publishing/publishing_es.md)

RestLab has no public release and is not on any package manager yet. The first installers (Linux first) are planned in roadmap §8.2, with checksums and an SBOM for each download.

Until then, please do not publish builds of RestLab to package managers or app stores. When releases exist, this file will list the official channels.

#### Release notes that RestLab reads

Preferences › Updates (and Help › Check for Updates…) lists the releases newer than the installed version, with their notes, when the user asks. Two HTML comments in a release's notes, which GitHub does not show, change what it says:

- `<!-- restlab:security -->` marks the release as a security fix.
- `<!-- restlab:minimum-version 1.0.3 -->` tells anyone on a version below 1.0.3 that they must update. Use it for a fix too important to skip.

Drafts are never listed, and prereleases only for someone already on one.

Never publish RestLab, or a build of it, under the name or logo of **Bruno**: they are trademarks of their owners. Bruno's own distribution policy is in the Bruno repository.
