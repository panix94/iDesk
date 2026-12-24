-- ============================================================
-- iDesk — L'inizio di un intervento non può essere "24:00" (passo 2.1a)
-- ------------------------------------------------------------
-- Perché: per il database "24:00" è un'ora valida, per l'app no: la
-- leggerebbe come vuota e al salvataggio dopo la cancellerebbe. La fine può
-- restare "24:00", cioè fino a mezzanotte.
-- Usata da: js/store.js (passo 2.1b)
-- ============================================================

alter table public.interventions drop constraint if exists interventions_orari_check;
alter table public.interventions add constraint interventions_orari_check check (
  (end_time is null or (start_time is not null and end_time > start_time))
  and (not all_day or start_time is null)
  and start_time < '24:00'
);
