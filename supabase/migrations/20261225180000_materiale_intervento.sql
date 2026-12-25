-- ============================================================
-- iDesk — Materiale usato in un intervento
-- ------------------------------------------------------------
-- Perché: passo 4.4 del piano. Il materiale preso dal magazzino può dire in
-- quale intervento si è usato, oltre che in quale lavoro. save_movement() è
-- quella di prima con in più il controllo dell'intervento. Solo aggiunte.
-- Usata da: js/store.js
-- ============================================================

-- In quale intervento si è usato il materiale (passo 4.4). Facoltativo: se
-- l'intervento si elimina, il materiale resta usato e il costo resta al lavoro
alter table public.material_movements add column if not exists intervention_id uuid;
alter table public.material_movements drop constraint if exists material_movements_intervention_id_fkey;
alter table public.material_movements add constraint material_movements_intervention_id_fkey
  foreign key (intervention_id) references public.interventions(id) on delete set null;
create index if not exists material_movements_intervention_idx on public.material_movements(intervention_id);

-- I collegamenti devono essere dello stesso utente (SIC-3)
drop policy if exists "material_movements_owner_all" on public.material_movements;
create policy "material_movements_owner_all" on public.material_movements
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.materials m where m.id = material_id and m.user_id = auth.uid())
    and (job_id is null or exists (
      select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()))
    and (purchase_id is null or exists (
      select 1 from public.purchases p where p.id = purchase_id and p.user_id = auth.uid()))
    and (intervention_id is null or exists (
      select 1 from public.interventions i where i.id = intervention_id and i.user_id = auth.uid()))
  );

-- Movimento e giacenza insieme, come prima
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
  visit uuid := (p_data ->> 'intervention_id')::uuid;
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
  if visit is not null and not exists (select 1 from public.interventions i
      where i.id = visit and i.job_id = job and i.user_id = me) then
    raise exception 'L''intervento non c''è più' using errcode = '23503';
  end if;
  if mat.quantity + (case when kind_in = 'uso' then -qty else qty end) < 0 then
    raise exception 'Disponibilità insufficiente' using errcode = 'ID422';
  end if;

  insert into public.material_movements (id, user_id, material_id, job_id, intervention_id, kind, quantity, unit_cost,
      date, supplier, notes)
    values (coalesce(mid, gen_random_uuid()), me, mat.id, job, visit, kind_in, qty, cost,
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

revoke all on function public.save_movement(jsonb) from public, anon;
grant execute on function public.save_movement(jsonb) to authenticated;
