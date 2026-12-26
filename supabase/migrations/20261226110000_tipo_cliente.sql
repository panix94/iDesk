-- ============================================================
-- iDesk — Cliente privato oppure no
-- ------------------------------------------------------------
-- Perché: richiesta dell'utente del 26 dicembre 2026. Un cliente può essere
-- una persona oppure un'azienda, un condominio, un negozio. Quelli già
-- scritti restano «privato»: si cambiano dalla loro scheda.
-- Usata da: js/store.js, js/modals.js
-- Solo aggiunte: nessun dato esistente cambia.
-- ============================================================

alter table public.clients add column if not exists kind text not null default 'privato';

alter table public.clients drop constraint if exists clients_kind_check;
alter table public.clients add constraint clients_kind_check
  check (kind in ('privato', 'azienda'));
