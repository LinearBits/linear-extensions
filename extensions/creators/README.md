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
