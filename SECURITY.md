# Sicurezza — iDesk

> Come sono protetti i dati e cosa **non** fare mai.

## 1. Modello di sicurezza

- **Autenticazione:** Supabase Auth con email e password.
- **Autorizzazione:** regole RLS su `clients`, `quotes`, `jobs`.
  Ogni riga ha `user_id`; la policy confronta `auth.uid() = user_id`.
- **Chiave nel client:** solo la chiave **pubblica**
  (`publishable` / `anon`). È progettata per stare nell'app.
- **Chiave segreta:** `service_role` / `secret key` non deve mai entrare nel
  repository, nel browser o nei documenti.
- **Configurazione database:** fissa in `js/config.js`; l'interfaccia non
  permette di cambiarla.

## 2. Cosa può fare un utente normale

- Accedere con il proprio account.
- Creare/modificare/eliminare **solo** i propri clienti, preventivi e lavori.
- Usare la Prova locale (dati solo sul proprio dispositivo).

Non può:

- cambiare il progetto Supabase dall'app;
- leggere i dati di altri utenti;
- inserire righe con un `user_id` diverso dal proprio (RLS `with check`).

## 3. Protezione da HTML injection

Tutti i dati scritti dall'utente e inseriti nel DOM passano da `esc()`:

```js
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, ...);
```

Regole:

- non concatenare mai input utente senza `esc()`;
- non usare `innerHTML` con dati non filtrati;
- se aggiungi un campo, escaped anche nella stampa e nei nuovi render.

## 4. Dati locali

- La Prova locale salva i dati in `localStorage`, **non cifrati**.
- Chi ha accesso fisico al dispositivo/browser può leggerli.
- Non usare la Prova locale per dati sensibili destinati alla produzione.
- I dati locali non vengono inviati a Supabase.

## 5. Segnalare un problema

Se trovi una vulnerabilità:

1. **Non** aprire una issue pubblica con i dettagli.
2. Usa la scheda **Security** del repository GitHub per un avviso privato
   (*Report a vulnerability*), se disponibile.
3. In alternativa, contatta direttamente il proprietario del repository.

## 6. Se una chiave viene esposta

- **Chiave pubblica (`anon` / `publishable`):** è normale che sia visibile.
  Se viene usata in modo abusivo, ruotala in Supabase e aggiorna `js/config.js`.
- **Chiave segreta (`service_role`):** ruotala **subito** in Supabase, controlla
  i log e verifica che nessun dato sia stato modificato. Non basta cancellarla
  dal repository: va considerata compromessa.

## 7. Checklist prima di pubblicare

- [ ] Nessuna chiave `service_role` nel codice o nei documenti.
- [ ] RLS attiva su tutte le tabelle.
- [ ] Le nuove query Supabase filtrano per `user_id` (o si affidano alle RLS).
- [ ] I nuovi campi sono escaped nel DOM.
- [ ] Non ci sono password, token o dati personali in `HANDOFF.md`/`DIARIO.md`.
- [ ] Il repository pubblico non contiene file `.env` o simili.

## 8. Limiti

- Le regole RLS sono l'unica vera barriera: non disattivarle.
- I controlli lato client (es. campi obbligatori) migliorano l'esperienza ma
  non sostituiscono l'autorizzazione del database.
- La sicurezza dipende anche dalla configurazione del progetto Supabase
  (es. conferma email, registrazioni aperte/chiuse).
