-- ============================================================
-- iDesk — Piano e interno degli appartamenti
-- ------------------------------------------------------------
-- Perché: richiesta dell'utente del 25 dicembre 2026. Sono facoltativi: chi
-- non li scrive ha il campo vuoto. Le note c'erano già.
-- Usata da: js/store.js, js/modals.js
-- ============================================================

alter table public.apartments add column if not exists floor text not null default '';
alter table public.apartments add column if not exists unit text not null default '';

alter table public.apartments drop constraint if exists apartments_floor_unit_check;
alter table public.apartments add constraint apartments_floor_unit_check
  check (char_length(floor) <= 20 and char_length(unit) <= 20);
