-- ============================================================
-- iDesk — Orari veri degli interventi (passo 2.1a)
-- ------------------------------------------------------------
-- Perché: finora c'era solo un'ora scritta come testo (time). Servono ora
-- di inizio e di fine, "tutto il giorno" e a chi è assegnato.
-- Solo aggiunte: la vecchia colonna time resta finché l'app pubblicata la
-- usa, e un trigger la tiene uguale a start_time. Si toglie nel passo 2.1c.
-- Usata da: js/store.js (passo 2.1b)
-- ============================================================

alter table public.interventions add column if not exists start_time time;
alter table public.interventions add column if not exists end_time time;
alter table public.interventions add column if not exists all_day boolean not null default false;
alter table public.interventions add column if not exists assigned_to text not null default '';

-- Vale per chi scrive ancora time (app vecchia, copia aperta da ieri) e per
-- chi scrive start_time: i due non possono raccontare ore diverse.
create or replace function public.sync_intervention_time()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  from_text boolean;
begin
  if tg_op = 'INSERT' then
    from_text := new.start_time is null and new.time <> '' and not new.all_day;
  else
    from_text := new.time is distinct from old.time
      and new.start_time is not distinct from old.start_time;
  end if;

  if from_text then
    if new.time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      new.start_time := new.time::time;
      new.all_day := false;
    else
      new.start_time := null;
    end if;
    -- L'app vecchia non conosce la fine: se non torna più, si toglie
    if new.start_time is null or new.end_time <= new.start_time then
      new.end_time := null;
    end if;
  end if;

  new.time := coalesce(to_char(new.start_time, 'HH24:MI'), '');
  return new;
end;
$$;

-- Riempimento dalle ore già scritte. Non è una modifica dell'artigiano:
-- updated_at resta com'era.
alter table public.interventions disable trigger interventions_set_updated_at;
update public.interventions
  set start_time = time::time
  where start_time is null and time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$';
alter table public.interventions enable trigger interventions_set_updated_at;

drop trigger if exists interventions_sync_time on public.interventions;
create trigger interventions_sync_time before insert or update on public.interventions
  for each row execute function public.sync_intervention_time();

alter table public.interventions drop constraint if exists interventions_orari_check;
alter table public.interventions add constraint interventions_orari_check check (
  (end_time is null or (start_time is not null and end_time > start_time))
  and (not all_day or start_time is null)
);
alter table public.interventions drop constraint if exists interventions_assigned_to_check;
alter table public.interventions add constraint interventions_assigned_to_check
  check (char_length(assigned_to) <= 80);
