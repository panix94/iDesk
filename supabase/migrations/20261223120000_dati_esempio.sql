-- ============================================================
-- iDesk — Dati di esempio nell'account (passo 0.3)
-- Aggiunge is_sample alle tabelle principali: le righe caricate
-- come esempio hanno true e si eliminano senza toccare quelle vere.
-- ============================================================

alter table public.clients add column if not exists is_sample boolean not null default false;
alter table public.apartments add column if not exists is_sample boolean not null default false;
alter table public.quotes add column if not exists is_sample boolean not null default false;
alter table public.jobs add column if not exists is_sample boolean not null default false;
alter table public.entries add column if not exists is_sample boolean not null default false;
alter table public.materials add column if not exists is_sample boolean not null default false;
alter table public.material_movements add column if not exists is_sample boolean not null default false;
alter table public.price_items add column if not exists is_sample boolean not null default false;
alter table public.interventions add column if not exists is_sample boolean not null default false;
