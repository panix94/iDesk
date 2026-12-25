-- ============================================================
-- iDesk — Archivio privato di foto e documenti (passo 0.7a)
-- ------------------------------------------------------------
-- Perché: foto e ricevute vanno nell'archivio file, non dentro le righe
-- (DAT-9). Ogni file sta in {user_id}/{tabella}/{id}/{nome} e lo vede solo
-- il suo proprietario; la tabella media ne tiene l'elenco.
-- Usata da: js/store.js e js/media.js (passo 0.7b)
-- Solo aggiunte: nessun dato esistente cambia.
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('idesk-files', 'idesk-files', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "idesk_files_select" on storage.objects;
create policy "idesk_files_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'idesk-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "idesk_files_insert" on storage.objects;
create policy "idesk_files_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'idesk-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "idesk_files_update" on storage.objects;
create policy "idesk_files_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'idesk-files' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'idesk-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "idesk_files_delete" on storage.objects;
create policy "idesk_files_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'idesk-files' and (storage.foldername(name))[1] = auth.uid()::text);

-- Eliminando un lavoro la riga resta, senza collegamento: se sparisse, il
-- file rimarrebbe nell'archivio senza che nessuno sappia più di chi è.
create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  intervention_id uuid references public.interventions(id) on delete set null,
  kind text not null default 'foto' check (kind in ('foto', 'ricevuta', 'documento')),
  storage_path text not null check (char_length(storage_path) <= 500),
  thumb_path text not null default '' check (char_length(thumb_path) <= 500),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size integer not null check (size > 0 and size <= 10485760),
  width integer check (width > 0),
  height integer check (height > 0),
  phase text not null default '' check (phase in ('', 'prima', 'durante', 'dopo')),
  caption text not null default '' check (char_length(caption) <= 300),
  taken_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint media_storage_path_unique unique (storage_path),
  constraint media_own_folder check (
    split_part(storage_path, '/', 1) = user_id::text
    and (thumb_path = '' or split_part(thumb_path, '/', 1) = user_id::text)
  )
);

create index if not exists media_user_idx on public.media(user_id);
create index if not exists media_job_idx on public.media(job_id);
create index if not exists media_intervention_idx on public.media(intervention_id);

drop trigger if exists media_set_updated_at on public.media;
create trigger media_set_updated_at before update on public.media
  for each row execute function public.set_updated_at();

alter table public.media enable row level security;

-- Anche il lavoro e l'intervento devono essere dello stesso utente (SIC-3)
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
  );
