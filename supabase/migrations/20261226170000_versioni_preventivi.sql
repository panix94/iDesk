-- ============================================================
-- iDesk — Versioni dei preventivi e nuovi stati
-- ------------------------------------------------------------
-- Perché: disegno approvato dall'utente il 26 dicembre 2026. «Il cliente
-- chiede modifiche» crea la versione dopo; quella prima resta e si può
-- leggere. Annullato = lo ritira l'artigiano; Sostituito = c'è una versione
-- più nuova.
-- replaces_id = la versione prima. Una versione ne ha al massimo una dopo.
-- Usata da: js/store.js (setQuoteStatus, savePayment, createJobFromQuote)
-- Solo aggiunte: nessun dato esistente cambia.
-- ============================================================

alter table public.quotes drop constraint if exists quotes_status_check;
alter table public.quotes add constraint quotes_status_check
  check (status in ('Bozza', 'Inviato', 'Accettato', 'Rifiutato', 'Annullato', 'Sostituito'));

alter table public.quotes add column if not exists replaces_id uuid;
alter table public.quotes drop constraint if exists quotes_replaces_id_fkey;
alter table public.quotes add constraint quotes_replaces_id_fkey
  foreign key (replaces_id) references public.quotes(id) on delete set null;
alter table public.quotes drop constraint if exists quotes_replaces_other;
alter table public.quotes add constraint quotes_replaces_other check (replaces_id <> id);
create unique index if not exists quotes_one_next_idx
  on public.quotes(replaces_id) where replaces_id is not null;

-- La versione prima è dello stesso artigiano e dello stesso cliente, e non si
-- cambia. Dopo la scrittura, così un backup può inserire più versioni insieme.
create or replace function public.check_quote_version()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.replaces_id is not null and not exists (
    select 1 from public.quotes q where q.id = new.replaces_id
      and q.user_id = new.user_id and q.client_id is not distinct from new.client_id
  ) or exists (
    select 1 from public.quotes q where q.replaces_id = new.id
      and q.client_id is distinct from new.client_id
  ) then
    raise exception 'Le versioni di un preventivo hanno lo stesso cliente' using errcode = '23514';
  end if;
  return null;
end;
$$;
drop trigger if exists quotes_check_version on public.quotes;
create trigger quotes_check_version after insert or update of replaces_id, client_id on public.quotes
  for each row execute function public.check_quote_version();

-- Eliminando la versione prima il database svuota il collegamento: quello può
drop trigger if exists quotes_keep_version on public.quotes;
create trigger quotes_keep_version before update of replaces_id on public.quotes
  for each row when (pg_trigger_depth() = 0) execute function public.keep_link('replaces_id');

-- Tutte le versioni dello stesso preventivo, prima e dopo, compreso lui
create or replace function public.quote_versions(p_quote uuid)
returns uuid[]
language sql
stable
security invoker
set search_path = public
as $$
  with recursive chain(id) as (
    select p_quote
    union
    select x.id from chain c
      join public.quotes here on here.id = c.id
      join public.quotes x on x.id = here.replaces_id or x.replaces_id = here.id
  )
  select array_agg(id) from chain;
$$;
revoke all on function public.quote_versions(uuid) from public, anon;
grant execute on function public.quote_versions(uuid) to authenticated;

