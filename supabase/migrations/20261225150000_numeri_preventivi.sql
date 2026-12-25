-- ============================================================
-- iDesk — Numeri dei preventivi mai doppi
-- ------------------------------------------------------------
-- Perché: passo 1.5 del piano (DT-11). Due dispositivi insieme potevano
-- dare lo stesso numero. Ora lo dà il database, uno alla volta, e un numero
-- già dato non torna nemmeno se il preventivo viene eliminato.
-- I preventivi di esempio restano fuori dal vincolo: i loro numeri sono finti.
-- Usata da: js/store.js
-- ============================================================

create table if not exists public.quote_counters (
  user_id uuid not null references auth.users(id) on delete cascade,
  prefix text not null default '' check (char_length(prefix) <= 40),
  last_number bigint not null default 0,
  primary key (user_id, prefix)
);

alter table public.quote_counters enable row level security;
drop policy if exists "Ognuno gestisce i propri numeri" on public.quote_counters;
create policy "Ognuno gestisce i propri numeri" on public.quote_counters
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.quote_counters from anon;
grant select, insert, update on public.quote_counters to authenticated;

-- Doppioni di prima: il primo tiene il numero, agli altri si aggiunge una
-- parte finale, finché il numero è libero.
do $$
declare
  r record;
  n int;
begin
  for r in
    select id, user_id, number from (
      select id, user_id, number, created_at,
        row_number() over (partition by user_id, number order by created_at, id) as pos
      from public.quotes where number <> '' and not is_sample) d
    where pos > 1 order by created_at, id
  loop
    n := 2;
    while exists (select 1 from public.quotes q
      where q.user_id = r.user_id and q.number = r.number || ' (' || n || ')') loop
      n := n + 1;
    end loop;
    update public.quotes set number = r.number || ' (' || n || ')' where id = r.id;
  end loop;
end;
$$;

create unique index if not exists quotes_number_idx
  on public.quotes(user_id, number) where number <> '' and not is_sample;

-- Il prossimo numero: PREFISSO001, oppure ANNO-001 senza prefisso. Parte dal
-- più alto fra quelli già dati e quelli scritti a mano.
create or replace function public.next_quote_number(p_prefix text)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  series text := trim(coalesce(p_prefix, ''));
  head text;
  n bigint;
  found_max bigint;
begin
  if auth.uid() is null then
    raise exception 'Utente non collegato';
  end if;
  head := case when series = '' then to_char(now() at time zone 'Europe/Rome', 'YYYY') || '-' else series end;

  insert into public.quote_counters (user_id, prefix) values (auth.uid(), series)
    on conflict do nothing;
  -- La riga resta bloccata: un altro dispositivo aspetta il suo turno
  select last_number into n from public.quote_counters
    where user_id = auth.uid() and prefix = series for update;

  select max(substring(substr(q.number, char_length(series) + 1) from '(\d{1,9})\s*$')::bigint) into found_max
    from public.quotes q
    where q.user_id = auth.uid() and starts_with(q.number, series);
  n := greatest(n, coalesce(found_max, 0)) + 1;

  while exists (select 1 from public.quotes q
    where q.user_id = auth.uid() and q.number = head || lpad(n::text, greatest(3, length(n::text)), '0')) loop
    n := n + 1;
  end loop;

  update public.quote_counters set last_number = n where user_id = auth.uid() and prefix = series;
  return head || lpad(n::text, greatest(3, length(n::text)), '0');
end;
$$;

revoke all on function public.next_quote_number(text) from public, anon;
grant execute on function public.next_quote_number(text) to authenticated;
