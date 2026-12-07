# Contributing to LinearBits Extensions

Thank you for helping improve the LinearBits browser extensions, shared recording tools, and platform SDK extension modules.

## Propose a change

1. Fork the repository and branch from `main`.
2. Install Node.js `24.19.0` (matching [`.nvmrc`](.nvmrc)) and run `npm ci`.
3. Make changes in the relevant workspace under `packages/`, `extensions/`, or `modules/`.
4. Run verification before opening a pull request:
   - `npm run arch`
   - `npm run typecheck`
   - `npm test`
   - `npm run build`
   - `npm run package` (when packaging extension archives)
   - `npm run check` (full verification including static preview hub)
5. Open a pull request describing what changed, why, and which checks you ran.

## Ground rules

- Keep browser extension manifest permissions minimal and reviewable; update store permission docs alongside any manifest permission change.
- Keep platform modules under `modules/*` isolated from host internals (`@/`, `@erp/`, `@job/`, `@linearbits/web`) and sibling modules.
- Do not commit built `.zip` archives, `.tgz` tarballs outside `dev-packs/`, `preview/`, or `dist/` artifacts.
- Keep cross-repo exports (`@linearbits/recording-tools`, `@linearbits/extension-creators`, `@linearbits/extension-job-companion`, `@linearbits/ext-*`) backwards-compatible or document breaking interface changes clearly.

## License of contributions

By submitting a contribution you agree that it is licensed under the [GNU Affero General Public License v3.0 or later](LICENSE), the license of this repository.

## Conduct and security

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md). Report security vulnerabilities privately as described in [SECURITY.md](SECURITY.md), not in a public issue.
