export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/save-project" && request.method === "POST") {
      const auth = request.headers.get("Authorization") || "";
      if (env.ADMIN_TOKEN && auth !== `Bearer ${env.ADMIN_TOKEN}`) {
        return new Response(JSON.stringify({ error: "No autorizado" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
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

      const data = await res.text();
      return new Response(data, {
        status: res.status,
        headers: { "Content-Type": "application/json" }
      });
    }

    return env.ASSETS.fetch(request);
  }
};