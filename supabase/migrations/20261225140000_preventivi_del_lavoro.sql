-- ============================================================
-- iDesk — Preventivi collegati al lavoro
-- ------------------------------------------------------------
-- Perché: passo 1.4 del piano. Un lavoro può avere più preventivi, uno solo
-- accettato; un preventivo può esistere da solo. quotes.job_id prende il
-- posto di jobs.quote_id: i collegamenti di prima si conservano. La vecchia
-- colonna non si usa più e si toglie con una migrazione a parte, quando la
-- nuova app è online.
-- Usata da: js/store.js
-- ============================================================

alter table public.quotes add column if not exists job_id uuid;
alter table public.quotes drop constraint if exists quotes_job_id_fkey;
alter table public.quotes add constraint quotes_job_id_fkey
  foreign key (job_id) references public.jobs(id) on delete set null;
create index if not exists quotes_job_idx on public.quotes(job_id);

-- Collegamenti di prima. Se due lavori avevano lo stesso preventivo resta il
-- primo; il cliente del preventivo diventa quello del lavoro.
update public.quotes q set job_id = j.id, client_id = j.client_id
  from (select distinct on (quote_id) id, quote_id, client_id, user_id
        from public.jobs where quote_id is not null order by quote_id, created_at, id) j
  where j.quote_id = q.id and j.user_id = q.user_id and q.job_id is null;

-- Uno solo accettato per lavoro
create unique index if not exists quotes_one_accepted_idx
  on public.quotes(job_id) where status = 'Accettato' and job_id is not null;

-- Il lavoro è dello stesso artigiano e dello stesso cliente, e una volta
-- collegato non si cambia. Eliminando il lavoro il collegamento si svuota da
-- solo: quello non passa di qui (pg_trigger_depth maggiore di 1).
create or replace function public.check_quote_job()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.job_id is not null and new.job_id is distinct from old.job_id then
    raise exception 'Il lavoro di un preventivo non si cambia' using errcode = '23514';
  end if;
  if new.job_id is not null and not exists (
    select 1 from public.jobs j
    where j.id = new.job_id and j.user_id = new.user_id and j.client_id = new.client_id
  ) then
    raise exception 'Il lavoro del preventivo non c''è o ha un altro cliente' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists quotes_check_job on public.quotes;
create trigger quotes_check_job before insert or update of job_id, client_id on public.quotes
  for each row execute function public.check_quote_job();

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
begin
  select * into q from public.quotes where id = p_quote and user_id = auth.uid() for update;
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
    update public.quotes set job_id = j.id where id = q.id returning * into q;
  else
    select * into j from public.jobs where id = q.job_id;
  end if;
  return jsonb_build_object('job', to_jsonb(j), 'quote', to_jsonb(q));
end;
$$;

revoke all on function public.create_job_from_quote(uuid, uuid, text, text) from public, anon;
grant execute on function public.create_job_from_quote(uuid, uuid, text, text) to authenticated;
