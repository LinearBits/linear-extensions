# @linearbits/ext-study-journal

Full-stack **Study Journal** platform module for LinearBits built on `@linearbits/sdk`, `react`, and `lucide-react`, paired with a Go backend module under [`backend/`](backend/handler.go).

## Surfaces contributed

- Studio drawer (`ext-study-journal-studio`)
- Canvas panel (`ext-study-journal-panel`)
- Workspace page (`/erp/study-journal`)
- Command palette & hotkey (`Alt+Shift+J`)
- Search provider, settings tab, admin ops panel, and learning lifecycle hooks

## Verification

```bash
npm run typecheck -w @linearbits/ext-study-journal
npm test -w @linearbits/ext-study-journal
npm run build -w @linearbits/ext-study-journal
```
