-- ============================================================
-- iDesk — Lavoro da preventivo, pagamenti e foto dei lavori
-- ------------------------------------------------------------
-- Aggiunge tre colonne per la versione vendibile:
--   jobs.quote_id    il lavoro nasce da un preventivo (un solo lavoro
--                    per preventivo: controllato dall'app)
--   quotes.payments  pagamenti registrati sul preventivo
--                    (acconti e saldo: [{date, amount, method, notes}])
--   jobs.photos      foto del lavoro come immagini ridotte
--                    ([{data_url, caption, created_at}])
-- Si applica da sola via flusso GitHub Actions (supabase-migrate.yml),
-- oppure una sola volta nell'SQL Editor di Supabase.
-- ============================================================

alter table public.jobs
  add column if not exists quote_id uuid
  references public.quotes(id) on delete set null;

create index if not exists jobs_quote_idx on public.jobs(quote_id);

alter table public.quotes
  add column if not exists payments jsonb not null default '[]'::jsonb;

alter table public.jobs
  add column if not exists photos jsonb not null default '[]'::jsonb;

-- Verifica rapida (facoltativa): deve elencare le tre colonne.
-- select table_name, column_name from information_schema.columns
-- where table_schema = 'public' and column_name in ('quote_id', 'payments', 'photos');
