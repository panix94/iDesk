-- ============================================================
-- iDesk — Cancellazione account da parte dell'utente
-- ------------------------------------------------------------
-- Esegui questo codice nell'SQL Editor di Supabase (una sola volta)
-- per attivare il pulsante "Elimina il mio account" nell'app.
--
-- Cosa fa: crea la funzione delete_my_account(), che un utente
-- collegato può chiamare solo per sé stesso. Elimina la riga in
-- auth.users; le tabelle clients/quotes/jobs si svuotano da sole
-- grazie al vincolo "on delete cascade" già presente nello schema.
-- ============================================================

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Utente non collegato';
  end if;

  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

-- Verifica rapida (facoltativa): deve elencare la funzione.
-- select proname from pg_proc where proname = 'delete_my_account';
