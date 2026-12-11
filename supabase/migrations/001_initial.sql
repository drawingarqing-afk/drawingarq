-- ============================================
-- MIGRACIÓN SUPABASE: drawingarq
-- Esquema para almacenamiento de proyectos cifrados (zero-knowledge)
-- ============================================

-- Extensiones necesarias
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================
-- TABLA PRINCIPAL: projects
-- ============================================
CREATE TABLE projects (
  -- Identificador único derivado determinísticamente del código del cliente (PBKDF2)
  id TEXT PRIMARY KEY,
  
  -- Código visible legible: "DW-XXXXX-XXXXX"
  client_code TEXT NOT NULL,
  
  -- Payload cifrado con AES-GCM (Base64), contiene todos los datos sensibles
  encrypted_data TEXT NOT NULL,
  
  -- Metadatos NO cifrados para consultas admin/listado
  project_name TEXT,
  service TEXT,
  stage TEXT,
  progress INTEGER DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  
  -- Timestamps
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices para consultas frecuentes
CREATE INDEX idx_projects_client_code ON projects(client_code);
CREATE INDEX idx_projects_updated ON projects(updated_at DESC);
CREATE INDEX idx_projects_stage ON projects(stage);

-- ============================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

-- Política para service_role (admin): acceso total
CREATE POLICY "admin_all" ON projects
  FOR ALL USING (auth.role() = 'service_role');

-- Política pública: NO hay SELECT directo anónimo
-- El acceso público se hace vía Edge Function (get-project)
-- que valida el código y devuelve solo el proyecto correspondiente

-- ============================================
-- FUNCIÓN RPC PARA BÚSQUEDA SEGURA (opcional, alternativa a Edge Function)
-- ============================================
-- Esta función permite buscar por ID derivado sin exponer lógica en cliente
-- Requiere que el cliente ya haya derivado el ID (PBKDF2 en navegador)
CREATE OR REPLACE FUNCTION get_project_by_id(p_id TEXT)
RETURNS projects
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM projects WHERE id = p_id;
$$;

GRANT EXECUTE ON FUNCTION get_project_by_id(TEXT) TO anon, authenticated;

-- ============================================
-- FUNCIÓN RPC PARA CREAR/ACTUALIZAR (usada por panel admin con service_role)
-- ============================================
CREATE OR REPLACE FUNCTION upsert_project(
  p_id TEXT,
  p_client_code TEXT,
  p_encrypted_data TEXT,
  p_project_name TEXT,
  p_service TEXT,
  p_stage TEXT,
  p_progress INTEGER
)
RETURNS projects
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO projects (id, client_code, encrypted_data, project_name, service, stage, progress, updated_at)
  VALUES (p_id, p_client_code, p_encrypted_data, p_project_name, p_service, p_stage, p_progress, NOW())
  ON CONFLICT (id) DO UPDATE SET
    client_code = EXCLUDED.client_code,
    encrypted_data = EXCLUDED.encrypted_data,
    project_name = EXCLUDED.project_name,
    service = EXCLUDED.service,
    stage = EXCLUDED.stage,
    progress = EXCLUDED.progress,
    updated_at = NOW()
  RETURNING *;
$$;

GRANT EXECUTE ON FUNCTION upsert_project(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER) TO service_role;

-- ============================================
-- FUNCIÓN RPC PARA ELIMINAR (admin)
-- ============================================
CREATE OR REPLACE FUNCTION delete_project(p_id TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM projects WHERE id = p_id;
$$;

GRANT EXECUTE ON FUNCTION delete_project(TEXT) TO service_role;

-- ============================================
-- VISTA PARA ADMIN: listado con metadatos visibles
-- ============================================
CREATE OR REPLACE VIEW admin_projects_list AS
SELECT
  id,
  client_code,
  project_name,
  service,
  stage,
  progress,
  updated_at,
  created_at
FROM projects
ORDER BY updated_at DESC;

GRANT SELECT ON admin_projects_list TO service_role;