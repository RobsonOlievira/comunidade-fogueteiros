-- =====================================================
-- 005 — Página própria por material (slug) + prompts e links extras
-- Aditiva e idempotente: preserva dados, RLS e o acesso público existente.
-- Aplicar em transação (ex.: psql -1 -f ... ou MCP apply_migration).
-- Projeto Supabase: ghdpmlmescgdhvrdqfiz (schema fogueteiros)
-- =====================================================

SET LOCAL lock_timeout = '5s';

-- -----------------------------------------------------
-- 1. Funções auxiliares (puras, schema fogueteiros)
-- -----------------------------------------------------

-- Slug ASCII determinístico, sem depender da extensão unaccent.
CREATE OR REPLACE FUNCTION fogueteiros.slugify(p_texto text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT btrim(
    regexp_replace(
      lower(
        regexp_replace(
          normalize(coalesce(p_texto, ''), NFD),
          U&'[\0300-\036F]',
          '',
          'g'
        )
      ),
      '[^a-z0-9]+',
      '-',
      'g'
    ),
    '-'
  );
$$;

-- Valida prompts: array JSON (máx. 50) de objetos { id?, titulo, conteudo }.
CREATE OR REPLACE FUNCTION fogueteiros.prompts_validos(p_prompts jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
DECLARE
  item jsonb;
  v_chaves text[];
BEGIN
  IF p_prompts IS NULL OR jsonb_typeof(p_prompts) <> 'array' THEN
    RETURN false;
  END IF;

  IF jsonb_array_length(p_prompts) > 50 THEN
    RETURN false;
  END IF;

  FOR item IN
    SELECT elem.value FROM jsonb_array_elements(p_prompts) AS elem(value)
  LOOP
    IF jsonb_typeof(item) <> 'object' THEN
      RETURN false;
    END IF;

    SELECT array_agg(keys.k ORDER BY keys.k)
      INTO v_chaves
      FROM jsonb_object_keys(item) AS keys(k);

    IF v_chaves IS NULL OR EXISTS (
      SELECT 1
      FROM unnest(v_chaves) AS chave(nome)
      WHERE chave.nome NOT IN ('id', 'titulo', 'conteudo')
    ) THEN
      RETURN false;
    END IF;

    IF item ? 'id' AND (
      jsonb_typeof(item->'id') IS DISTINCT FROM 'string'
      OR char_length(item->>'id') NOT BETWEEN 1 AND 64
      OR item->>'id' <> btrim(item->>'id')
    ) THEN
      RETURN false;
    END IF;

    IF jsonb_typeof(item->'titulo') IS DISTINCT FROM 'string'
       OR jsonb_typeof(item->'conteudo') IS DISTINCT FROM 'string' THEN
      RETURN false;
    END IF;

    IF char_length(item->>'titulo') NOT BETWEEN 1 AND 160
       OR item->>'titulo' <> btrim(item->>'titulo')
       OR item->>'titulo' !~ '[^[:space:]]' THEN
      RETURN false;
    END IF;

    IF char_length(item->>'conteudo') NOT BETWEEN 1 AND 50000
       OR item->>'conteudo' !~ '[^[:space:]]' THEN
      RETURN false;
    END IF;
  END LOOP;

  RETURN true;
END;
$$;

-- Valida links extras: array JSON (máx. 30) de objetos { id?, titulo, url }.
-- Aceita apenas URLs http:// ou https://, sem espaços nem caracteres de tag.
CREATE OR REPLACE FUNCTION fogueteiros.links_validos(p_links jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
DECLARE
  item jsonb;
  v_chaves text[];
  v_url text;
BEGIN
  IF p_links IS NULL OR jsonb_typeof(p_links) <> 'array' THEN
    RETURN false;
  END IF;

  IF jsonb_array_length(p_links) > 30 THEN
    RETURN false;
  END IF;

  FOR item IN
    SELECT elem.value FROM jsonb_array_elements(p_links) AS elem(value)
  LOOP
    IF jsonb_typeof(item) <> 'object' THEN
      RETURN false;
    END IF;

    SELECT array_agg(keys.k ORDER BY keys.k)
      INTO v_chaves
      FROM jsonb_object_keys(item) AS keys(k);

    IF v_chaves IS NULL OR EXISTS (
      SELECT 1
      FROM unnest(v_chaves) AS chave(nome)
      WHERE chave.nome NOT IN ('id', 'titulo', 'url')
    ) THEN
      RETURN false;
    END IF;

    IF item ? 'id' AND (
      jsonb_typeof(item->'id') IS DISTINCT FROM 'string'
      OR char_length(item->>'id') NOT BETWEEN 1 AND 64
      OR item->>'id' <> btrim(item->>'id')
    ) THEN
      RETURN false;
    END IF;

    IF jsonb_typeof(item->'titulo') IS DISTINCT FROM 'string'
       OR jsonb_typeof(item->'url') IS DISTINCT FROM 'string' THEN
      RETURN false;
    END IF;

    IF char_length(item->>'titulo') NOT BETWEEN 1 AND 160
       OR item->>'titulo' <> btrim(item->>'titulo')
       OR item->>'titulo' !~ '[^[:space:]]' THEN
      RETURN false;
    END IF;

    v_url := item->>'url';
    IF v_url <> btrim(v_url)
       OR char_length(v_url) NOT BETWEEN 8 AND 2048
       OR v_url !~* '^https?://[^[:space:]"<>]+$' THEN
      RETURN false;
    END IF;
  END LOOP;

  RETURN true;
END;
$$;

-- -----------------------------------------------------
-- 2. Colunas aditivas
-- -----------------------------------------------------
ALTER TABLE fogueteiros.downloads
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS prompts jsonb,
  ADD COLUMN IF NOT EXISTS links jsonb;

UPDATE fogueteiros.downloads SET prompts = '[]'::jsonb WHERE prompts IS NULL;
UPDATE fogueteiros.downloads SET links = '[]'::jsonb WHERE links IS NULL;

ALTER TABLE fogueteiros.downloads
  ALTER COLUMN prompts SET DEFAULT '[]'::jsonb,
  ALTER COLUMN prompts SET NOT NULL,
  ALTER COLUMN links SET DEFAULT '[]'::jsonb,
  ALTER COLUMN links SET NOT NULL;

-- -----------------------------------------------------
-- 3. Backfill dos slugs existentes
-- -----------------------------------------------------
DO $$
DECLARE
  r record;
  base_slug text;
  candidate text;
  suffix text;
  n integer;
BEGIN
  FOR r IN
    SELECT d.id, d.titulo
    FROM fogueteiros.downloads AS d
    WHERE d.slug IS NULL OR btrim(d.slug) = ''
    ORDER BY d.criado_em ASC NULLS LAST, d.id ASC
  LOOP
    base_slug := left(
      coalesce(
        nullif(fogueteiros.slugify(r.titulo), ''),
        'material-' || left(r.id::text, 8)
      ),
      120
    );

    candidate := base_slug;
    n := 1;

    WHILE EXISTS (
      SELECT 1
      FROM fogueteiros.downloads AS d
      WHERE d.slug = candidate AND d.id <> r.id
    ) LOOP
      n := n + 1;
      suffix := '-' || n::text;
      candidate := rtrim(left(base_slug, 120 - char_length(suffix)), '-') || suffix;
    END LOOP;

    UPDATE fogueteiros.downloads SET slug = candidate WHERE id = r.id;
  END LOOP;
END;
$$;

ALTER TABLE fogueteiros.downloads ALTER COLUMN slug SET NOT NULL;

-- -----------------------------------------------------
-- 4. Trigger de compatibilidade: INSERT antigo sem slug continua funcionando;
--    o slug é derivado do título e unicizado. Em UPDATE de título, o slug
--    existente é preservado (links compartilhados não quebram).
-- -----------------------------------------------------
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
    base_slug := left(
      coalesce(
        nullif(fogueteiros.slugify(NEW.titulo), ''),
        'material-' || left(replace(NEW.id::text, '-', ''), 8)
      ),
      120
    );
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

DROP TRIGGER IF EXISTS downloads_fill_slug_trg ON fogueteiros.downloads;
CREATE TRIGGER downloads_fill_slug_trg
BEFORE INSERT OR UPDATE OF titulo, slug ON fogueteiros.downloads
FOR EACH ROW EXECUTE FUNCTION fogueteiros.downloads_fill_slug();

-- -----------------------------------------------------
-- 5. Constraints (idempotentes por nome)
-- -----------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'fogueteiros.downloads'::regclass
      AND conname = 'downloads_slug_key'
  ) THEN
    ALTER TABLE fogueteiros.downloads
      ADD CONSTRAINT downloads_slug_key UNIQUE (slug);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'fogueteiros.downloads'::regclass
      AND conname = 'downloads_slug_format'
  ) THEN
    ALTER TABLE fogueteiros.downloads
      ADD CONSTRAINT downloads_slug_format CHECK (
        slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
        AND char_length(slug) <= 120
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'fogueteiros.downloads'::regclass
      AND conname = 'downloads_prompts_validos'
  ) THEN
    ALTER TABLE fogueteiros.downloads
      ADD CONSTRAINT downloads_prompts_validos CHECK (
        fogueteiros.prompts_validos(prompts)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'fogueteiros.downloads'::regclass
      AND conname = 'downloads_links_validos'
  ) THEN
    ALTER TABLE fogueteiros.downloads
      ADD CONSTRAINT downloads_links_validos CHECK (
        fogueteiros.links_validos(links)
      );
  END IF;
END;
$$;

-- -----------------------------------------------------
-- 6. Privilégios (RLS existente permanece autoridade)
--    Leitura pública por decisão do usuário; escrita via RLS admin/mod.
-- -----------------------------------------------------
GRANT USAGE ON SCHEMA fogueteiros TO anon, authenticated, service_role;

REVOKE ALL ON TABLE fogueteiros.downloads FROM anon;
GRANT SELECT ON TABLE fogueteiros.downloads TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE fogueteiros.downloads TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE fogueteiros.downloads TO service_role;

COMMENT ON COLUMN fogueteiros.downloads.slug IS 'Identificador da página pública: /#/materiais/<slug>';
COMMENT ON COLUMN fogueteiros.downloads.prompts IS 'Array JSON: [{ id, titulo, conteudo }] prompts em texto puro copiáveis';
COMMENT ON COLUMN fogueteiros.downloads.links IS 'Array JSON: [{ id, titulo, url }] links extras (ferramentas/recursos)';

NOTIFY pgrst, 'reload schema';
