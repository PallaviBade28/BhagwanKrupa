# भगवानकृपा डेअरी व्यवस्थापन ॲप

## Development

```bash
npm install
npm run dev
```

## Windows Installer

```bash
npm run build
```

Installer output: `dist/*.exe`

## Web / Vercel (full save)

```bash
npm run dev:web
```

Open http://localhost:3000 — entries save to `data/dairy.db`.

**Vercel deploy (persistent data):**

1. In Vercel project → **Storage** → create **Blob** store (adds `BLOB_READ_WRITE_TOKEN` automatically).
2. Redeploy the app.
3. Database file syncs to Blob as `bhagwankrupa-dairy.db` after each write.

Desktop Electron app is unchanged; use the `.exe` for shop PC with local backup folder.

## Notes

- SQLite database file is created at Electron `userData` path as `dairy.db`.
- Daily auto backup runs at 11:00 PM.
- Keyboard shortcuts: `Ctrl+M`, `Ctrl+K`, `Ctrl+H`.
