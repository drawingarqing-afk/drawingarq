# AGENTS.md — Drawing Web

## Project Overview
Static site + admin panel for "Drawing" (architecture/engineering studio) with client-side encrypted project tracking backed by Supabase.

**Architecture**: Vanilla HTML/CSS/JS (no build step) → Netlify (public) + Supabase (DB + Edge Functions)
- `index.html` — Public site (deployed to Netlify)
- `panel-seguimiento.html` — Admin panel (local only, **gitignored**)
- `supabase/functions/get-project/` — Edge Function (Deno) for secure project lookup
- `supabase/migrations/001_initial.sql` — DB schema + RLS + RPCs

## Key Commands

### Development
```bash
# Preview public site locally
npx serve .

# Admin panel: open panel-seguimiento.html directly in browser
# Requires service_role key in localStorage (Settings → API in Supabase)
```

### Supabase Setup (one-time)
```bash
# 1. Run migration in Supabase SQL Editor
#    supabase/migrations/001_initial.sql

# 2. Deploy Edge Function
supabase functions deploy get-project --project-ref YOUR_REF
# Set secrets in Dashboard: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
```

### Data Migration (legacy datos.js → Supabase)
```bash
export SUPABASE_URL="https://YOUR_REF.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="eyJ..."
npx tsx scripts/migrate-datos-js.ts
```

### Deploy
- **Netlify**: Auto-deploy on push to `main`
  - Build command: *(empty)*
  - Publish directory: `.` (root)
  - Env var: `EDGE_FUNCTION_URL` = `https://YOUR_REF.supabase.co/functions/v1/get-project`
- **Edge Function**: `supabase functions deploy get-project`

## Critical Conventions

| File | Purpose | Notes |
|------|---------|-------|
| `panel-seguimiento.html` | Admin panel | **In `.gitignore`** — never committed/deployed |
| `datos.js` | Legacy data | **Delete after migration confirmed** |
| `index.html` | Public site | Contains all client-side crypto + Edge Function call |
| `supabase/migrations/001_initial.sql` | DB schema | Source of truth for schema |

## Security Model (Zero-Knowledge)
1. Admin enters client code (`DW-XXXXX-XXXXX`)
2. PBKDF2 (200k iterations, SHA-256) → AES-GCM key
3. Full payload (data + base64 images) encrypted → Base64
4. Supabase stores only: `id` (derived), `client_code`, `encrypted_data`, visible metadata
5. Public site: user enters code → Edge Function derives ID → returns `encrypted_data` → client decrypts
6. **Drawing never sees plaintext client data**

## Crypto Constants (must match in both HTML files)
```js
// Salt for PBKDF2
'drawing-seguimiento-v1'
// Iterations
200000
// Key derivation: 384 bits → first 16 bytes = ID, next 32 bytes = AES key
```

## Environment Variables
| Variable | Where | Purpose |
|----------|-------|---------|
| `SUPABASE_URL` | Netlify, Edge Function, migration script | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Function, migration script, admin panel (localStorage) | Service role for admin access |
| `EDGE_FUNCTION_URL` | `index.html` (hardcoded or env) | Public endpoint for project lookup |

## File Structure
```
.
├── index.html                    # Public site (Netlify)
├── panel-seguimiento.html        # Admin panel (local only, gitignored)
├── datos.js                      # LEGACY — delete after migration
├── img/                          # Static assets
├── supabase/
│   ├── migrations/001_initial.sql
│   └── functions/get-project/index.ts
├── scripts/migrate-datos-js.ts   # One-time migration
├── netlify.toml                  # Netlify config (headers, no build)
├── wrangler.toml                 # Cloudflare Workers (unused/legacy)
├── package.json                  # Only @supabase/supabase-js dep
└── .gitignore
```

## Gotchas
- **No test/lint/typecheck commands** — `package.json` only has a placeholder test script
- **Admin panel uses `/api/save-project`** — expects Netlify Function or Cloudflare Worker at that path (currently in `netlify/functions/save-project.js` and `functions/api/save-project.js`)
- **Images stored as Base64 in encrypted payload** — max 6 × ~150KB = ~1MB/project
- **Client codes format**: `DW-XXXXX-XXXXX` (alphanumeric, generated via crypto)
- **Stages**: `Recibido` → `En desarrollo` → `En revisión` → `Entregado`
