-- ============================================================
-- iDesk — Partita IVA e persona di riferimento del cliente
-- ------------------------------------------------------------
-- Perché: richiesta dell'utente del 26 dicembre 2026, per i clienti che non
-- sono privati. Tutte e due facoltative.
-- Usata da: js/store.js, js/modals.js
-- Solo aggiunte: nessun dato esistente cambia.
-- ============================================================

alter table public.clients add column if not exists vat_number text not null default '';
alter table public.clients add column if not exists contact_name text not null default '';

alter table public.clients drop constraint if exists clients_company_check;
alter table public.clients add constraint clients_company_check
  check (char_length(vat_number) <= 20 and char_length(contact_name) <= 120);
