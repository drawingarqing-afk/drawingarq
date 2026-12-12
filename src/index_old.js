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

    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return new Response(
        JSON.stringify({ error: "Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en Cloudflare" }),
        { status: 500, headers: corsHeaders }
      );
    }

    const verificarToken = () => {
      if (!env.ADMIN_TOKEN) return true;
      const auth = request.headers.get("Authorization") || "";
      return auth === `Bearer ${env.ADMIN_TOKEN}`;
    };

    // 1. Listar proyectos (GET /api/list-projects)
    if (url.pathname === "/api/list-projects" && request.method === "GET") {
      if (!verificarToken()) {
        return new Response(JSON.stringify({ error: "Clave de acceso incorrecta o faltante (401)" }), {
          status: 401,
          headers: corsHeaders
        });
      }

      const res = await fetch(
        `${env.SUPABASE_URL}/rest/v1/projects?select=id,client_code,project_name,service,stage,progress,updated_at&order=updated_at.desc`,
        {
          headers: {
            "apikey": env.SUPABASE_SERVICE_ROLE_KEY,
            "Authorization": `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`
          }
        }
      );

      const text = await res.text();
      return new Response(text, { status: res.status, headers: corsHeaders });
    }

    // 2. Guardar o actualizar proyecto (POST /api/save-project)
    if (url.pathname === "/api/save-project" && request.method === "POST") {
      if (!verificarToken()) {
        return new Response(JSON.stringify({ error: "Clave de acceso incorrecta o faltante (401)" }), {
          status: 401,
          headers: corsHeaders
        });
      }

      const body = await request.json();
      const res = await fetch(`${env.SUPABASE_URL}/rest/v1/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": env.SUPABASE_SERVICE_ROLE_KEY,
          "Authorization": `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
          "Prefer": "resolution=merge-duplicates,return=representation"
        },
        body: JSON.stringify(body)
      });

      const text = await res.text();
      return new Response(text, { status: res.status, headers: corsHeaders });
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

      const res = await fetch(`${env.SUPABASE_URL}/rest/v1/projects?id=eq.${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: {
          "apikey": env.SUPABASE_SERVICE_ROLE_KEY,
          "Authorization": `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`
        }
      });

      const text = await res.text();
      return new Response(text || JSON.stringify({ ok: true }), { status: res.status, headers: corsHeaders });
    }

    return env.ASSETS.fetch(request);
  }
};