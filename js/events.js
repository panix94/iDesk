/* ============================================================
   iDesk — Collegamento dei comandi e avvio
   ------------------------------------------------------------
   Parte della vecchia js/app.js, divisa il 15 dicembre 2026
   seguendo ADR-010. I file si caricano in quest ordine:
   utils, store, auth, render, modals, actions, print, events.
   ============================================================ */

'use strict';

/* ============================================================
   COLLEGAMENTO DEI COMANDI
   ============================================================ */

function onDocumentClick(event) {
  /* Fine di un tiro-su/tiro-giù sulla barra: quel tocco era per la tendina,
     non per la voce sotto il dito. */
  if (lastBarSwipeAt && Date.now() - lastBarSwipeAt < 500) {
    lastBarSwipeAt = 0;
    return;
  }
  const nav = event.target.closest('[data-nav]');
  if (nav) {
    event.preventDefault();
    setMoreSheet(false);
    setQuickMenu(false);
    showView(nav.getAttribute('data-nav'));
    return;
  }

  const closeBtn = event.target.closest('[data-close]');
  if (closeBtn) {
    closeModal(closeBtn.closest('.modal-backdrop'));
    return;
  }

  const tool = event.target.closest('.modal-tools > *, .view-actions [data-action$="-job"], .view-actions [data-action="create-job-from-quote"]');
  if (tool && !readyForTool(tool)) {
    event.preventDefault();
    return;
  }

  const actionEl = event.target.closest('[data-action]');
  if (actionEl) {
    event.preventDefault();
    /* Qui il pulsante passa da solo all'intervento dopo */
    if (actionEl.matches('.agenda-now [data-action="toggle-intervention"], .view-actions [data-action="toggle-intervention"]') && justToggled()) return;
    setQuickMenu(false);
    if (actionEl.closest('#search-results')) closeModal($('#search-modal'));
    handleAction(actionEl.getAttribute('data-action'), actionEl.getAttribute('data-id'));
    return;
  }

  const calModeBtn = event.target.closest('[data-cal-mode-btn]');
  if (calModeBtn) {
    state.calendarMode = calModeBtn.getAttribute('data-cal-mode-btn');
    renderCalendar();
    return;
  }

  const calDay = event.target.closest('[data-cal-day]');
  if (calDay) {
    state.calendarDate = calDay.getAttribute('data-cal-day');
    state.calendarMode = 'day';
    renderCalendar();
    return;
  }

  const moneyChip = event.target.closest('#money-kind-filters .chip');
  if (moneyChip) {
    state.moneyKind = moneyChip.getAttribute('data-money-kind');
    renderMoney();
    return;
  }

  const filterBtn = event.target.closest('#quote-filters .chip, #job-filters .chip');
  if (filterBtn) {
    const filter = filterBtn.getAttribute('data-filter');
    if (filterBtn.closest('#quote-filters')) {
      state.quoteFilter = filter;
      renderQuotes();
    } else {
      state.jobFilter = filter;
      renderJobs();
    }
    return;
  }

  const aptResult = event.target.closest('[data-apt-result]');
  if (aptResult) {
    applyApartmentResult(aptSearchResults[Number(aptResult.getAttribute('data-apt-result'))]);
    return;
  }

  const removeLine = event.target.closest('[data-remove-line]');
  if (removeLine) {
    const rows = $$('#quote-lines .line-row');
    if (rows.length <= 1) {
      toast('Il preventivo deve avere almeno una riga.', 'error');
      return;
    }
    removeLine.closest('.line-row').remove();
    recalcQuoteTotals();
    return;
  }

  if (event.target.classList.contains('modal-backdrop') && event.target.id !== 'confirm-modal') {
    closeModal(event.target);
  }
}

function onDocumentInput(event) {
  if (event.target.closest('#quote-lines')) recalcQuoteTotals();
  if (event.target.id === 'search-text') renderSearch();
}

