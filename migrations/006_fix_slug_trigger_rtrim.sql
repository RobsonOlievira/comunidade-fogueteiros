-- =====================================================
-- 006 — Corrige o trigger de slug para não deixar hífen final
-- quando o título tem mais de 120 caracteres e o corte cai em '-'.
-- Idempotente: CREATE OR REPLACE FUNCTION.
-- =====================================================

CREATE OR REPLACE FUNCTION fogueteiros.downloads_fill_slug()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = fogueteiros, pg_catalog
AS $$
DECLARE
  base_slug text;
  candidate text;
  suffix text;
  n integer := 1;
BEGIN
  IF NEW.slug IS NULL OR btrim(NEW.slug) = '' THEN
    base_slug := rtrim(
      left(
        coalesce(
          nullif(fogueteiros.slugify(NEW.titulo), ''),
          'material-' || left(replace(NEW.id::text, '-', ''), 8)
        ),
        120
      ),
      '-'
    );
    IF base_slug IS NULL OR base_slug = '' THEN
      base_slug := 'material-' || left(replace(NEW.id::text, '-', ''), 8);
    END IF;

    candidate := base_slug;
    WHILE EXISTS (
      SELECT 1 FROM fogueteiros.downloads d
      WHERE d.slug = candidate AND d.id IS DISTINCT FROM NEW.id
    ) LOOP
      n := n + 1;
      suffix := '-' || n::text;
      candidate := rtrim(left(base_slug, 120 - char_length(suffix)), '-') || suffix;
    END LOOP;
    NEW.slug := candidate;
  ELSE
    NEW.slug := lower(btrim(NEW.slug));
  END IF;
  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
