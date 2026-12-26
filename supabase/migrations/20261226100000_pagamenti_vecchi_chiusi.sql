-- La vecchia colonna quotes.payments è chiusa: una versione vecchia dell'app
-- ancora aperta ci scriverebbe un pagamento che quella nuova non vede. Con
-- l'errore l'artigiano sa che non è registrato.
create or replace function public.quotes_payments_closed()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.payments = '[]'::jsonb then return new; end if;
  elsif new.payments is not distinct from old.payments then
    return new;
  end if;
  raise exception 'Questa versione di iDesk è vecchia: tocca Aggiorna, poi registra di nuovo il pagamento.' using errcode = 'ID426';
end;
$$;

-- Una volta sola: ripetendola, i pagamenti eliminati non devono tornare.
do $chiudi$
begin
  if exists (select 1 from pg_trigger
    where tgname = 'quotes_payments_closed' and tgrelid = 'public.quotes'::regclass) then
    return;
  end if;
  -- Nessuno scrive un preventivo fra la copia e la chiusura
  lock table public.quotes in share row exclusive mode;
  -- Quelli arrivati fra la migrazione di prima e questa: mancano nella tabella
  insert into public.payments (user_id, quote_id, amount, date, method, notes, is_sample, created_at)
    select q.user_id, q.id, v.amount, v.date, v.method, left(trim(coalesce(v.p ->> 'notes', '')), 120), q.is_sample,
      q.created_at + v.n * interval '1 millisecond'
    from public.quotes q
    cross join lateral (
      select e.p, e.n, round((e.p ->> 'amount')::numeric, 2) as amount,
        case when e.p ->> 'date' ~ '^\d{4}-\d{2}-\d{2}' then left(e.p ->> 'date', 10)::date else q.date end as date,
        case when e.p ->> 'method' in ('Bonifico', 'Contanti', 'Carta', 'Assegno', 'Altro') then e.p ->> 'method' else 'Bonifico' end as method
      from jsonb_array_elements(case when jsonb_typeof(q.payments) = 'array' then q.payments else '[]'::jsonb end)
        with ordinality as e(p, n)
      where e.p ->> 'amount' ~ '^\d+(\.\d+)?$'
    ) v
    where v.amount > 0 and not exists (select 1 from public.payments x
      where x.quote_id = q.id and x.amount = v.amount and x.date = v.date and x.method = v.method);
  create trigger quotes_payments_closed before insert or update of payments on public.quotes
    for each row execute function public.quotes_payments_closed();
end;
$chiudi$;
