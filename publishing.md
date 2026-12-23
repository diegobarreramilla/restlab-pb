### Publishing RestLab

**English** | [Español](docs/publishing/publishing_es.md)

RestLab has no public release and is not on any package manager yet. The first installers (Linux first) are planned in roadmap §8.2, with checksums and an SBOM for each download.

Until then, please do not publish builds of RestLab to package managers or app stores. When releases exist, this file will list the official channels.

#### Release notes that RestLab reads

Once a day an installed RestLab reads the list of releases (`src/app/auto-update.js`); Preferences › Updates (and Help › Check for Updates…) also lists them when the user asks. Two HTML comments in a release's notes, which GitHub does not show, make the release **mandatory**:

- `<!-- restlab:security -->` marks the release as a security fix.
- `<!-- restlab:minimum-version 1.0.3 -->` tells anyone on a version below 1.0.3 that they must update. Use it for a fix too important to skip.

A mandatory release is looked for even when the user turned automatic updates off, and cannot be postponed or skipped: the Windows installer and the AppImage download it and install it when the app closes; macOS (unsigned), `.deb` and portable copies show a notice with the download. Any other release is optional: it installs the same way only while *Install updates automatically* is on, and the user can postpone it a week or skip it. Strict network mode stops every check.

Drafts are never listed, and prereleases only for someone already on one. A release must carry the `latest.yml` and `latest-linux.yml` the workflow uploads: the updater downloads that exact release's files and checks their SHA-512.

#### The CLI on npm

The CLI (`restlab`, with `bru` as an alias) is ready to publish but not published: its npm name is still to be chosen. It uses RestLab's own versions of the monorepo packages, which share their names with Bruno's packages on npm, so it is not published from `packages/bruno-cli` directly. Instead:

1. Build the shared packages (`npm run setup`).
2. `npm run pack:cli -- --name <npm-name>` writes `packages/bruno-cli/out-npm/<npm-name>-<version>.tgz`, with the internal packages inside it and their dependencies added to the CLI's.
3. Check it in a clean folder: `npm install <file>.tgz`, then `npx restlab --version` and `npx restlab run` on a collection.
4. `npm publish <file>.tgz` from the account that owns the name.

#### Rehearsing an update before publishing

`RESTLAB_UPDATE_SERVER` points an installed RestLab at a test server instead of GitHub: it reads `<server>/releases` (the same JSON as GitHub's releases API) and downloads from `<server>/download/v<version>/`. Build the next version with `-c.extraMetadata.version=<version>`, serve its `latest-linux.yml` and AppImage there, start the current AppImage with the variable set, and check that the new version installs when the app closes.

Never publish RestLab, or a build of it, under the name or logo of **Bruno**: they are trademarks of their owners. Bruno's own distribution policy is in the Bruno repository.
