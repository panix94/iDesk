-- ============================================================
-- iDesk — Lavoro sempre con un appartamento, collegamenti fissi
-- ------------------------------------------------------------
-- Perché: passo 1.2 del piano e decisione dell'utente del 23 dicembre
-- 2026. Il cliente di un lavoro è sempre quello del suo appartamento e non
-- cambia più; lo stesso per il cliente di un appartamento e per il lavoro
-- di un intervento. Nessuna riga viene tolta: a chi manca l'appartamento se
-- ne crea uno «Da completare».
-- Usata da: js/store.js, js/auth.js (importazione)
-- ============================================================

-- 1) Lavori di prima: cliente uguale a quello dell'appartamento
update public.jobs j set client_id = a.client_id
  from public.apartments a
  where a.id = j.apartment_id and j.client_id is distinct from a.client_id;

-- 2) Senza cliente né appartamento: un cliente «Da completare» per artigiano
insert into public.clients (user_id, name, is_sample)
  select user_id, 'Cliente da completare', bool_and(is_sample)
  from public.jobs where client_id is null group by user_id;
update public.jobs j set client_id = (
    select c.id from public.clients c
    where c.user_id = j.user_id and c.name = 'Cliente da completare'
    order by c.created_at desc limit 1)
  where j.client_id is null;

-- 3) Senza appartamento: uno «Da completare» per cliente
insert into public.apartments (user_id, client_id, label, is_sample)
  select user_id, client_id, 'Da completare', bool_and(is_sample)
  from public.jobs where apartment_id is null group by user_id, client_id;
update public.jobs j set apartment_id = (
    select a.id from public.apartments a
    where a.client_id = j.client_id and a.label = 'Da completare'
    order by a.created_at desc limit 1)
  where j.apartment_id is null;

-- 4) Da qui in poi obbligatori. Un cliente o un appartamento con lavori non
--    si elimina; eliminando l'account si toglie tutto insieme (no action si
--    controlla solo alla fine).
alter table public.jobs alter column client_id set not null;
alter table public.jobs alter column apartment_id set not null;
alter table public.jobs drop constraint if exists jobs_client_id_fkey;
alter table public.jobs add constraint jobs_client_id_fkey
  foreign key (client_id) references public.clients(id) on delete no action;
alter table public.jobs drop constraint if exists jobs_apartment_id_fkey;
alter table public.jobs add constraint jobs_apartment_id_fkey
  foreign key (apartment_id) references public.apartments(id) on delete no action;

-- 5) Il cliente del lavoro lo decide l'appartamento
create or replace function public.set_job_client()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  owner uuid;
begin
  select a.client_id into owner from public.apartments a
    where a.id = new.apartment_id and a.user_id = new.user_id;
  if owner is null then
    raise exception 'L''appartamento del lavoro non c''è' using errcode = '23503';
  end if;
  if tg_op = 'UPDATE' and owner is distinct from old.client_id then
    raise exception 'Il cliente di un lavoro non si cambia' using errcode = '23514';
  end if;
  new.client_id := owner;
  return new;
end;
$$;

drop trigger if exists jobs_set_client on public.jobs;
create trigger jobs_set_client before insert or update of client_id, apartment_id on public.jobs
  for each row execute function public.set_job_client();

-- 6) Collegamenti fissi: il nome della colonna arriva dal trigger
create or replace function public.keep_link()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if to_jsonb(new) ->> tg_argv[0] is distinct from to_jsonb(old) ->> tg_argv[0] then
    raise exception 'Questo collegamento non si cambia: %', tg_argv[0] using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists apartments_keep_client on public.apartments;
create trigger apartments_keep_client before update of client_id on public.apartments
  for each row execute function public.keep_link('client_id');

drop trigger if exists interventions_keep_job on public.interventions;
create trigger interventions_keep_job before update of job_id on public.interventions
  for each row execute function public.keep_link('job_id');
