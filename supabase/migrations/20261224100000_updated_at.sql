-- ============================================================
-- iDesk — Data dell'ultima modifica scritta dal database (passo 0.6a, DT-12)
-- ------------------------------------------------------------
-- Perché: due dispositivi che cambiano la stessa riga non devono
-- sovrascriversi in silenzio (DAT-4). L'ora la mette il database, uguale
-- per tutti, non l'orologio del telefono.
-- Usata da: js/store.js (passo 0.6b)
-- ============================================================

alter table public.clients add column if not exists updated_at timestamptz not null default now();
alter table public.apartments add column if not exists updated_at timestamptz not null default now();
alter table public.quotes add column if not exists updated_at timestamptz not null default now();
alter table public.entries add column if not exists updated_at timestamptz not null default now();

-- Eliminando un cliente, un immobile, un preventivo o un lavoro il database
-- svuota da solo i collegamenti delle altre righe (on delete set null).
-- Quelle non sono modifiche dell'artigiano: se cambiassero updated_at, il
-- salvataggio dopo direbbe a torto "modificato su un altro dispositivo".
-- pg_trigger_depth() vale 1 per una modifica diretta, di più per queste.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if pg_trigger_depth() > 1 then
    new.updated_at := old.updated_at;
  else
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists clients_set_updated_at on public.clients;
create trigger clients_set_updated_at before update on public.clients
  for each row execute function public.set_updated_at();

drop trigger if exists apartments_set_updated_at on public.apartments;
create trigger apartments_set_updated_at before update on public.apartments
  for each row execute function public.set_updated_at();

drop trigger if exists quotes_set_updated_at on public.quotes;
create trigger quotes_set_updated_at before update on public.quotes
  for each row execute function public.set_updated_at();

drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at before update on public.jobs
  for each row execute function public.set_updated_at();

drop trigger if exists entries_set_updated_at on public.entries;
create trigger entries_set_updated_at before update on public.entries
  for each row execute function public.set_updated_at();

drop trigger if exists materials_set_updated_at on public.materials;
create trigger materials_set_updated_at before update on public.materials
  for each row execute function public.set_updated_at();

drop trigger if exists price_items_set_updated_at on public.price_items;
create trigger price_items_set_updated_at before update on public.price_items
  for each row execute function public.set_updated_at();

drop trigger if exists interventions_set_updated_at on public.interventions;
create trigger interventions_set_updated_at before update on public.interventions
  for each row execute function public.set_updated_at();
