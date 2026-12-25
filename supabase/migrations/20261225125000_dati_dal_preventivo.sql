-- ============================================================
-- iDesk — I lavori vecchi prendono dal preventivo quello che manca
-- ------------------------------------------------------------
-- Perché: va prima di 20261225130000 e 20261225140000. Senza questo passo un
-- lavoro senza cliente finiva sotto «Cliente da completare» insieme al suo
-- preventivo, che il cliente vero ce l'aveva.
-- Usata da: solo dati di prima; l'app non cambia.
-- ============================================================

-- 1) Cliente uguale a quello dell'appartamento, se il lavoro ce l'ha
update public.jobs j set client_id = a.client_id
  from public.apartments a
  where a.id = j.apartment_id and j.client_id is distinct from a.client_id;

-- 2) Quello che manca si prende dal preventivo del lavoro
update public.jobs j set client_id = coalesce(q.client_id, a.client_id)
  from public.quotes q left join public.apartments a on a.id = q.apartment_id
  where q.id = j.quote_id and q.user_id = j.user_id and j.client_id is null;
update public.jobs j set apartment_id = a.id
  from public.quotes q join public.apartments a on a.id = q.apartment_id
  where q.id = j.quote_id and q.user_id = j.user_id and j.apartment_id is null
    and a.client_id = j.client_id;

-- 3) Lavoro e preventivo di due clienti diversi: si scollegano. Altrimenti il
--    preventivo cambierebbe cliente di nascosto.
update public.jobs j set quote_id = null
  from public.quotes q
  where q.id = j.quote_id and q.client_id is not null and q.client_id <> j.client_id;
