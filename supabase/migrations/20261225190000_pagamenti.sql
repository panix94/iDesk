-- ============================================================
-- iDesk — Pagamenti in una tabella propria
-- ------------------------------------------------------------
-- Perché: passo 4.5 del piano. I pagamenti stavano in un elenco dentro il
-- preventivo; ora ognuno è una riga. Quelli di prima si copiano. La vecchia
-- colonna quotes.payments non si tocca e non si usa più: si toglierà con una
-- migrazione a parte, SENZA ripetere la copia (farebbe tornare i pagamenti
-- eliminati nel frattempo).
-- Usata da: js/store.js
-- ============================================================

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  quote_id uuid not null references public.quotes(id) on delete cascade,
  -- Il lavoro del preventivo: lo scrive il database, non l'app
  job_id uuid references public.jobs(id) on delete set null,
  amount numeric(12,2) not null check (amount > 0),
  date date not null default current_date,
  method text not null default 'Bonifico'
    check (method in ('Bonifico', 'Contanti', 'Carta', 'Assegno', 'Altro')),
  notes text not null default '' check (char_length(notes) <= 120),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_user_idx on public.payments(user_id);
create index if not exists payments_quote_idx on public.payments(quote_id);
create index if not exists payments_job_idx on public.payments(job_id);

alter table public.payments enable row level security;
drop policy if exists "payments_owner_all" on public.payments;
create policy "payments_owner_all" on public.payments
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.quotes q where q.id = quote_id and q.user_id = auth.uid())
    and (job_id is null or exists (
      select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()))
  );
revoke all on public.payments from anon;
grant select, insert, update, delete on public.payments to authenticated, service_role;

drop trigger if exists payments_set_updated_at on public.payments;
create trigger payments_set_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- Il lavoro del pagamento è sempre quello del suo preventivo, anche quando il
-- preventivo diventa un lavoro dopo l'acconto
create or replace function public.set_payment_job()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.job_id := (select q.job_id from public.quotes q where q.id = new.quote_id);
  return new;
end;
$$;
drop trigger if exists payments_set_job on public.payments;
create trigger payments_set_job before insert or update of quote_id on public.payments
  for each row execute function public.set_payment_job();

create or replace function public.sync_payment_job()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  update public.payments set job_id = new.job_id
    where quote_id = new.id and job_id is distinct from new.job_id;
  return null;
end;
$$;
drop trigger if exists quotes_sync_payment_job on public.quotes;
create trigger quotes_sync_payment_job after update of job_id on public.quotes
  for each row when (old.job_id is distinct from new.job_id)
  execute function public.sync_payment_job();

-- Registra un pagamento. Quanto manca lo conta il database con il preventivo
-- (e il suo lavoro) bloccato: due dispositivi insieme non incassano di più.
-- Il conto è lo stesso di quoteDue() nell'app.
create or replace function public.save_payment(p_data jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
  pid uuid := (p_data ->> 'id')::uuid;
  amount_in numeric := round((p_data ->> 'amount')::numeric, 2);
  q public.quotes;
  p public.payments;
  due numeric;
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  select * into q from public.quotes
    where id = (p_data ->> 'quote_id')::uuid and user_id = me for update;
  if q.id is null then
    raise exception 'Il preventivo non c''è più' using errcode = '23503';
  end if;
  if q.job_id is not null then
    perform 1 from public.jobs where id = q.job_id and user_id = me for update;
  end if;
  -- Già salvato da un tentativo di prima
  select * into p from public.payments where id = pid and user_id = me;
  if p.id is not null then
    return to_jsonb(p);
  end if;
  if amount_in is null or amount_in <= 0 then
    raise exception 'Importo non valido' using errcode = '23514';
  end if;
  due := greatest(0, q.total - coalesce((select sum(x.amount) from public.payments x where x.quote_id = q.id), 0));
  if q.status = 'Accettato' and q.job_id is not null then
    due := greatest(0, due - coalesce((select sum(x.amount) from public.payments x
      join public.quotes o on o.id = x.quote_id
      where o.job_id = q.job_id and o.id <> q.id), 0));
  end if;
  if amount_in > due then
    raise exception 'Più di quanto manca' using errcode = 'ID422';
  end if;
  insert into public.payments (id, user_id, quote_id, amount, date, method, notes, is_sample)
    values (coalesce(pid, gen_random_uuid()), me, q.id, amount_in,
      coalesce((p_data ->> 'date')::date, current_date), coalesce(p_data ->> 'method', 'Bonifico'),
      left(trim(coalesce(p_data ->> 'notes', '')), 120), q.is_sample)
    returning * into p;
  return to_jsonb(p);
end;
$$;
revoke all on function public.save_payment(jsonb) from public, anon;
grant execute on function public.save_payment(jsonb) to authenticated;

-- Copia, solo per i preventivi che non hanno ancora righe. Valgono le stesse
-- regole con cui l'app li leggeva: importo zero o illeggibile non conta
insert into public.payments (user_id, quote_id, amount, date, method, notes, is_sample, created_at)
  select q.user_id, q.id, v.amount,
    case when v.p ->> 'date' ~ '^\d{4}-\d{2}-\d{2}' then left(v.p ->> 'date', 10)::date else q.date end,
    case when v.p ->> 'method' in ('Bonifico', 'Contanti', 'Carta', 'Assegno', 'Altro') then v.p ->> 'method' else 'Bonifico' end,
    left(trim(coalesce(v.p ->> 'notes', '')), 120), q.is_sample,
    q.created_at + v.n * interval '1 millisecond'
  from public.quotes q
  cross join lateral (
    select e.p, e.n, case when e.p ->> 'amount' ~ '^\d+(\.\d+)?$' then round((e.p ->> 'amount')::numeric, 2) else 0 end as amount
    from jsonb_array_elements(case when jsonb_typeof(q.payments) = 'array' then q.payments else '[]'::jsonb end)
      with ordinality as e(p, n)
  ) v
  where v.amount > 0 and not exists (select 1 from public.payments x where x.quote_id = q.id);
