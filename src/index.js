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
      // Los tokens JWT clásicos (eyJ...) van en Authorization: Bearer;
      // las claves sb_secret_... se autentican mediante apikey.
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

    // 1. Listar proyectos (GET /api/list-projects)
    if (url.pathname === "/api/list-projects" && request.method === "GET") {
      if (!verificarToken()) {
        return new Response(JSON.stringify({ error: "Clave de acceso incorrecta o faltante (401)" }), {
          status: 401,
          headers: corsHeaders
        });
      }

      try {
        const endpoint = `${supabaseUrl}/rest/v1/projects?select=id,client_code,project_name,service,stage,progress,updated_at&order=updated_at.desc`;
        const res = await fetch(endpoint, {
          method: "GET",
          headers: buildSupabaseHeaders()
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
        const res = await fetch(`${supabaseUrl}/rest/v1/projects`, {
          method: "POST",
          headers: buildSupabaseHeaders({
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=representation"
          }),
          body: JSON.stringify(body)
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

    return env.ASSETS.fetch(request);
  }
};