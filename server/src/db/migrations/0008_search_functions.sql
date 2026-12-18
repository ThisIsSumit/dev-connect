-- Functions behind search and suggestions. They're marked IMMUTABLE so generated columns and indexes
-- can use them. Changing one later doesn't update stored vectors: rebuild the columns that use it.
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
--> statement-breakpoint
-- Text as plain words: no accents, and punctuation becomes spaces, so "Tomás", "priya.codes" and
-- "next.js" are indexed the way the API splits a search ("tomas", "priya codes", "next js").
CREATE FUNCTION public.search_words(value text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT regexp_replace(
    public.unaccent('public.unaccent'::regdictionary, coalesce(value, '')),
    '[^[:alnum:]]+', ' ', 'g'
  )
$$;
--> statement-breakpoint
CREATE FUNCTION public.search_words(value text[]) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT public.search_words(array_to_string(value, ' '))
$$;
--> statement-breakpoint
-- Skills in the form tags use: {"React Native"} -> {react-native}. Same rule as skillTag() in
-- feed.service.ts.
CREATE FUNCTION public.skill_tags(skills text[]) RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT coalesce(
    array_agg(DISTINCT regexp_replace(ltrim(lower(btrim(s)), '#'), '\s+', '-', 'g')),
    '{}'::text[]
  )
  FROM unnest(skills) AS s
$$;
