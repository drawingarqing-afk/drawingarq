# Drawing Web — Sitio público + Panel de seguimiento

Sitio estático para **Drawing** (estudio de desarrollo gráfico de arquitectura e ingeniería) con panel de seguimiento de proyectos cifrado client-side y backend en **Supabase**.

---

## 🏗️ Arquitectura

| Componente | Tech | Descripción |
|------------|------|-------------|
| **Sitio público** | HTML/CSS/JS vanilla | `index.html` — 100% estático, sin build step |
| **Panel admin** | HTML/CSS/JS vanilla | `panel-seguimiento.html` — Crea/edita proyectos, cifra datos, guarda en Supabase |
| **Base de datos** | Supabase (PostgreSQL) | Tabla `projects` con payloads cifrados (zero-knowledge) |
| **API** | Supabase Edge Functions | `get-project` — Lookup seguro por código de cliente |
| **Deploy** | Netlify | Auto-deploy en push a `main` |

---

## 🔐 Modelo de seguridad (Zero-Knowledge)

1. **Panel admin**: Usuario ingresa código cliente (`DW-XXXXX-XXXXX`)
2. **Derivación de clave**: PBKDF2 (200k iteraciones, SHA-256) → clave AES-GCM
3. **Cifrado**: Payload completo (datos + imágenes base64) → Base64
4. **Supabase**: Solo almacena `id` (derivado), `client_code`, `encrypted_data` + metadatos visibles
5. **Sitio público**: Usuario ingresa código → Edge Function busca por `id` → Devuelve `encrypted_data` → Cliente descifra

**Drawing nunca ve datos en claro del cliente.**

---

## 📁 Estructura

```
.
├── index.html                    # Sitio público
├── panel-seguimiento.html        # Panel admin (NO se deploya a Netlify)
├── datos.js                      # LEGACY — ya no se usa (migración completa)
├── img/                          # Assets estáticos
├── supabase/
│   ├── migrations/
│   │   └── 001_initial.sql       # Esquema BD + RLS + RPCs
│   └── functions/
│       └── get-project/          # Edge Function (Deno)
│           └── index.ts
├── scripts/
│   └── migrate-datos-js.ts       # Migración única datos.js → Supabase
├── netlify.toml                  # Config Netlify
└── .gitignore
```

---

## 🚀 Setup Inicial

### 1. Supabase
```bash
# Crear proyecto en https://supabase.com → "drawingarq"
# Ejecutar SQL en SQL Editor:
#   supabase/migrations/001_initial.sql

# Crear Edge Function:
#   supabase functions deploy get-project --project-ref YOUR_REF
#   # Configurar secrets en Dashboard: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
```

### 2. Panel Admin (local)
1. Abrir `panel-seguimiento.html` en navegador
2. Click "Configurar" → Pegar **service_role key** (Settings → API)
3. La key se guarda en `localStorage` (solo este navegador)

### 3. Sitio Público (Netlify)
1. Conectar repo `sebasossa223/drawing-web` en Netlify
2. Build command: *(vacío)*
3. Publish directory: `.` (raíz)
4. Variables de entorno en Netlify (opcional):
   - `EDGE_FUNCTION_URL` = `https://YOUR_REF.supabase.co/functions/v1/get-project`

### 4. Actualizar URLs en código
Editar en ambos archivos:
- `panel-seguimiento.html`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`
- `index.html`: `EDGE_FUNCTION_URL`

---

## 🔄 Flujo de trabajo diario

### Agregar/actualizar proyecto
1. Abrir `panel-seguimiento.html`
2. Ingresar código cliente (o "Proyecto nuevo")
3. Completar formulario + imágenes (máx 6)
4. **"Guardar proyecto en Supabase"** → Listo
5. La web pública se actualiza al instante

### Ver proyecto (cliente)
1. Cliente entra a `https://xxx.netlify.app`
2. Sección "Mi proyecto" → Ingresa su código `DW-XXXXX-XXXXX`
3. Ve avance, imágenes, nota, link Drive, link Drawing Immersive

---

## 🗄️ Esquema BD (Supabase)

```sql
projects (
  id TEXT PRIMARY KEY,           -- derivado PBKDF2 del código
  client_code TEXT NOT NULL,     -- "DW-XXXXX-XXXXX"
  encrypted_data TEXT NOT NULL,  -- Base64 AES-GCM
  project_name TEXT,             -- metadatos visibles
  service TEXT,
  stage TEXT,
  progress INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
)
```

**RLS**: Solo `service_role` puede leer/escribir. Público accede vía Edge Function.

---

## 📦 Migración datos.js → Supabase (una vez)

```bash
# Configurar variables de entorno
export SUPABASE_URL="https://YOUR_REF.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="eyJ..."

# Ejecutar
npx tsx scripts/migrate-datos-js.ts
```

---

## 🛠️ Desarrollo local

```bash
# Preview sitio público
npx serve .

# Panel admin: abrir panel-seguimiento.html directo en navegador
# (requiere service_role key en localStorage)
```

---

## 📝 Notas importantes

- **`panel-seguimiento.html`** está en `.gitignore` → NO se sube a GitHub/Netlify
- **`datos.js`** es legacy → se eliminará tras confirmar migración
- **Imágenes**: Se almacenan como Base64 dentro del payload cifrado (máx 6 × ~150KB = ~1MB/proyecto)
- **WhatsApp**: Panel genera links `wa.me` con código y URL de la web
- **Drawing Immersive**: Iframe embebido para modelos 3D (URL HTTPS)

---

## 🔗 Enlaces útiles

- **Supabase Dashboard**: https://supabase.com/dashboard/project/drawingarq
- **Netlify Site**: https://app.netlify.com/sites/drawing-arquitectura
- **Repo GitHub**: https://github.com/sebasossa223/drawing-web