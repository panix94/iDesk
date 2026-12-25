-- ============================================================
-- iDesk — Acquisti con righe, e magazzino mai a metà
-- ------------------------------------------------------------
-- Perché: passi 4.1-4.4 del piano (DT-10). Un acquisto ha più righe, ognuna
-- per il magazzino, per un lavoro o per l'attività. Acquisto, righe,
-- movimenti e giacenze si salvano insieme oppure per niente, e i conti li fa
-- il database: due dispositivi insieme non li sbagliano.
-- I movimenti di prima restano come sono. Solo aggiunte.
-- Usata da: js/store.js
-- ============================================================

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  supplier text not null default '' check (char_length(supplier) <= 120),
  date date not null default current_date,
  doc_number text not null default '' check (char_length(doc_number) <= 60),
  method text not null default 'Bonifico'
    check (method in ('Bonifico', 'Contanti', 'Carta', 'Assegno', 'Altro')),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  vat_total numeric(12,2) not null default 0 check (vat_total >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  notes text not null default '' check (char_length(notes) <= 2000),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  position integer not null default 0,
  description text not null default '' check (char_length(description) <= 500),
  destination text not null default 'generale'
    check (destination in ('magazzino', 'lavoro', 'generale')),
  material_id uuid references public.materials(id) on delete set null,
  job_id uuid references public.jobs(id) on delete set null,
  quantity numeric(12,2) not null default 1 check (quantity > 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  vat numeric(5,2) not null default 22 check (vat between 0 and 100),
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists purchases_user_date_idx on public.purchases(user_id, date);
create index if not exists purchase_lines_user_idx on public.purchase_lines(user_id);
create index if not exists purchase_lines_purchase_idx on public.purchase_lines(purchase_id);
create index if not exists purchase_lines_material_idx on public.purchase_lines(material_id);
create index if not exists purchase_lines_job_idx on public.purchase_lines(job_id);

drop trigger if exists purchases_set_updated_at on public.purchases;
create trigger purchases_set_updated_at before update on public.purchases
  for each row execute function public.set_updated_at();

alter table public.purchases enable row level security;
drop policy if exists "purchases_owner_all" on public.purchases;
create policy "purchases_owner_all" on public.purchases
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Anche acquisto, materiale e lavoro devono essere dello stesso utente (SIC-3)
alter table public.purchase_lines enable row level security;
drop policy if exists "purchase_lines_owner_all" on public.purchase_lines;
create policy "purchase_lines_owner_all" on public.purchase_lines
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.purchases p where p.id = purchase_id and p.user_id = auth.uid())
    and (material_id is null or exists (
      select 1 from public.materials m where m.id = material_id and m.user_id = auth.uid()))
    and (job_id is null or exists (
      select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()))
  );

revoke all on public.purchases, public.purchase_lines from anon;
grant select, insert, update, delete on public.purchases, public.purchase_lines to authenticated, service_role;

-- Il movimento sa da quale acquisto arriva. Un acquisto con movimenti si
-- elimina solo con delete_purchase(), che rimette a posto la giacenza.
alter table public.material_movements add column if not exists purchase_id uuid;
alter table public.material_movements drop constraint if exists material_movements_purchase_id_fkey;
alter table public.material_movements add constraint material_movements_purchase_id_fkey
  foreign key (purchase_id) references public.purchases(id) on delete no action;
create index if not exists material_movements_purchase_idx on public.material_movements(purchase_id);

-- La ricevuta: una o più foto o PDF
alter table public.media add column if not exists purchase_id uuid;
alter table public.media drop constraint if exists media_purchase_id_fkey;
alter table public.media add constraint media_purchase_id_fkey
  foreign key (purchase_id) references public.purchases(id) on delete set null;
create index if not exists media_purchase_idx on public.media(purchase_id);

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
  );

-- Acquisto intero, come lo legge l'app dopo un salvataggio
create or replace function public.purchase_result(p_id uuid, p_materials uuid[])
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'purchase', (select to_jsonb(p) from public.purchases p where p.id = p_id and p.user_id = auth.uid()),
    'lines', coalesce((select jsonb_agg(to_jsonb(l) order by l.position)
      from public.purchase_lines l where l.purchase_id = p_id and l.user_id = auth.uid()), '[]'),
    'movements', coalesce((select jsonb_agg(to_jsonb(v))
      from public.material_movements v where v.purchase_id = p_id and v.user_id = auth.uid()), '[]'),
    'materials', coalesce((select jsonb_agg(to_jsonb(m))
      from public.materials m where m.id = any(p_materials) and m.user_id = auth.uid()), '[]'));
$$;