-- Passaggio di stato, insieme a quello delle versioni prima: tutto o niente.
-- Inviando una versione, quelle prima ancora in attesa diventano Sostituito;
-- quella accettata resta valida finché il cliente non accetta la nuova.
create or replace function public.set_quote_status(
  p_quote uuid, p_status text, p_version timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
  versions uuid[] := public.quote_versions(p_quote);
  q public.quotes;
  before_id uuid;
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  -- Sempre nello stesso ordine: due dispositivi insieme non si bloccano
  perform 1 from public.quotes where id = any(versions) and user_id = me order by id for update;
  select * into q from public.quotes where id = p_quote and user_id = me;
  if q.id is null or q.updated_at is distinct from p_version then
    raise exception 'Il preventivo è cambiato' using errcode = 'ID409';
  end if;
  if not (case p_status
    when 'Inviato' then q.status in ('Bozza', 'Rifiutato', 'Annullato', 'Sostituito')
    when 'Accettato' then q.status = 'Inviato'
    when 'Rifiutato' then q.status = 'Inviato'
    when 'Annullato' then q.status in ('Inviato', 'Accettato')
    else false end) then
    raise exception 'Passaggio non possibile' using errcode = '23514';
  end if;
  -- Riaprire una versione vecchia mentre ce n'è una nuova: no
  if p_status = 'Inviato' and q.status <> 'Bozza'
    and exists (select 1 from public.quotes x where x.replaces_id = q.id) then
    raise exception 'C''è una versione più nuova' using errcode = 'ID409';
  end if;

  if p_status in ('Inviato', 'Accettato') then
    before_id := q.replaces_id;
    for i in 1 .. cardinality(versions) loop
      exit when before_id is null;
      update public.quotes set status = 'Sostituito'
        where id = before_id and (status = 'Inviato' or (p_status = 'Accettato' and status = 'Accettato'));
      before_id := (select x.replaces_id from public.quotes x where x.id = before_id);
    end loop;
  end if;
  update public.quotes set status = p_status,
    job_id = coalesce(job_id, (select x.job_id from public.quotes x
      where x.id = any(versions) and x.job_id is not null limit 1))
    where id = q.id;
  return (select jsonb_agg(to_jsonb(x)) from public.quotes x where x.id = any(versions));
end;
$$;
revoke all on function public.set_quote_status(uuid, text, timestamptz) from public, anon;
grant execute on function public.set_quote_status(uuid, text, timestamptz) to authenticated;

-- Trasforma in lavoro: lavoro e collegamento insieme, oppure niente. Se il
-- preventivo ha già il suo lavoro restituisce quello, senza crearne un altro.
create or replace function public.create_job_from_quote(
  p_quote uuid, p_apartment uuid, p_title text, p_notes text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  q public.quotes;
  j public.jobs;
  versions uuid[] := public.quote_versions(p_quote);
begin
  perform 1 from public.quotes where id = any(versions) and user_id = auth.uid() order by id for update;
  select * into q from public.quotes where id = p_quote and user_id = auth.uid();
  if q.id is null then
    raise exception 'Il preventivo non c''è più' using errcode = '23503';
  end if;
  if q.job_id is null then
    if q.status <> 'Accettato' then
      raise exception 'Il preventivo non è accettato' using errcode = '23514';
    end if;
    insert into public.jobs (user_id, apartment_id, title, notes, status, is_sample)
      values (auth.uid(), p_apartment, p_title, coalesce(p_notes, ''), 'Da iniziare', q.is_sample)
      returning * into j;
    -- Anche le altre versioni: un acconto su quella prima è del lavoro
    update public.quotes set job_id = j.id where id = any(versions) and job_id is null;
    select * into q from public.quotes where id = q.id;
  else
    select * into j from public.jobs where id = q.job_id;
  end if;
  return jsonb_build_object('job', to_jsonb(j), 'quote', to_jsonb(q),
    'quotes', (select jsonb_agg(to_jsonb(x)) from public.quotes x where x.id = any(versions)));
end;
$$;

revoke all on function public.create_job_from_quote(uuid, uuid, text, text) from public, anon;
grant execute on function public.create_job_from_quote(uuid, uuid, text, text) to authenticated;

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
  versions uuid[] := public.quote_versions((p_data ->> 'quote_id')::uuid);
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  perform 1 from public.quotes where id = any(versions) and user_id = me order by id for update;
  select * into q from public.quotes
    where id = (p_data ->> 'quote_id')::uuid and user_id = me;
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
  -- Contano le altre versioni e, se è accettato, gli altri preventivi del lavoro
  due := greatest(0, q.total - coalesce((select sum(x.amount) from public.payments x
    join public.quotes o on o.id = x.quote_id
    where o.id = any(versions) or (q.status = 'Accettato' and o.job_id = q.job_id)), 0));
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
