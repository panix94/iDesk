-- ============================================================
-- iDesk — Note con avviso
-- ------------------------------------------------------------
-- Perché: richiesta dell'utente del 26 dicembre 2026, «campo note al menu, con
-- possibilita di mettere data e orario avviso che faccia comparirla in home».
-- remind_date e remind_time sono il giorno e l'ora dell'artigiano, come negli
-- interventi: niente fusi orari. done toglie la nota da Oggi.
-- Usata da: js/store.js, js/note.js
-- Solo aggiunte: nessun dato esistente cambia.
-- ============================================================

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  remind_date date,
  remind_time text not null default '' check (remind_time ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'),
  done boolean not null default false,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (remind_date is not null or remind_time = '')
);

create index if not exists notes_user_idx on public.notes(user_id);

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at before update on public.notes
  for each row execute function public.set_updated_at();

alter table public.notes enable row level security;
drop policy if exists "notes_owner_all" on public.notes;
create policy "notes_owner_all" on public.notes
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
revoke all on public.notes from anon;
grant select, insert, update, delete on public.notes to authenticated, service_role;
