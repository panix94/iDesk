-- ============================================================
-- iDesk — Logo dell'attività in una tabella sua
-- ------------------------------------------------------------
-- Perché: il logo stava nei dati dell'accesso (user_metadata), che viaggiano
-- con ogni richiesta. Oltre 16 KB l'archivio dei file risponde «400» e
-- nessuna foto si carica (segnalazione dell'utente, 26 dicembre 2026).
-- Usata da: js/store.js (loadLogo, saveLogo), js/auth.js (moveLogo)
-- Solo aggiunte: nessun dato esistente cambia. Il logo lo sposta l'app.
-- ============================================================

create table if not exists public.business_logos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  logo text not null default '' check (char_length(logo) <= 300000 and (logo = '' or logo like 'data:image/%')),
  updated_at timestamptz not null default now()
);

alter table public.business_logos enable row level security;
drop policy if exists "business_logos_owner_all" on public.business_logos;
create policy "business_logos_owner_all" on public.business_logos
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
revoke all on public.business_logos from anon;
grant select, insert, update, delete on public.business_logos to authenticated, service_role;

drop trigger if exists business_logos_set_updated_at on public.business_logos;
create trigger business_logos_set_updated_at before update on public.business_logos
  for each row execute function public.set_updated_at();
