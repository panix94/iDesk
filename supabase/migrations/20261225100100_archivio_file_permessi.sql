-- ============================================================
-- iDesk — Permessi e percorsi della tabella media (passo 0.7a)
-- ------------------------------------------------------------
-- Perché: dal 30 ottobre 2026 Supabase non apre più da solo le tabelle nuove
-- all'app, il permesso va scritto. E un percorso senza nome o con ".." non
-- indica un file vero.
-- Usata da: js/store.js e js/media.js (passo 0.7b)
-- ============================================================

grant select, insert, update, delete on public.media to authenticated;
grant select, insert, update, delete on public.media to service_role;

alter table public.media drop constraint if exists media_own_folder;
alter table public.media add constraint media_own_folder check (
  storage_path like user_id::text || '/_%' and storage_path !~ '(^|/)\.{0,2}(/|$)'
  and (thumb_path = '' or (thumb_path like user_id::text || '/_%' and thumb_path !~ '(^|/)\.{0,2}(/|$)'))
);
