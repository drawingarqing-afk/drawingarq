// ===== Modelo 3D desde Cloudflare R2 =====
let listaCache = null;

// Compara nombres ignorando mayúsculas, tildes, espacios, guiones y paréntesis
const normalizarNombre = (s) => String(s)
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .normalize("NFKC")
  .toLowerCase()
  .replace(/[^a-z0-9]/g, "");

// Busca en el bucket un objeto cuyo nombre coincida de forma flexible
async function buscarEnBucket(bucket, nombre) {
  const ahora = Date.now();
  let claves = listaCache && listaCache.exp > ahora ? listaCache.claves : null;
  if (!claves) {
    claves = [];
    let cursor;
    do {
      const lista = await bucket.list({ cursor, limit: 1000 });
      for (const o of lista.objects || []) claves.push(o.key);
      cursor = lista.truncated ? lista.cursor : undefined;
    } while (cursor);
    listaCache = { claves, exp: ahora + 60000 };
  }
  const pedido = normalizarNombre(nombre);
  const coincidencias = claves.filter((k) => normalizarNombre(k.split("/").pop()) === pedido);
  return coincidencias.length === 1 ? coincidencias[0] : null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const corsHeaders = {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const supabaseUrl = (env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
    const supabaseKey = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

    if (!supabaseUrl || !supabaseKey) {
      return new Response(
        JSON.stringify({ error: "Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en Cloudflare" }),
        { status: 500, headers: corsHeaders }
      );
    }

    const buildSupabaseHeaders = (extra = {}) => {
      const headers = {
        "apikey": supabaseKey,
        ...extra
      };
      if (supabaseKey.startsWith("eyJ")) {
        headers["Authorization"] = `Bearer ${supabaseKey}`;
      }
      return headers;
    };

    const verificarToken = () => {
      const adminToken = (env.ADMIN_TOKEN || "").trim();
      if (!adminToken) return true;
      const auth = (request.headers.get("Authorization") || "").trim();
      return auth === `Bearer ${adminToken}`;
    };

    // 1. Listar proyectos via RPC SECURITY DEFINER (GET /api/list-projects)
    if (url.pathname === "/api/list-projects" && request.method === "GET") {
      if (!verificarToken()) {
        return new Response(JSON.stringify({ error: "Clave de acceso incorrecta o faltante (401)" }), {
          status: 401,
          headers: corsHeaders
        });
      }

      try {
        const res = await fetch(`${supabaseUrl}/rest/v1/rpc/get_admin_projects_list`, {
          method: "POST",
          headers: buildSupabaseHeaders({
            "Content-Type": "application/json"
          }),
          body: JSON.stringify({})
        });

        const text = await res.text();
        return new Response(text, { status: res.status, headers: corsHeaders });
      } catch (err) {
        return new Response(
          JSON.stringify({ error: "Error conectando con Supabase al listar: " + err.message }),
          { status: 500, headers: corsHeaders }
        );
      }
    }

    // 2. Guardar o actualizar proyecto (POST /api/save-project)
    if (url.pathname === "/api/save-project" && request.method === "POST") {
      if (!verificarToken()) {
        return new Response(JSON.stringify({ error: "Clave de acceso incorrecta o faltante (401)" }), {
        status: 401,
        headers: corsHeaders
       });
      }

      try {
        const body = await request.json();
        const res = await fetch(`${supabaseUrl}/rest/v1/rpc/upsert_project_v2`, {
          method: "POST",
          headers: buildSupabaseHeaders({
           "Content-Type": "application/json"
          }),
          body: JSON.stringify({
           p_id: body.id,
           p_client_code: body.client_code,
           p_encrypted_data: body.encrypted_data,
           p_project_name: body.project_name,
           p_service: body.service,
           p_stage: body.stage,
           p_progress: Number(body.progress) || 0, p_model_3d_url: typeof body.model_3d_url === "string" ? body.model_3d_url : null
        })
      });

      const text = await res.text();
      return new Response(text, { status: res.status, headers: corsHeaders });
     } catch (err) {
      return new Response(
        JSON.stringify({ error: "Error conectando con Supabase al guardar: " + err.message }),
        { status: 500, headers: corsHeaders }
      );
     }
    }

    // 3. Eliminar proyecto (DELETE /api/delete-project?id=...)
    if (url.pathname === "/api/delete-project" && request.method === "DELETE") {
      if (!verificarToken()) {
        return new Response(JSON.stringify({ error: "Clave de acceso incorrecta o faltante (401)" }), {
          status: 401,
          headers: corsHeaders
        });
      }

      const id = url.searchParams.get("id");
      if (!id) {
        return new Response(JSON.stringify({ error: "Falta el id del proyecto" }), {
          status: 400,
          headers: corsHeaders
        });
      }

      try {
        const res = await fetch(`${supabaseUrl}/rest/v1/projects?id=eq.${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: buildSupabaseHeaders()
        });

        const text = await res.text();
        return new Response(text || JSON.stringify({ ok: true }), { status: res.status, headers: corsHeaders });
      } catch (err) {
        return new Response(
          JSON.stringify({ error: "Error conectando con Supabase al eliminar: " + err.message }),
          { status: 500, headers: corsHeaders }
        );
      }
    }

    // 4. Modelo 3D del proyecto desde Cloudflare R2 (GET /api/modelo?id=...&nombre=archivo.glb)
    if (url.pathname === "/api/modelo" && request.method === "GET") {
      const id = (url.searchParams.get("id") || "").trim();
      const nombre = (url.searchParams.get("nombre") || "").trim();

      if (!/^[0-9a-f]{32}$/i.test(id)) {
        return new Response(JSON.stringify({ error: "Parametro id invalido" }), { status: 400, headers: corsHeaders });
      }
      if (!nombre || nombre.length > 200 || /[\/\\]/.test(nombre) || /[\u0000-\u001f]/.test(nombre) || !/\.glb$/i.test(nombre)) {
        return new Response(JSON.stringify({ error: "Nombre de archivo invalido" }), { status: 400, headers: corsHeaders });
      }
      if (!env.MODELOS) {
        return new Response(JSON.stringify({ error: "Falta la conexion al bucket MODELOS (R2) en Cloudflare" }), { status: 500, headers: corsHeaders });
      }

      try {
        // El proyecto debe tener asignado ese archivo en model_3d_url
        const chk = await fetch(`${supabaseUrl}/rest/v1/projects?id=eq.${id}&select=model_3d_url`, {
          headers: buildSupabaseHeaders()
        });
        const filas = await chk.json();
        const asignado = Array.isArray(filas) && filas.length ? String(filas[0].model_3d_url || "").trim() : "";
        if (asignado !== nombre) {
          return new Response(JSON.stringify({ error: "Ese modelo no esta asignado a este proyecto" }), { status: 403, headers: corsHeaders });
        }

        let obj = await env.MODELOS.get(nombre);
        if (!obj) {
          // El nombre puede diferir en espacios, guiones o paréntesis: se busca de forma flexible
          const clave = await buscarEnBucket(env.MODELOS, nombre);
          if (clave) obj = await env.MODELOS.get(clave);
        }
        if (!obj) {
          return new Response(JSON.stringify({ error: "No encontramos el archivo en el bucket de modelos" }), { status: 404, headers: corsHeaders });
        }

        const etag = obj.httpEtag || null;
        if (etag && request.headers.get("If-None-Match") === etag) {
          return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": "private, max-age=3600" } });
        }

        const headers = new Headers({
          "Content-Type": "model/gltf-binary",
          "Cache-Control": "private, max-age=3600",
          "X-Content-Type-Options": "nosniff"
        });
        if (etag) headers.set("ETag", etag);
        return new Response(obj.body, { status: 200, headers });
      } catch (err) {
        return new Response(JSON.stringify({ error: "Error obteniendo el modelo: " + err.message }), { status: 500, headers: corsHeaders });
      }
    }

    return env.ASSETS.fetch(request);
  }
};