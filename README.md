# LinearBits Browser Extensions (`linear-extensions`)

Open-source browser extensions and shared capture overlay for [LinearBits](https://linearbits.com) (`LinearBits/linear-pad`).

Created by **Ahmed Abdelmaaboud**.

## Packages & Extensions

| Workspace | Package | Purpose |
| --- | --- | --- |
| [`packages/recording-tools`](packages/recording-tools) | `@linearbits/recording-tools` | Shared React recording/annotation overlay (`RecordingTools`) and remote control protocol (`useRecordingToolsRemote`) used by Creators and LinearBits Web |
| [`extensions/creators`](extensions/creators) | `@linearbits/extension-creators` | **LinearBits Creators** Chrome MV3 extension (off-page capture dock, screen annotations, floating teleprompter) |
| [`extensions/job-companion`](extensions/job-companion) | `@linearbits/extension-job-companion` | **Job Companion** browser MV3 extension (job capture, ATS fit, vault autofill, tracking, and AI Apply runner routines) |
| [`extensions/leetcode`](extensions/leetcode) | `@linearbits/extension-leetcode` | **Spatial Memory Rooms for LeetCode** browser MV3 extension (pattern recognition hints & room links) |

## Prerequisites

- Node.js `24.19.0` (see [`.nvmrc`](.nvmrc))
- `zip` and `unzip` CLI utilities (used when packaging extension archives)

## Quick start

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run package
```

### Packaging tarballs for `linear-bits`

`linear-bits` consumes pinned `.tgz` releases of `@linearbits/recording-tools`, `@linearbits/extension-creators`, and `@linearbits/extension-job-companion` from `../linear-bits/course-packs/`. To build and pack updated tarballs:

```bash
npm run pack:tarballs -- --out ../linear-bits/course-packs
```

### Individual extension guides

- **LinearBits Creators**: see [`extensions/creators/listing/store-listing.md`](extensions/creators/listing/store-listing.md)
- **Job Companion**: see [`extensions/job-companion/README.md`](extensions/job-companion/README.md) and [`extensions/job-companion/API.md`](extensions/job-companion/API.md)
- **LeetCode Memory Rooms**: see [`extensions/leetcode/CHROMEWEBSTORE.md`](extensions/leetcode/CHROMEWEBSTORE.md)

## Contributing & License

See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [SECURITY.md](SECURITY.md).

Licensed under the [GNU Affero General Public License v3.0 or later](LICENSE). Third-party names, marks, and dependencies retain their own terms.
