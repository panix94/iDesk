-- ============================================================
-- iDesk — Entrate e spese: cliente e allegati
-- ------------------------------------------------------------
-- Perché: richiesta dell'utente del 25 dicembre 2026. Nei moduli si sceglie
-- prima il cliente e poi, se serve, un suo lavoro: il cliente deve restare
-- anche senza lavoro. Entrate e spese possono avere allegati. Facoltativo; nessuna riga di prima viene tolta.
-- Usata da: js/store.js, js/soldi.js
-- ============================================================

alter table public.entries add column if not exists client_id uuid;
alter table public.entries drop constraint if exists entries_client_id_fkey;
alter table public.entries add constraint entries_client_id_fkey
  foreign key (client_id) references public.clients(id) on delete set null;
create index if not exists entries_client_idx on public.entries(client_id);

-- Le registrazioni di prima prendono il cliente del loro lavoro
update public.entries e set client_id = j.client_id
  from public.jobs j
  where j.id = e.job_id and j.user_id = e.user_id and e.client_id is null;

-- Cliente, lavoro e preventivo devono essere dello stesso utente (SIC-3), e il
-- lavoro deve essere di quel cliente
drop policy if exists "entries_owner_all" on public.entries;
create policy "entries_owner_all" on public.entries
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (client_id is null or exists (
      select 1 from public.clients c where c.id = client_id and c.user_id = auth.uid()))
    and (job_id is null or exists (
      select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()
        and (entries.client_id is null or j.client_id = entries.client_id)))
    and (quote_id is null or exists (
      select 1 from public.quotes q where q.id = quote_id and q.user_id = auth.uid()))
  );

-- Allegati di una registrazione: foto o PDF, anche più di uno
alter table public.media add column if not exists entry_id uuid;
alter table public.media drop constraint if exists media_entry_id_fkey;
alter table public.media add constraint media_entry_id_fkey
  foreign key (entry_id) references public.entries(id) on delete set null;
create index if not exists media_entry_idx on public.media(entry_id);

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
  );
