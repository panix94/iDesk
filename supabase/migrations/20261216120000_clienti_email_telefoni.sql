-- ============================================================
-- iDesk — Email e più telefoni per cliente
-- ------------------------------------------------------------
-- Aggiunge due colonne alla rubrica clienti:
--   clients.email   indirizzo email del cliente (facoltativo)
--   clients.phones  tutti i telefoni in forma internazionale
--                   (["+39 333 ...", "+41 ..."]); il vecchio campo
--                   phone resta il primo numero (compatibilità e
--                   WhatsApp/chiamate usano il primo, la scheda
--                   cliente li mostra tutti)
-- Si applica da sola via flusso GitHub Actions (supabase-migrate.yml),
-- oppure una sola volta nell'SQL Editor di Supabase.
-- Finché non è applicata, l'app degrada senza errori: salva solo il
-- primo numero nel campo phone (come prima).
-- ============================================================

alter table public.clients
  add column if not exists email text not null default '';

alter table public.clients
  add column if not exists phones jsonb not null default '[]'::jsonb;

-- Riempie la lista col numero già salvato, dove manca.
update public.clients
set phones = jsonb_build_array(phone)
where coalesce(phone, '') <> ''
  and (phones is null or phones = '[]'::jsonb);

-- Verifica rapida (facoltativa): deve elencare le due colonne.
-- select column_name from information_schema.columns
-- where table_schema = 'public' and table_name = 'clients'
-- and column_name in ('email', 'phones');
