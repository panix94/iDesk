-- ============================================================
-- iDesk — Collegamento appartamento a preventivi e lavori
-- ------------------------------------------------------------
-- PRIMA esegui la migrazione della tabella appartamenti:
--   20261215_tabella_appartamenti.sql
-- Poi esegui questo codice (una sola volta) nell'SQL Editor
-- di Supabase per attivare la scelta dell'appartamento nei
-- formulari di preventivo e lavoro.
-- ============================================================

alter table public.quotes
  add column if not exists apartment_id uuid
  references public.apartments(id) on delete set null;

alter table public.jobs
  add column if not exists apartment_id uuid
  references public.apartments(id) on delete set null;

create index if not exists quotes_apartment_idx on public.quotes(apartment_id);
create index if not exists jobs_apartment_idx on public.jobs(apartment_id);

-- Verifica rapida (facoltativa): deve elencare le due colonne.
-- select table_name, column_name from information_schema.columns
-- where table_schema = 'public' and column_name = 'apartment_id';
