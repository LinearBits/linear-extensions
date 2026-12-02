# LinearBits Creators (`@linearbits/extension-creators`)

Chrome MV3 extension providing an off-page annotation dock, screen-drawing overlay (`@linearbits/recording-tools`), and floating Picture-in-Picture teleprompter for screen recordings.

## Development

```bash
npm run build
npm test
npm run typecheck
```

- Unpacked extension output: `dist/` (load via `chrome://extensions` with Developer mode enabled)
- Versioned Chrome Web Store archive: `release/linearbits-capture-tools-<version>.zip`
- Headless Chrome CDP smoke suite (requires local Google Chrome): `npm run test:browser`

To customize trusted script-exchange origins or homepage URL when packaging:

```bash
CAPTURE_TRUSTED_ORIGINS=https://studio.example.com VITE_PUBLIC_APP_URL=https://learn.example.com npm run package
```

See [listing/store-listing.md](listing/store-listing.md) for store metadata, permission justifications, and privacy disclosures.

## UI boundaries

- `src/dock/Dock.tsx` owns the dock session and capture connection; `DockTrays.tsx` renders tool menus using controls and saved preferences from `dockPrimitives.tsx`.
- `src/teleprompter/TeleprompterModal.tsx` coordinates playback, script edits, and window lifecycle. `TeleprompterHeaderBar.tsx` renders transport controls; `TeleprompterViewport.tsx` renders the script and editing surface.
- `useTeleprompterVoiceFollow.ts` owns speech-recognition startup, result matching, restart limits, and cleanup.

Set `CREATORS_EXTENSION_DIR` when running `npm run test:browser` against an isolated build directory instead of `dist/`.
