import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://dmbadrapbfbemksmybcu.supabase.co';

const cleanCode = c => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');

async function deriveId(code) {
  const clean = cleanCode(code);
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(clean), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({
    name: 'PBKDF2', salt: enc.encode('drawing-seguimiento-v1'), iterations: 200000, hash: 'SHA-256'
  }, baseKey, 384));
  return hex(bits.slice(0, 16));
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json'
  };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (req.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders() });
    }

    const supabase = createClient(SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

    // GET /api/list-projects - Listar proyectos para el panel
    if (req.method === 'GET' && path === '/api/list-projects') {
      try {
        const { data, error } = await supabase
          .from('projects')
          .select('id, client_code, project_name, service, stage, progress, updated_at')
          .order('updated_at', { ascending: false });

        if (error) throw error;

        return new Response(JSON.stringify(data || []), { 
          status: 200,
          headers: corsHeaders()
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), { 
          status: 500,
          headers: corsHeaders()
        });
      }
    }

    // POST /api/save-project - Guardar/actualizar proyecto
    if (req.method === 'POST' && path === '/api/save-project') {
      try {
        const { id, client_code, encrypted_data, project_name, service, stage, progress } = await req.json();

        if (!id || !client_code || !encrypted_data) {
          return new Response(JSON.stringify({ error: 'Faltan campos requeridos' }), { 
            status: 400,
            headers: corsHeaders()
          });
        }

        const { error } = await supabase.from('projects').upsert({
          id,
          client_code: cleanCode(client_code),
          encrypted_data,
          project_name,
          service,
          stage,
          progress,
          updated_at: new Date().toISOString()
        }, { onConflict: 'id' });

        if (error) throw error;

        return new Response(JSON.stringify({ ok: true }), { 
          status: 200,
          headers: corsHeaders()
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), { 
          status: 500,
          headers: corsHeaders()
        });
      }
    }

    return new Response(JSON.stringify({ error: 'Not found' }), { 
      status: 404,
      headers: corsHeaders()
    });
  }
};