function onDocumentChange(event) {
  if (event.target.id === 'quote-client') {
    fillApartmentSelect($('#quote-apartment'), event.target.value, '');
  }
  if (event.target.id === 'job-client') {
    fillApartmentSelect($('#job-apartment'), event.target.value, '');
  }

  if (event.target.closest('#quote-lines')) recalcQuoteTotals();
}

/* Ondina al tocco sui pulsanti "a pressione" (scelta del 15 dicembre 2026):
   un cerchio chiaro parte dal punto toccato e si allarga, poi sparisce.
   Solo effetto visivo: non cambia mai l'azione del pulsante. */
function pressRipple(event) {
  const btn = event.target.closest && event.target.closest('.btn');
  if (!btn || btn.disabled) return;
  const rect = btn.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  let x = event.clientX - rect.left;
  let y = event.clientY - rect.top;
  if (!x && !y) { x = rect.width / 2; y = rect.height / 2; }
  const ink = document.createElement('span');
  ink.className = 'ripple-ink';
  ink.style.width = size + 'px';
  ink.style.height = size + 'px';
  ink.style.left = (x - size / 2) + 'px';
  ink.style.top = (y - size / 2) + 'px';
  btn.appendChild(ink);
  setTimeout(() => ink.remove(), 500);
}

/* ---------- Menu del telefono: tendina "Altro" e azioni rapide "＋" ---------- */
/* Momento dell'ultimo tiro-su/tiro-giù della barra: il tocco che finisce lo
   scorrimento non deve anche attivare la voce toccata per sbaglio. */
let lastBarSwipeAt = 0;
/* Posizione del dito durante il trascinamento della tendina (null = ferma). */
let sheetDragShift = null;

/* Altezza della tendina: di quanto sale/scompare sopra la barra. */
function sheetShiftPx() {
  const sheet = $('#more-sheet');
  if (!sheet) return 0;
  return sheet.offsetHeight || 0;
}

/* La barra resta ferma in basso; la tendina "Altro" sta subito sopra e si
   mostra/scompare con una lieve salita. */
function positionBottomMenu(animate) {
  const box = $('#bottom-menu');
  const sheet = $('#more-sheet');
  const toggle = $('#more-toggle');
  if (!box || !sheet) return;
  const open = box.classList.contains('open');
  box.classList.remove('dragging');
  if (!animate) {
    /* Valore iniziale senza animazione (primo disegno o ridisegno). */
    sheet.style.transition = 'none';
    sheet.style.transform = '';
    sheet.style.opacity = '';
    void sheet.offsetHeight;
    sheet.style.transition = '';
  } else {
    sheet.style.transform = '';
    sheet.style.opacity = '';
  }
  sheet.inert = !open;
  sheet.setAttribute('aria-hidden', String(!open));
  if (toggle) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Chiudi le altre voci del menu' : 'Apri le altre voci del menu');
  }
}

function setMoreSheet(open) {
  const box = $('#bottom-menu');
  if (!box) return;
  box.classList.toggle('open', open);
  if (open) setQuickMenu(false);
  sheetDragShift = null;
  positionBottomMenu(true);
}

function setQuickMenu(open) {
  const menu = $('#quick-menu');
  const openBtn = $('#quick-open');
  if (!menu || !openBtn) return;
  menu.hidden = !open;
  openBtn.classList.toggle('open', open);
  openBtn.setAttribute('aria-expanded', String(open));
  if (open) setMoreSheet(false);
}

