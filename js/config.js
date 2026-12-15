/* ============================================================
   iDesk — Collegamento predefinito a Supabase
   ------------------------------------------------------------
   Questi valori sono PUBBLICI e servono solo a raggiungere il
   progetto: la chiave "publishable" non è una password.
   I dati sono protetti dall'accesso con email/password e dalle
   regole di sicurezza (RLS) create con lo schema SQL.

   ATTENZIONE: qui va SOLO la chiave pubblica.
   Non inserire mai la chiave segreta (secret / service_role).
   ============================================================ */

window.IDESK_DEFAULTS = {
  supabaseUrl: 'https://brnmxombgeaxcdtubfcr.supabase.co',
  supabaseKey: 'sb_publishable_7563vPQVDSBGeEM6CRF28g_nRgTgEC7',

  /* Registrazioni aperte a chiunque (true) oppure solo su invito (false).
     Con false la scheda "Crea account" sparisce dall'app: i nuovi account
     li crea l'amministratore dal pannello Supabase. */
  allowPublicSignup: true,

  /* Durata della prova gratuita, in giorni. 0 = nessuna scadenza:
     è la modalità attuale (app gratuita). Per riattivare il conto alla
     rovescia della prova basta rimettere 30. */
  trialDays: 0,

  /* Blocco all'ingresso a prova scaduta: tenere false finché non ci sono
     gli incassi automatici. L'app mostra solo il conto alla rovescia. */
  enforceTrial: false
};
