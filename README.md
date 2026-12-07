<div align="center">

# LinearBits Extensions (`linear-extensions`)

**All open-source LinearBits browser extensions, shared recording tools, and platform SDK extension modules in one npm workspaces monorepo.**

[![License: AGPL-3.0-or-later](https://img.shields.io/badge/license-AGPL--3.0--or--later-2563eb)](LICENSE)
![7 workspaces](https://img.shields.io/badge/workspaces-7-0ea5e9)
![Node 24.19+](https://img.shields.io/badge/node-%3E%3D24.19.0-16a34a)

</div>

Created by **Ahmed Abdelmaaboud**.

## Workspaces

| Group | Workspace | Package | Version | Purpose |
| --- | --- | --- | --- | --- |
| Shared Library | [`packages/recording-tools`](packages/recording-tools/README.md) | `@linearbits/recording-tools` | `1.0.0` | Shared React recording/annotation overlay (`RecordingTools`) and remote control protocol (`useRecordingToolsRemote`) |
| Browser Extension | [`extensions/creators`](extensions/creators/README.md) | `@linearbits/extension-creators` | `1.0.4` | **LinearBits Creators** Chrome MV3 extension (off-page capture dock, screen annotations, floating teleprompter) |
| Browser Extension | [`extensions/job-companion`](extensions/job-companion/README.md) | `@linearbits/extension-job-companion` | `0.8.4` | **Job Companion** browser MV3 extension (job capture, ATS fit, vault autofill, tracking, and AI Apply runner routines) |
| Browser Extension | [`extensions/leetcode`](extensions/leetcode) | `@linearbits/extension-leetcode` | `1.0.1` | **Spatial Memory Rooms for LeetCode** browser MV3 extension (pattern recognition hints & room links) |
| Platform Module | [`modules/animation-hub`](modules/animation-hub/README.md) | `@linearbits/ext-animation-hub` | `1.0.1` | **Animation Hub** developer authoring studio module (`id: 'animation-hub'`) |
| Platform Module | [`modules/course-workbench`](modules/course-workbench/README.md) | `@linearbits/ext-course-workbench` | `1.0.1` | **Course Workbench** platform module (calculators, flashcards, glossary, cheatsheets) |
| Platform Module | [`modules/study-journal`](modules/study-journal/README.md) | `@linearbits/ext-study-journal` | `1.0.1` | **Study Journal** full-stack platform module (TS UI + Go `/api/ext/study-journal/*` backend) |

## Prerequisites

- Node.js `24.19.0` (see [`.nvmrc`](.nvmrc))
- `zip` and `unzip` CLI utilities (used when packaging Chrome extension archives)

## Quick start

```bash
npm ci
npm run check
```

Browse the generated static surface & export hub locally:

```bash
npm run preview
```

## Workspace Commands

| Command | What it runs |
| --- | --- |
| `npm run arch` | Enforces package metadata, AGPL license parity, lockfile parity, boundary isolation, Go backend rules, broken doc links, file-size ratchets, and zero circular imports (`scripts/check-arch.mjs`). |
| `npm run typecheck` | Runs `tsc --noEmit` across all TypeScript workspaces (`recording-tools`, `creators`, `leetcode`, `study-journal`, `course-workbench`, `animation-hub`). |
| `npm test` | Runs monorepo tooling tests (`test/monorepo.test.mjs`) plus every workspace's test suite. |
| `npm run build` | Builds `@linearbits/recording-tools`, browser extensions, and compiled `@linearbits/sdk` platform modules. |
| `npm run package` | Packages the Chrome MV3 extension archives (`creators`, `job-companion`, `leetcode`). |
| `npm run pages:build` | Builds the static extensions & modules hub in `preview/`. |
| `npm run preview` | Builds and serves the static hub locally at `http://127.0.0.1:4173/`. |
| `npm run pack:tarballs` | Builds and packs tarballs into `.local/tarballs` (supports `-- --out <dir>` and `-- --only <slug,...>`). |
| `npm run check` | Runs `arch`, `typecheck`, `test`, `build`, `package`, extension checks, and `pages:build` end to end. |

### Packaging tarballs for `linear-bits`

`linear-bits` consumes pinned `.tgz` releases from `../linear-bits/packs/libs/` (`recording-tools`, `extension-creators`, `extension-job-companion`) and `../linear-bits/packs/extensions/` (`ext-study-journal`, `ext-course-workbench`, `ext-animation-hub`), synchronized via:

```bash
npm run workspace:sync -- --only linear-extensions
```

### Individual extension guides

- **LinearBits Creators**: see [`extensions/creators/listing/store-listing.md`](extensions/creators/listing/store-listing.md)
- **Job Companion**: see [`extensions/job-companion/README.md`](extensions/job-companion/README.md) and [`extensions/job-companion/API.md`](extensions/job-companion/API.md)
- **LeetCode Memory Rooms**: see [`extensions/leetcode/CHROMEWEBSTORE.md`](extensions/leetcode/CHROMEWEBSTORE.md)
- **Study Journal**: see [`modules/study-journal/README.md`](modules/study-journal/README.md)
- **Course Workbench**: see [`modules/course-workbench/README.md`](modules/course-workbench/README.md)
- **Animation Hub**: see [`modules/animation-hub/README.md`](modules/animation-hub/README.md)

## Contributing & License

See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [SECURITY.md](SECURITY.md).

Licensed under the [GNU Affero General Public License v3.0 or later](LICENSE). Third-party names, marks, and dependencies retain their own terms.