function bindMoreAndQuick() {
  const box = $('#bottom-menu');
  const sheet = $('#more-sheet');
  const nav = $('.bottomnav');
  const openBtn = $('#quick-open');
  const toggle = $('#more-toggle');
  if (toggle && box) {
    toggle.addEventListener('click', () => setMoreSheet(!box.classList.contains('open')));
  }
  if (openBtn) {
    openBtn.addEventListener('click', () => {
      const menu = $('#quick-menu');
      setQuickMenu(!!(menu && menu.hidden));
    });
  }
  /* "Nuovo" in Oggi, su PC: lo stesso menu, aperto sotto il pulsante */
  const homeNew = $('#home-new');
  if (homeNew) {
    homeNew.addEventListener('click', () => {
      const rect = homeNew.getBoundingClientRect();
      const menu = $('#quick-menu');
      menu.style.setProperty('--menu-top', (rect.bottom + 8) + 'px');
      menu.style.setProperty('--menu-right', (document.documentElement.clientWidth - rect.right) + 'px');
      setQuickMenu(true);
    });
  }
  /* Tocco fuori dal pannello: chiudi le azioni rapide */
  document.addEventListener('click', (event) => {
    const menu = $('#quick-menu');
    if (!menu || menu.hidden) return;
    const target = event.target;
    if (target.closest && (target.closest('#quick-menu') || target.closest('#quick-open, #home-new'))) return;
    setQuickMenu(false);
  });
  /* "Altro" e "+" si chiudono toccando fuori o scorrendo la pagina. Quel
     tocco serve solo a chiudere: non apre la riga che sta sotto il dito. */
  const barMenuOpen = () => (box && box.classList.contains('open')) || ($('#quick-menu') && !$('#quick-menu').hidden);
  const outsideBar = (target) => !(target.closest && target.closest('#bottom-menu, #quick-menu'));
  const closeBarMenus = () => { setMoreSheet(false); setQuickMenu(false); };
  document.addEventListener('click', (event) => {
    if (!barMenuOpen() || !outsideBar(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    closeBarMenus();
  }, true);
  window.addEventListener('scroll', () => { if (barMenuOpen()) closeBarMenus(); }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (barMenuOpen() && outsideBar(event.target)) closeBarMenus();
  }, { passive: true });
  const grab = $('.sheet-grab');
  if (grab) grab.addEventListener('click', () => setMoreSheet(false));

  /* Trascinamento (dito o mouse): dalla barra in su si apre la tendina,
     dalla tendina in giù si richiude. La barra resta ferma al suo posto. */
  let dragId = null;
  let dragStartY = 0;
  let dragStartShift = 0;
  let dragMoved = false;
  function currentShift() {
    if (sheetDragShift !== null) return sheetDragShift;
    return box && box.classList.contains('open') ? 0 : sheetShiftPx();
  }
  function applyShift(px) {
    if (!sheet) return;
    const max = Math.max(1, sheetShiftPx());
    sheetDragShift = Math.max(0, Math.min(max, px));
    sheet.style.transform = 'translateY(' + sheetDragShift + 'px)';
    sheet.style.opacity = String(1 - sheetDragShift / max);
  }
  [nav, sheet].forEach((el) => {
    if (!el) return;
    el.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.target.closest && event.target.closest('#quick-open')) return;
      dragId = event.pointerId;
      dragStartY = event.clientY;
      dragStartShift = currentShift();
      dragMoved = false;
    });
    el.addEventListener('pointermove', (event) => {
      if (event.pointerId !== dragId) return;
      const dy = event.clientY - dragStartY;
      if (!dragMoved && Math.abs(dy) > 8) {
        dragMoved = true;
        if (box) box.classList.add('dragging');
        try { el.setPointerCapture(event.pointerId); } catch (err) { /* niente */ }
      }
      if (dragMoved) {
        event.preventDefault();
        applyShift(dragStartShift + dy);
      }
    });
    el.addEventListener('pointerup', (event) => {
      if (event.pointerId !== dragId) return;
      dragId = null;
      if (!dragMoved) return;
      lastBarSwipeAt = Date.now();
      const open = currentShift() < sheetShiftPx() * 0.55;
      setMoreSheet(open);
    });
    el.addEventListener('pointercancel', () => {
      dragId = null;
      sheetDragShift = null;
      positionBottomMenu(true);
    });
  });
  window.addEventListener('resize', () => {
    if (dragId === null && sheetDragShift === null) positionBottomMenu(false);
  });
}

