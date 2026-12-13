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

    return env.ASSETS.fetch(request);
  }
};