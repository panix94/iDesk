-- ============================================================
-- iDesk — Misure di un appartamento
-- ------------------------------------------------------------
-- Perché: richiesta dell'utente del 26 dicembre 2026, «una funzione che serve a
-- prendere le misure (tipo mobili, muri, ecc) che sia collegato a lavoro o
-- appartamento». Stanno nell'appartamento e si vedono da ogni suo lavoro.
-- lines: elenco di { label, w, h, d }, larghezza, altezza e profondità in cm.
-- Usata da: js/store.js, js/misure.js
-- Solo aggiunte: nessun dato esistente cambia.
-- ============================================================

create table if not exists public.measures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  apartment_id uuid not null references public.apartments(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  lines jsonb not null default '[]' check (jsonb_typeof(lines) = 'array' and pg_column_size(lines) <= 60000),
  notes text not null default '' check (char_length(notes) <= 1000),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists measures_user_idx on public.measures(user_id);
create index if not exists measures_apartment_idx on public.measures(apartment_id);

drop trigger if exists measures_set_updated_at on public.measures;
create trigger measures_set_updated_at before update on public.measures
  for each row execute function public.set_updated_at();

drop trigger if exists measures_keep_apartment on public.measures;
create trigger measures_keep_apartment before update of apartment_id on public.measures
  for each row execute function public.keep_link('apartment_id');

-- L'appartamento deve essere dello stesso utente (SIC-3)
alter table public.measures enable row level security;
drop policy if exists "measures_owner_all" on public.measures;
create policy "measures_owner_all" on public.measures
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.apartments a where a.id = apartment_id and a.user_id = auth.uid())
  );
revoke all on public.measures from anon;
grant select, insert, update, delete on public.measures to authenticated, service_role;

-- Foto di una misura
alter table public.media add column if not exists measure_id uuid;
alter table public.media drop constraint if exists media_measure_id_fkey;
alter table public.media add constraint media_measure_id_fkey
  foreign key (measure_id) references public.measures(id) on delete set null;
create index if not exists media_measure_idx on public.media(measure_id);

drop policy if exists "media_owner_all" on public.media;
create policy "media_owner_all" on public.media
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (job_id is null or exists (
      select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()))
    and (intervention_id is null or exists (
      select 1 from public.interventions i where i.id = intervention_id and i.user_id = auth.uid()))
    and (purchase_id is null or exists (
      select 1 from public.purchases p where p.id = purchase_id and p.user_id = auth.uid()))
    and (entry_id is null or exists (
      select 1 from public.entries e where e.id = entry_id and e.user_id = auth.uid()))
    and (measure_id is null or exists (
      select 1 from public.measures m where m.id = measure_id and m.user_id = auth.uid()))
  );