/* ---------- Tasto indietro del telefono/browser ----------
   Ogni indietro consuma un passo della cronologia del browser. I passi si
   aggiungono (pushState) quando l'utente TOCCA l'app, mai dentro
   l'indietro: Chrome salta i passi creati senza un tocco, e il secondo
   indietro di fila usciva dall'app e la ricaricava (logo di avvio).
   Ogni passo porta il suo numero (state.ideskStep), 0 = pagina d'ingresso.
   La schermata a cui tornare sta in navHistory; i moduli non ci stanno,
   quindi indietro non riapre mai un modulo salvato. Il ritorno è leggero:
   se i dati non sono cambiati la schermata riappare com'era. */
/* Il browser ricorda 50 passi in tutto e butta i più vecchi: restando sotto,
   la pagina d'ingresso non si perde e si esce sempre nel punto giusto. */
const MAX_BACK_STEPS = 20;
let backSteps = 0;
let droppingSteps = false;
let exitingByBack = false;

function stepOf(historyState) {
  return (historyState && Number(historyState.ideskStep)) || 0;
}

/* Passi sufficienti per tutte le schermate e i moduli aperti, più tre di
   margine (scheda cliente, Oggi, avviso prima di uscire). Prima dell'accesso
   bastano i moduli ("Password dimenticata") e un passo: serve all'avviso in
   Oggi se si preme indietro appena entrati. */
function addBackSteps() {
  const appEl = $('#app');
  if (!appEl) return;
  const modals = $$('.modal-backdrop').filter((m) => !m.hidden).length;
  const needed = appEl.hidden ? modals + 1 : Math.min(state.navHistory.length + modals + 3, MAX_BACK_STEPS);
  try {
    while (backSteps < needed) {
      history.pushState({ ideskStep: backSteps + 1 }, '', location.href);
      backSteps += 1;
    }
  } catch (err) { /* file://: niente cronologia da usare */ }
}

/* Toglie i passi avanzati: il prossimo indietro esce davvero. */
function dropBackSteps() {
  if (!backSteps) return false;
  droppingSteps = true;
  history.go(-backSteps);
  return true;
}

function handleBackButton() {
  const step = stepOf(history.state);
  if (!step && !backSteps) return; // cambio di indirizzo (#...), non un indietro
  const forward = step > backSteps;
  backSteps = step;
  if (droppingSteps) {
    droppingSteps = false;
    if (exitingByBack) history.back();
    return;
  }
  if (forward) return;

  /* 1) Menu aperto: chiudilo */
  const quick = $('#quick-menu');
  const sheet = $('#bottom-menu');
  if ((quick && !quick.hidden) || (sheet && sheet.classList.contains('open'))) {
    setQuickMenu(false);
    setMoreSheet(false);
    return;
  }

  /* 2) Modulo aperto: chiudilo (come "Annulla"), resta dov'eri */
  const openModals = $$('.modal-backdrop').filter((m) => !m.hidden);
  if (openModals.length) {
    const top = openModals[openModals.length - 1];
    if (top.id !== 'confirm-modal') closeModal(top);
    else if ($('#confirm-cancel').onclick) $('#confirm-cancel').onclick();
    return;
  }

  const appEl = $('#app');
  if (!appEl || appEl.hidden) {
    exitingByBack = true;
    if (!dropBackSteps()) history.back();
    return;
  }

  /* 3) Schermata precedente della pila (o una riserva sensata) */
  const entry = state.navHistory.length ? state.navHistory.pop() : null;
  let prevName = typeof entry === 'string' ? entry : (entry && entry.view) || '';
  const prevScroll = entry && typeof entry === 'object' ? entry.scrollY || 0 : 0;
  if (!prevName && state.view === 'client-detail') prevName = 'clients';
  if (!prevName && state.view !== 'dashboard') prevName = 'dashboard';
  if (prevName && prevName !== state.view) {
    handlingBackNavigation = true;
    try {
      const dirty = (state.dataMutatedAt || 0) > (state.viewRenderedAt[prevName] || 0);
      if (dirty) showView(prevName);
      else revealViewOnly(prevName, prevScroll);
    } finally { handlingBackNavigation = false; }
    return;
  }

  /* 4) Oggi: questo indietro avvisa, il prossimo esce. Toccando l'app si
     ricomincia da capo (addBackSteps). */
  toast('Sei in Oggi: premi di nuovo indietro per uscire.');
  dropBackSteps();
}

