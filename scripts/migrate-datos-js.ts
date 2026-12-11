#!/usr/bin/env npx tsx
/**
 * Script de migración: datos.js → Supabase
 * 
 * Uso:
 * 1. Configura variables de entorno: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * 2. Ejecuta: npx tsx scripts/migrate-datos-js.ts
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Cargar variables de entorno
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("❌ Faltan variables de entorno: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

async function main() {
  console.log("📦 Leyendo datos.js actual...");
  
  const datosPath = join(__dirname, "..", "datos.js");
  const contenido = readFileSync(datosPath, "utf-8");
  
  // Extraer array DATOS_SEGUIMIENTO
  const match = contenido.match(/window\.DATOS_SEGUIMIENTO\s*=\s*(\[[\s\S]*\]);/);
  if (!match) {
    console.error("❌ No se encontró window.DATOS_SEGUIMIENTO en datos.js");
    process.exit(1);
  }

  const proyectos = JSON.parse(match[1]);
  console.log(`📊 Encontrados ${proyectos.length} proyectos para migrar`);

  let exitosos = 0;
  let fallidos = 0;

  for (const [i, item] of proyectos.entries()) {
    try {
      const { id, datos } = item;
      
      // El payload cifrado 'datos' ya contiene todo (project_name, service, etc.)
      // Para metadatos visibles en admin, necesitamos descifrar... pero no tenemos el código cliente aquí
      // Solución: guardamos solo lo que tenemos, metadatos null por ahora
      // El panel admin actualizará metadatos en próximos guardados
      
      const { error } = await supabase
        .from("projects")
        .upsert({
          id,
          client_code: `MIGRADO-${id.slice(0, 8)}`, // placeholder, se actualizará
          encrypted_data: datos,
          project_name: null,
          service: null,
          stage: null,
          progress: 0,
        }, { onConflict: "id" });

      if (error) throw error;
      
      console.log(`  ✅ [${i + 1}/${proyectos.length}] ${id}`);
      exitosos++;
    } catch (err) {
      console.error(`  ❌ [${i + 1}/${proyectos.length}] Error:`, err);
      fallidos++;
    }
  }

  console.log(`\n📈 Migración completa: ${exitosos} exitosos, ${fallidos} fallidos`);
  
  if (fallidos > 0) process.exit(1);
}

main().catch(console.error);