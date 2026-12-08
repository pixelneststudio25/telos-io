# Telos pack, 8 December 2026

Extract at the repo root. Nothing here overwrites an existing source file.

| File | Goes to | Use |
|------|---------|-----|
| docs/TELOS-PLAN-NEXT.md | docs/ | The plan (v0.3): locked decisions, pending decisions, passes and batches |
| docs/QUOTES-REVIEW.md | docs/ | Quote corrections and the 16 items to spot-check |
| content/quotes/telos-quotes-final.json | content/quotes/ | Approved quote bank (113). Wired in during Pass 12 |
| public/icons/badge-96.png | public/icons/ | Monochrome notification badge (white T on transparent) |
| supabase/diagnostics.sql | supabase/ | The push SQL checks and the GRANT fix |

One code change to make by hand (Pass 10a, batch A3), in `public/sw.js` line 66:

    badge: '/icons/icon-192.png'   becomes   badge: '/icons/badge-96.png'

Keep `icon: '/icons/icon-192.png'` as it is. Redeploy, close and reopen the app once so the new service worker takes over, then send a test notification.
