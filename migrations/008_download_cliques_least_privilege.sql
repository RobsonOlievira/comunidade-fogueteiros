-- =====================================================
-- 008 — Privilégio mínimo em download_cliques / view de totais
-- Corrige o grant default do schema (ALL a anon) e a view security definer:
--   - anon: apenas INSERT na tabela + USAGE/SELECT na sequence (para POST).
--   - authenticated: SELECT/INSERT na tabela e SELECT na view (RLS aplica).
--   - view roda com security_invoker = true (respeita RLS/grants do invocador).
-- Idempotente.
-- =====================================================

REVOKE ALL ON TABLE fogueteiros.download_cliques FROM anon;
GRANT INSERT ON TABLE fogueteiros.download_cliques TO anon;
GRANT USAGE, SELECT ON SEQUENCE fogueteiros.download_cliques_id_seq TO anon;

GRANT SELECT, INSERT ON TABLE fogueteiros.download_cliques TO authenticated;
GRANT SELECT ON TABLE fogueteiros.download_cliques TO service_role;
GRANT USAGE, SELECT ON SEQUENCE fogueteiros.download_cliques_id_seq TO authenticated, service_role;

REVOKE ALL ON TABLE fogueteiros.download_cliques_totais FROM anon;
GRANT SELECT ON TABLE fogueteiros.download_cliques_totais TO authenticated, service_role;
ALTER VIEW fogueteiros.download_cliques_totais SET (security_invoker = true);

NOTIFY pgrst, 'reload schema';