function bindBackButton() {
  backSteps = stepOf(history.state);
  window.addEventListener('popstate', handleBackButton);
  /* Tornando sulla pagina dopo esserne usciti si riparte puliti */
  window.addEventListener('pageshow', () => {
    exitingByBack = false;
    droppingSteps = false;
    backSteps = stepOf(history.state);
  });
}

/* ---------- Trascinare un intervento nell'agenda (solo con il mouse) ----------
   In settimana e nel giorno cambia anche l'ora, a passi di un quarto d'ora;
   nel mese e in "Tutto il giorno" solo il giorno. Esc annulla. */
function bindAgendaDrag() {
  let drag = null;

  const release = () => {
    drag.box.classList.remove('dragging');
    drag.box.style.transform = '';
    if (drag.label) drag.label.remove();
  };
  const stop = () => {
    if (!drag) return;
    release();
    drag = null;
  };

  /* Il clic che segue il rilascio aprirebbe l'intervento o il giorno */
  const ignoreClick = () => {
    const swallow = (click) => { click.stopPropagation(); click.preventDefault(); };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, true), 0);
  };

  /* Dove cadrebbe adesso: giorno e, se ha un'ora, nuovo inizio */
  const target = (event) => {
    const under = document.elementsFromPoint(event.clientX, event.clientY);
    const column = under.map((el) => el.closest('#calendar-grid [data-cal-day], .cal-day-hours')).find(Boolean);
    if (!column) return null;
    const date = column.dataset.calDay || String(state.calendarDate).slice(0, 10);
    const start = interventionStart(drag.item);
    const hours = column.querySelector('.cal-hours');
    /* Sotto i 960 px la settimana è un elenco senza ore: cambia solo il giorno */
    if (!start || !hours || getComputedStyle(hours).position !== 'relative') return movedIntervention(drag.item, date, start);
    const box = hours.getBoundingClientRect();
    const span = Number(hours.style.getPropertyValue('--span'));
    const before = interventionSpan(drag.item).at;
    const now = (event.clientY - drag.grab - box.top) / box.height * span + drag.first;
    /* A passi di un quarto d'ora dall'ora di prima: le 09:10 non diventano 09:15 */
    const minutes = Math.min(23 * 60 + 59, Math.max(0, Math.round(before * 60) + Math.round((now - before) * 4) * 15));
    return movedIntervention(drag.item, date, String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0'));
  };

  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const opener = event.target.closest('#calendar-grid [data-action="edit-intervention"]');
    const item = opener && state.interventions.find((i) => i.id === opener.dataset.id);
    if (!item) return;
    const box = opener.closest('.cal-day-row') || opener;
    const gutter = $('#calendar-grid .cal-gutter span');
    drag = { item, box, x: event.clientX, y: event.clientY, grab: event.clientY - box.getBoundingClientRect().top,
      first: gutter ? Number(gutter.style.getPropertyValue('--at')) - 1 : 0, label: null };
  });

  document.addEventListener('pointermove', (event) => {
    if (!drag || drag.cancelled) return;
    /* Rilasciato fuori dalla finestra, o agenda ridisegnata nel frattempo */
    if (!(event.buttons & 1) || !drag.box.isConnected) { stop(); return; }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.label) {
      if (Math.hypot(dx, dy) < 10) return;
      drag.label = document.createElement('div');
      drag.label.className = 'drag-label';
      document.body.appendChild(drag.label);
      drag.box.classList.add('dragging');
    }
    drag.box.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    const moved = target(event);
    drag.label.textContent = moved ? fmtWeekday(moved.date) + (moved.start_time ? ', ' + interventionHours(moved) : '') : 'Qui non si può';
    drag.label.style.left = Math.min(event.clientX + 14, window.innerWidth - 230) + 'px';
    drag.label.style.top = (event.clientY + 18) + 'px';
  });

  document.addEventListener('pointerup', async (event) => {
    if (!drag) return;
    if (!drag.label) { drag = null; return; }
    ignoreClick();
    if (drag.cancelled) { drag = null; return; }
    const { item, box } = drag;
    /* I dati sono cambiati a mouse premuto: spostando la copia vecchia si
       cancellerebbe la modifica nuova senza avviso (DAT-4) */
    const current = state.interventions.find((i) => i.id === item.id);
    if (!box.isConnected || !current || current.updated_at !== item.updated_at) {
      stop();
      toast('L’agenda si è appena aggiornata: riprova a spostarlo.', 'info');
      return;
    }
    const moved = target(event);
    stop();
    if (!moved || (moved.date === String(item.date).slice(0, 10) && (moved.start_time || '') === interventionStart(item))) return;
    state.savingInterventions = state.savingInterventions || new Set();
    if (state.savingInterventions.has(item.id)) { toast('Sto ancora salvando questo intervento.', 'info'); return; }
    state.savingInterventions.add(item.id);
    try {
      await Store.saveIntervention(moved);
      const over = interventionOverlaps({ ...moved, date: moved.date });
      toast(movedText(moved) + (over.length ? ' Si accavalla con ' + (over[0].title || 'un altro intervento') + '.' : ''), 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    } finally {
      state.savingInterventions.delete(item.id);
      refreshInterventions();
    }
  });

  document.addEventListener('pointercancel', stop);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !drag) return;
    if (!drag.label) { drag = null; return; }
    release();
    drag.cancelled = true;
  });
}