-- Nuovo acquisto (updated_at vuoto) o modifica. L'id lo sceglie l'app: se la
-- rete cade dopo il salvataggio, riprovando non nasce un doppione.
create or replace function public.save_purchase(p_data jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
  pid uuid := (p_data ->> 'id')::uuid;
  version timestamptz := nullif(p_data ->> 'updated_at', '')::timestamptz;
  day date := (p_data ->> 'date')::date;
  who text := trim(coalesce(p_data ->> 'supplier', ''));
  sample boolean := coalesce((p_data ->> 'is_sample')::boolean, false);
  current_row public.purchases;
  line record;
  touched uuid[];
  before_qty jsonb;
  net numeric := 0;
  tax numeric := 0;
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  if pid is null or day is null then
    raise exception 'Acquisto incompleto' using errcode = '23514';
  end if;
  if jsonb_typeof(p_data -> 'lines') is distinct from 'array' or jsonb_array_length(p_data -> 'lines') = 0 then
    raise exception 'Serve almeno una riga' using errcode = '23514';
  end if;

  if version is null then
    insert into public.purchases (id, user_id, supplier, date, is_sample)
      values (pid, me, who, day, sample) on conflict (id) do nothing;
    if not found then
      -- Già salvato da un tentativo di prima
      if exists (select 1 from public.purchases where id = pid and user_id = me) then
        return public.purchase_result(pid, array(select material_id from public.material_movements
          where purchase_id = pid and user_id = me));
      end if;
      raise exception 'Acquisto non valido' using errcode = '42501';
    end if;
  else
    select * into current_row from public.purchases where id = pid and user_id = me for update;
    if current_row.id is null or current_row.updated_at <> version then
      raise exception 'Acquisto modificato su un altro dispositivo' using errcode = 'ID409';
    end if;
    sample := current_row.is_sample;
  end if;

  -- Materiali di prima e di adesso, bloccati sempre nello stesso ordine
  touched := array(
    select v.material_id from public.material_movements v where v.purchase_id = pid and v.user_id = me
    union
    select (l ->> 'material_id')::uuid from jsonb_array_elements(p_data -> 'lines') l
      where l ->> 'destination' = 'magazzino' and l ->> 'material_id' is not null);
  perform 1 from public.materials m where m.id = any(touched) and m.user_id = me order by m.id for update;

  -- Differenza in un colpo solo: conta la giacenza finale, non i passaggi
  before_qty := coalesce((select jsonb_object_agg(material_id, quantity) from (
    select v.material_id, sum(v.quantity) as quantity from public.material_movements v
      where v.purchase_id = pid and v.user_id = me group by v.material_id) b), '{}');
  delete from public.material_movements where purchase_id = pid and user_id = me;
  delete from public.purchase_lines where purchase_id = pid and user_id = me;

  for line in
    select row_number() over () as pos,
      left(trim(coalesce(l ->> 'description', '')), 500) as description,
      l ->> 'destination' as destination,
      (l ->> 'material_id')::uuid as material_id,
      (l ->> 'job_id')::uuid as job_id,
      round((l ->> 'quantity')::numeric, 2) as quantity,
      round((l ->> 'unit_cost')::numeric, 2) as unit_cost,
      (l ->> 'vat')::numeric as vat
    from jsonb_array_elements(p_data -> 'lines') l
  loop
    if line.destination = 'magazzino' and not exists (
      select 1 from public.materials m where m.id = line.material_id and m.user_id = me) then
      raise exception 'Il materiale di una riga non c''è più' using errcode = '23503';
    end if;
    if line.destination = 'lavoro' and not exists (
      select 1 from public.jobs j where j.id = line.job_id and j.user_id = me) then
      raise exception 'Il lavoro di una riga non c''è più' using errcode = '23503';
    end if;

    insert into public.purchase_lines (user_id, purchase_id, position, description, destination,
        material_id, job_id, quantity, unit_cost, vat, is_sample)
      values (me, pid, line.pos, line.description, line.destination,
        case when line.destination = 'magazzino' then line.material_id end,
        case when line.destination = 'lavoro' then line.job_id end,
        line.quantity, line.unit_cost, line.vat, sample);

    if line.destination = 'magazzino' then
      insert into public.material_movements (user_id, material_id, kind, quantity, unit_cost, date,
          supplier, purchase_id, is_sample)
        values (me, line.material_id, 'acquisto', line.quantity, line.unit_cost, day, who, pid, sample);
      -- Il costo del materiale è quello dell'acquisto più recente
      update public.materials m set unit_cost = line.unit_cost
        where m.id = line.material_id and m.user_id = me and not exists (
          select 1 from public.material_movements v
          where v.material_id = m.id and v.kind = 'acquisto' and v.date > day);
    end if;

    net := net + round(line.quantity * line.unit_cost, 2);
    tax := tax + round(round(line.quantity * line.unit_cost, 2) * line.vat / 100, 2);
  end loop;

  if exists (
    select 1 from public.materials m
    join (select t.id as material_id, coalesce((select sum(v.quantity) from public.material_movements v
        where v.purchase_id = pid and v.material_id = t.id), 0)
        - coalesce((before_qty ->> t.id::text)::numeric, 0) as quantity
      from unnest(touched) as t(id)) d
      on d.material_id = m.id
    where m.user_id = me and m.quantity + d.quantity < 0) then
    raise exception 'Il materiale di questo acquisto è già stato usato' using errcode = 'ID422';
  end if;
  update public.materials m set quantity = m.quantity + d.quantity
    from (select t.id as material_id, coalesce((select sum(v.quantity) from public.material_movements v
        where v.purchase_id = pid and v.material_id = t.id), 0)
        - coalesce((before_qty ->> t.id::text)::numeric, 0) as quantity
      from unnest(touched) as t(id)) d
    where d.material_id = m.id and m.user_id = me and d.quantity <> 0;

  update public.purchases set supplier = who, date = day,
      doc_number = trim(coalesce(p_data ->> 'doc_number', '')),
      method = coalesce(nullif(p_data ->> 'method', ''), 'Bonifico'),
      notes = trim(coalesce(p_data ->> 'notes', '')),
      subtotal = net, vat_total = tax, total = net + tax
    where id = pid and user_id = me;

  return public.purchase_result(pid, touched);
end;
$$;

-- Elimina l'acquisto e toglie dal magazzino quello che aveva aggiunto
create or replace function public.delete_purchase(p_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
  touched uuid[];
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  perform 1 from public.purchases where id = p_id and user_id = me for update;
  touched := array(select distinct v.material_id from public.material_movements v
    where v.purchase_id = p_id and v.user_id = me);
  perform 1 from public.materials m where m.id = any(touched) and m.user_id = me order by m.id for update;

  if exists (
    select 1 from public.materials m
    join (select material_id, sum(quantity) as quantity from public.material_movements
      where purchase_id = p_id and user_id = me group by material_id) d on d.material_id = m.id
    where m.user_id = me and m.quantity < d.quantity) then
    raise exception 'Il materiale di questo acquisto è già stato usato' using errcode = 'ID422';
  end if;
  update public.materials m set quantity = m.quantity - d.quantity
    from (select material_id, sum(quantity) as quantity from public.material_movements
      where purchase_id = p_id and user_id = me group by material_id) d
    where d.material_id = m.id and m.user_id = me;
  delete from public.material_movements where purchase_id = p_id and user_id = me;
  delete from public.purchases where id = p_id and user_id = me;
  return public.purchase_result(p_id, touched);
end;
$$;

-- Movimento scritto a mano (acquisto veloce, uso su un lavoro, rettifica):
-- movimento e giacenza insieme
create or replace function public.save_movement(p_data jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
  mid uuid := (p_data ->> 'id')::uuid;
  kind_in text := p_data ->> 'kind';
  qty numeric := round((p_data ->> 'quantity')::numeric, 2);
  cost numeric := round(coalesce((p_data ->> 'unit_cost')::numeric, 0), 2);
  job uuid := (p_data ->> 'job_id')::uuid;
  mat public.materials;
  mov public.material_movements;
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  select * into mat from public.materials
    where id = (p_data ->> 'material_id')::uuid and user_id = me for update;
  if mat.id is null then
    raise exception 'Il materiale non c''è più' using errcode = '23503';
  end if;
  -- Già salvato da un tentativo di prima
  select * into mov from public.material_movements where id = mid and user_id = me;
  if mov.id is not null then
    return jsonb_build_object('movement', to_jsonb(mov), 'material', to_jsonb(mat));
  end if;

  if qty is null or qty = 0 or (kind_in <> 'rettifica' and qty < 0) then
    raise exception 'Quantità non valida' using errcode = '23514';
  end if;
  if kind_in = 'uso' and job is null then
    raise exception 'Per un utilizzo serve il lavoro' using errcode = '23514';
  end if;
  if job is not null and not exists (select 1 from public.jobs j where j.id = job and j.user_id = me) then
    raise exception 'Il lavoro non c''è più' using errcode = '23503';
  end if;
  if mat.quantity + (case when kind_in = 'uso' then -qty else qty end) < 0 then
    raise exception 'Disponibilità insufficiente' using errcode = 'ID422';
  end if;

  insert into public.material_movements (id, user_id, material_id, job_id, kind, quantity, unit_cost,
      date, supplier, notes)
    values (coalesce(mid, gen_random_uuid()), me, mat.id, job, kind_in, qty, cost,
      coalesce((p_data ->> 'date')::date, current_date),
      left(trim(coalesce(p_data ->> 'supplier', '')), 120), left(trim(coalesce(p_data ->> 'notes', '')), 200))
    returning * into mov;
  update public.materials set
      quantity = quantity + (case when kind_in = 'uso' then -qty else qty end),
      unit_cost = case when kind_in = 'acquisto' then cost else unit_cost end
    where id = mat.id and user_id = me returning * into mat;
  return jsonb_build_object('movement', to_jsonb(mov), 'material', to_jsonb(mat));
end;
$$;

revoke all on function public.purchase_result(uuid, uuid[]) from public, anon;
revoke all on function public.save_purchase(jsonb) from public, anon;
revoke all on function public.delete_purchase(uuid) from public, anon;
revoke all on function public.save_movement(jsonb) from public, anon;
grant execute on function public.purchase_result(uuid, uuid[]) to authenticated;
grant execute on function public.save_purchase(jsonb) to authenticated;
grant execute on function public.delete_purchase(uuid) to authenticated;
grant execute on function public.save_movement(jsonb) to authenticated;
