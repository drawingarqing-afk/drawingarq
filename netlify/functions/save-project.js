import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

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

export default async (req, context) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  try {
    const { id, client_code, encrypted_data, project_name, service, stage, progress } = await req.json();

    if (!id || !client_code || !encrypted_data) {
      return new Response(JSON.stringify({ error: 'Faltan campos requeridos' }), { status: 400 });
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

    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), { status: 500 });
  }
};

export const config = { path: '/api/save-project' };