function bindEvents() {
  document.addEventListener('click', pressRipple, true);
  bindMoreAndQuick();
  bindBackButton();
  document.addEventListener('click', onDocumentClick);
  /* Dopo gli altri comandi: conta le schermate e i moduli appena aperti */
  document.addEventListener('click', addBackSteps);
  document.addEventListener('keyup', addBackSteps);
  document.addEventListener('input', onDocumentInput);
  document.addEventListener('change', onDocumentChange);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    setMoreSheet(false);
    setQuickMenu(false);
    const openModals = $$('.modal-backdrop').filter((m) => !m.hidden);
    const top = openModals[openModals.length - 1];
    if (top && top.id !== 'confirm-modal') closeModal(top);
  });

  $$('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setAuthTab(btn.getAttribute('data-auth-tab')));
  });

  $('#auth-form').addEventListener('submit', handleAuthSubmit);
  $('#btn-load-retry').addEventListener('click', retryLoad);
  $('#btn-load-logout').addEventListener('click', logout);

  const localBackupBtn = $('#btn-download-local-backup');
  if (localBackupBtn) localBackupBtn.addEventListener('click', downloadLegacyTrialBackup);

  $('#business-form').addEventListener('submit', async (event) => {
    event.preventDefault();

    const profile = {
      name: $('#business-name').value,
      phone: $('#business-phone').value,
      address: $('#business-address').value,
      vatNumber: $('#business-vat').value,
      email: $('#business-email').value,
      defaultVat: numVal($('#business-default-vat').value),
      quotePrefix: $('#business-quote-prefix').value,
      logo: effectiveLogoSrc()
    };

    if (!profile.name.trim()) {
      toast('Scrivi almeno il nome dell’attività.', 'error');
      $('#business-name').focus();
      return;
    }

    if (profile.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) {
      toast('L’email dell’attività non è valida.', 'error');
      return;
    }

    try {
      await saveBusinessProfile(profile);
      logoDraft = undefined;
      renderLogoPreview();
      toast('Dati attività salvati.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
  });

  $$('[data-export]').forEach((btn) => {
    btn.addEventListener('click', () => exportData(btn.getAttribute('data-export')));
  });

  const forgotBtn = $('#btn-forgot');
  if (forgotBtn) {
    forgotBtn.addEventListener('click', () => {
      const emailInput = $('#forgot-email');
      const authEmail = $('#auth-email');
      if (emailInput && authEmail && authEmail.value.trim()) {
        emailInput.value = authEmail.value.trim();
      }
      const errEl = $('#forgot-error');
      const msgEl = $('#forgot-message');
      if (errEl) errEl.hidden = true;
      if (msgEl) msgEl.hidden = true;
      openModal('forgot-modal');
    });
  }

  const forgotForm = $('#forgot-form');
  if (forgotForm) forgotForm.addEventListener('submit', handleForgotSubmit);

  const resetForm = $('#reset-password-form');
  if (resetForm) resetForm.addEventListener('submit', handleResetPasswordSubmit);

  const logoInput = $('#business-logo-file');
  if (logoInput) {
    logoInput.addEventListener('change', async (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!file) return;
      try {
        logoDraft = await processLogoFile(file);
        renderLogoPreview();
        toast('Logo pronto: salva i dati attività per confermarlo.', 'success');
      } catch (err) {
        toast((err && err.message) || 'Non sono riuscito a preparare il logo.', 'error');
      }
    });
  }

  const removeLogoBtn = $('#btn-remove-logo');
  if (removeLogoBtn) {
    removeLogoBtn.addEventListener('click', () => {
      logoDraft = '';
      renderLogoPreview();
      toast('Logo rimosso: salva i dati attività per confermare.', 'info');
    });
  }

  const importInput = $('#import-backup-file');
  if (importInput) {
    importInput.addEventListener('change', async (event) => {
      const picked = event.target.files && event.target.files[0];
      event.target.value = '';
      if (picked) await handleImportBackupFile(picked);
    });
  }

  const deleteBtn = $('#btn-delete-account');
  if (deleteBtn) deleteBtn.addEventListener('click', deleteAccount);

  $('#btn-logout').addEventListener('click', logout);
  $('#btn-logout-settings').addEventListener('click', logout);

  $('#client-form').addEventListener('submit', handleClientSubmit);

  /* Telefoni del cliente: aggiungi/togli righe (prefisso +39 di partenza) */
  const addPhoneBtn = $('#add-client-phone');
  if (addPhoneBtn) {
    addPhoneBtn.addEventListener('click', () => {
      const box = $('#client-phones');
      if (!box) return;
      box.insertAdjacentHTML('beforeend', clientPhoneRowHtml(''));
      const lastInput = box.querySelector('.phone-row:last-child .phone-number');
      if (lastInput) lastInput.focus();
    });
  }
  const phonesBox = $('#client-phones');
  if (phonesBox) {
    phonesBox.addEventListener('click', (event) => {
      const removeBtn = event.target.closest('.phone-remove');
      if (!removeBtn) return;
      const rows = phonesBox.querySelectorAll('.phone-row');
      const row = removeBtn.closest('.phone-row');
      if (rows.length > 1) row.remove();
      else row.querySelector('.phone-number').value = '';
    });
  }

  $('#quote-form').addEventListener('submit', handleQuoteSubmit);
  $('#add-line').addEventListener('click', () => {
    addLineRow({});
    recalcQuoteTotals();
  });

  const addPriceLineBtn = $('#add-price-line');
  if (addPriceLineBtn) {
    addPriceLineBtn.addEventListener('click', () => {
      const item = priceItemById($('#quote-price-item').value);
      if (!item) {
        toast('Scegli prima una voce dal listino.', 'error');
        return;
      }
      const n = normalizePriceItem(item);
      const firstRow = document.querySelector('#quote-lines .line-row');
      const firstDesc = firstRow && firstRow.querySelector('.line-desc');
      const firstPrice = firstRow && firstRow.querySelector('.line-price');
      if (firstDesc && firstPrice && !firstDesc.value.trim() && Number(firstPrice.value) === 0) {
        firstDesc.value = n.description;
        firstPrice.value = String(n.price);
        const qtyEl = firstRow.querySelector('.line-qty');
        const vatEl = firstRow.querySelector('.line-vat');
        if (qtyEl) qtyEl.value = '1';
        if (vatEl) vatEl.value = String(n.vat);
      } else {
        addLineRow({ description: n.description, qty: 1, price: n.price, vat: n.vat });
      }
      recalcQuoteTotals();
    });
  }

  $('#job-form').addEventListener('submit', handleJobSubmit);

  $('#payment-form').addEventListener('submit', handlePaymentSubmit);

  $('#entry-form').addEventListener('submit', handleEntrySubmit);
  $('#material-form').addEventListener('submit', handleMaterialSubmit);
  $('#movement-form').addEventListener('submit', handleMovementSubmit);
  $('#price-item-form').addEventListener('submit', handlePriceItemSubmit);
  $('#intervention-form').addEventListener('submit', handleInterventionSubmit);
  $('#intervention-all-day').addEventListener('change', syncInterventionAllDay);
  $('#intervention-form').addEventListener('change', renderInterventionOverlap);
  $('#move-form').addEventListener('submit', handleMoveSubmit);
  $('#move-form').addEventListener('change', renderMoveModal);
  $('#move-add').addEventListener('click', addRepeatDay);
  $('#move-days').addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-day]');
    if (!button) return;
    repeatDates = repeatDates.filter((day) => day !== button.dataset.removeDay);
    renderMoveModal();
    $('#move-date').focus();
  });
  bindAgendaDrag();

  const moneySearch = $('#money-search');
  if (moneySearch) {
    moneySearch.addEventListener('input', (event) => {
      state.moneySearch = event.target.value;
      renderMoney();
    });
  }
  const moneyPeriod = $('#money-period');
  if (moneyPeriod) {
    moneyPeriod.addEventListener('change', (event) => {
      state.moneyPeriod = event.target.value;
      renderMoney();
    });
  }
  const moneyCategory = $('#money-category');
  if (moneyCategory) {
    moneyCategory.addEventListener('change', (event) => {
      state.moneyCategory = event.target.value;
      renderMoney();
    });
  }
  const movementMaterial = $('#movement-material');
  if (movementMaterial) movementMaterial.addEventListener('change', () => refreshMovementDefaults());

  const jobPhotoInput = $('#job-photo-file');
  if (jobPhotoInput) {
    jobPhotoInput.addEventListener('change', async (event) => {
      const picked = Array.from(event.target.files || []);
      event.target.value = '';
      if (picked.length) await addJobPhotos(picked);
    });
  }

  const search = $('#client-search');
  if (search) {
    search.addEventListener('input', (event) => {
      state.clientSearch = event.target.value;
      renderClients();
    });
  }

  const quoteSearch = $('#quote-search');
  if (quoteSearch) {
    quoteSearch.addEventListener('input', (event) => {
      state.quoteSearch = event.target.value;
      renderQuotes();
    });
  }

  const jobSearch = $('#job-search');
  if (jobSearch) {
    jobSearch.addEventListener('input', (event) => {
      state.jobSearch = event.target.value;
      renderJobs();
    });
  }

  const apartmentForm = $('#apartment-form');
  if (apartmentForm) apartmentForm.addEventListener('submit', handleApartmentSubmit);

  const aptSearchBtn = $('#btn-apt-search');
  if (aptSearchBtn) {
    aptSearchBtn.addEventListener('click', () => {
      const input = $('#apt-search');
      searchApartmentsOnline(input ? input.value : '');
    });
  }

  const aptSearchInput = $('#apt-search');
  if (aptSearchInput) {
    aptSearchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        searchApartmentsOnline(aptSearchInput.value);
      }
    });
    aptSearchInput.addEventListener('input', () => {
      clearTimeout(aptSearchTimer);
      const query = aptSearchInput.value.trim();
      if (query.length >= 6) {
        aptSearchTimer = setTimeout(() => searchApartmentsOnline(query), 800);
      }
    });
  }

  ['#apt-address', '#apt-city', '#apt-postal'].forEach((sel) => {
    const el = $(sel);
    if (el) {
      el.addEventListener('input', () => {
        const verified = $('#apt-verified');
        if (verified && verified.value === '1') markApartmentManual();
      });
    }
  });
}

/* ---------- Via! ---------- */
boot();
