-- ============================================================
-- iDesk — Tipo e referente sul posto degli appartamenti
-- ------------------------------------------------------------
-- Perché: passo 1.1 del piano. Piano, interno e note ci sono già. Il
-- referente (chi apre, il custode, l'inquilino) è facoltativo.
-- Usata da: js/store.js, js/modals.js
-- ============================================================

alter table public.apartments add column if not exists kind text not null default 'appartamento';
alter table public.apartments add column if not exists contact_name text not null default '';
alter table public.apartments add column if not exists contact_phone text not null default '';

alter table public.apartments drop constraint if exists apartments_kind_check;
alter table public.apartments add constraint apartments_kind_check
  check (kind in ('appartamento', 'negozio', 'ufficio', 'struttura', 'altro'));

alter table public.apartments drop constraint if exists apartments_contact_check;
alter table public.apartments add constraint apartments_contact_check
  check (char_length(contact_name) <= 120 and char_length(contact_phone) <= 40);
