-- =====================================================
-- 007 — Grants para download_cliques (complementa a 004)
-- A 004 cria policies de INSERT anon/authenticated e SELECT authenticated,
-- mas sem GRANT de tabela/sequence o PostgREST retorna 42501.
-- Idempotente.
-- =====================================================

GRANT USAGE ON SCHEMA fogueteiros TO anon, authenticated, service_role;

GRANT INSERT ON TABLE fogueteiros.download_cliques TO anon, authenticated;
GRANT SELECT ON TABLE fogueteiros.download_cliques TO authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE fogueteiros.download_cliques_id_seq TO anon, authenticated, service_role;
GRANT SELECT ON TABLE fogueteiros.download_cliques_totais TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
