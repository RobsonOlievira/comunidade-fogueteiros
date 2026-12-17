-- =====================================================
-- CONTADOR DE CLIQUES NOS BOTÕES DE DOWNLOAD
-- Rode este SQL no SQL Editor do Supabase (projeto ghdpmlmescgdhvrdqfiz)
-- =====================================================

CREATE TABLE IF NOT EXISTS fogueteiros.download_cliques (
  id BIGSERIAL PRIMARY KEY,
  download_id UUID NOT NULL,
  titulo TEXT NOT NULL DEFAULT '',
  origem TEXT NOT NULL DEFAULT 'publico',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_download_cliques_download_id
  ON fogueteiros.download_cliques(download_id);

CREATE INDEX IF NOT EXISTS idx_download_cliques_criado_em
  ON fogueteiros.download_cliques(criado_em DESC);

ALTER TABLE fogueteiros.download_cliques ENABLE ROW LEVEL SECURITY;

-- Visitantes (sem login) podem registrar clique
DROP POLICY IF EXISTS download_cliques_insert_public ON fogueteiros.download_cliques;
CREATE POLICY download_cliques_insert_public ON fogueteiros.download_cliques
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

-- Somente usuários logados leem os totais (painel admin)
DROP POLICY IF EXISTS download_cliques_select_auth ON fogueteiros.download_cliques;
CREATE POLICY download_cliques_select_auth ON fogueteiros.download_cliques
  FOR SELECT TO authenticated
  USING (true);

-- Contagem agregada por material (opcional, consulta rápida no SQL Editor)
CREATE OR REPLACE VIEW fogueteiros.download_cliques_totais AS
SELECT download_id, titulo, COUNT(*)::bigint AS cliques
FROM fogueteiros.download_cliques
GROUP BY download_id, titulo
ORDER BY cliques DESC;
