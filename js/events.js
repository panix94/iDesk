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
    showView(nav.getAttribute('data-nav'));
    return;
  }

  const closeBtn = event.target.closest('[data-close]');
  if (closeBtn) {
    closeModal(closeBtn.closest('.modal-backdrop'));
    return;
  }

  const actionEl = event.target.closest('[data-action]');
  if (actionEl) {
    event.preventDefault();
    setQuickMenu(false);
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
    if (calDay.getAttribute('data-cal-mode') === 'day') state.calendarMode = 'day';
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
}

async function onDocumentChange(event) {
  if (event.target.id === 'quote-client') {
    fillApartmentSelect($('#quote-apartment'), event.target.value, '');
  }
  if (event.target.id === 'job-client') {
    fillApartmentSelect($('#job-apartment'), event.target.value, '');
  }

  if (event.target.closest('#quote-lines')) recalcQuoteTotals();

  /* Scelte del menu del telefono dalle Impostazioni */
  if (event.target.matches && event.target.matches('[data-menu-bar]')) {
    const checked = $$('[data-menu-bar]').filter((c) => c.checked).map((c) => c.getAttribute('data-menu-bar'));
    if (checked.length > MENU_BAR_MAX) {
      event.target.checked = false;
      toast('Al massimo ' + MENU_BAR_MAX + ' voci tue in barra: Impostazioni c’è sempre.', 'error');
      return;
    }
    if (checked.length < 1) {
      event.target.checked = true;
      toast('Almeno una voce deve restare nella barra.', 'error');
      return;
    }
    state.menuSettings.bar = MENU_ITEMS.map((i) => i.name).filter((n) => checked.includes(n));
    saveMenuSettings(state.menuSettings);
    renderBottomMenu();
    markActiveNav(state.view);
    const countEl = $('#menu-bar-count');
    if (countEl) countEl.textContent = state.menuSettings.bar.length + ' di ' + MENU_BAR_MAX + ' voci tue in barra + Impostazioni sempre presente';
    toast('Menu aggiornato.', 'success');
    return;
  }
  if (event.target.id === 'menu-quick-toggle') {
    state.menuSettings.quick = event.target.checked;
    saveMenuSettings(state.menuSettings);
    renderBottomMenu();
    if (!state.menuSettings.quick) setQuickMenu(false);
    toast(state.menuSettings.quick ? 'Pulsante “+” mostrato.' : 'Pulsante “+” nascosto.', 'success');
    return;
  }

  const select = event.target.closest('[data-job-status]');
  if (!select) return;

  const id = select.getAttribute('data-id');
  select.disabled = true;

  try {
    await Store.updateJobStatus(id, select.value);
    renderAll();
    toast('Avanzamento aggiornato.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    select.disabled = false;
  }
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

function setMoreSheet(open) {
  const sheet = $('#more-sheet');
  const handle = $('#more-handle');
  if (!sheet || !handle) return;
  sheet.hidden = !open;
  handle.classList.toggle('open', open);
  handle.setAttribute('aria-expanded', String(open));
  handle.setAttribute('aria-label', open ? 'Chiudi le altre voci del menu' : 'Apri le altre voci del menu');
}

function setQuickMenu(open) {
  const menu = $('#quick-menu');
  const fab = $('#quick-fab');
  if (!menu || !fab) return;
  menu.hidden = !open;
  fab.classList.toggle('open', open);
  fab.setAttribute('aria-expanded', String(open));
}

function bindMoreAndQuick() {
  const handle = $('#more-handle');
  const fab = $('#quick-fab');
  const sheet = $('#more-sheet');
  const nav = $('.bottomnav');
  if (handle && sheet) {
    handle.addEventListener('click', () => {
      const open = sheet.hidden;
      if (open) setQuickMenu(false);
      setMoreSheet(open);
    });
  }
  if (fab) {
    fab.addEventListener('click', () => {
      const menu = $('#quick-menu');
      const open = menu && menu.hidden;
      if (open) setMoreSheet(false);
      setQuickMenu(open);
    });
  }
  /* Tocco fuori dal pannello: chiudi le azioni rapide */
  document.addEventListener('click', (event) => {
    const menu = $('#quick-menu');
    if (menu && !menu.hidden && !(event.target.closest && event.target.closest('.quick-wrap'))) {
      setQuickMenu(false);
    }
  });
  const grab = $('.sheet-grab');
  if (grab) grab.addEventListener('click', () => setMoreSheet(false));

  /* Tirare su la barra (anche partendo da una voce) apre la tendina;
     tirare giù sulla tendina o sulla barra la chiude. */
  let touchStartY = null;
  [nav, sheet].forEach((el) => {
    if (!el) return;
    el.addEventListener('touchstart', (event) => {
      touchStartY = event.touches[0].clientY;
    }, { passive: true });
    el.addEventListener('touchmove', (event) => {
      if (touchStartY !== null && Math.abs(event.touches[0].clientY - touchStartY) > 10) {
        event.preventDefault();
      }
    }, { passive: false });
    el.addEventListener('touchend', (event) => {
      if (touchStartY === null) return;
      const dy = event.changedTouches[0].clientY - touchStartY;
      touchStartY = null;
      if (dy < -40) { lastBarSwipeAt = Date.now(); setMoreSheet(true); }
      else if (dy > 40) { lastBarSwipeAt = Date.now(); setMoreSheet(false); }
    }, { passive: true });
    el.addEventListener('touchcancel', () => { touchStartY = null; });
  });
}

/* ---------- Tasto indietro del telefono/browser ----------
   Una sola "sentinella" nella cronologia del browser (pushState):
   a ogni indietro il sistema ferma qui dentro, noi chiudiamo il modulo
   aperto oppure torniamo alla schermata precedente, poi rimettiamo la
   sentinella. Solo nel Riepilogo (schermata principale, niente moduli
   aperti) l'indietro esce davvero dall'app.
   Dopo aver salvato un modulo, indietro NON lo riapre: i moduli non
   stanno nella pila delle schermate (navHistory), quindi si torna
   soltanto alla schermata precedente. */
let exitingByBack = false;

function armBackSentinel() {
  try { history.pushState({ ideskBack: true }, '', location.href); } catch (err) { /* file://: niente storia da intercettare */ }
}

function handleBackButton() {
  if (exitingByBack) return;
  const appEl = $('#app');
  const inApp = appEl && !appEl.hidden;

  /* 1) Modulo aperto: chiudilo (come "Annulla"), resta dov'eri */
  const openModals = $$('.modal-backdrop').filter((m) => !m.hidden);
  if (openModals.length) {
    const top = openModals[openModals.length - 1];
    if (top.id !== 'confirm-modal') closeModal(top);
    armBackSentinel();
    return;
  }
  if (!inApp) { exitingByBack = true; history.back(); return; }

  /* 2) Schermata precedente della pila (o una riserva sensata) */
  let prev = state.navHistory.length ? state.navHistory.pop() : '';
  if (!prev && state.view === 'client-detail') prev = 'clients';
  if (!prev && state.view !== 'dashboard') prev = 'dashboard';
  if (prev && prev !== state.view) {
    handlingBackNavigation = true;
    try { showView(prev); } finally { handlingBackNavigation = false; }
    armBackSentinel();
    return;
  }

  /* 3) Riepilogo senza nulla sotto: esci davvero */
  exitingByBack = true;
  history.back();
}

function bindBackButton() {
  armBackSentinel();
  window.addEventListener('popstate', handleBackButton);
}

function bindEvents() {
  document.addEventListener('click', pressRipple, true);
  bindMoreAndQuick();
  bindBackButton();
  document.addEventListener('click', onDocumentClick);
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
  $('#btn-local').addEventListener('click', () => enterLocal(true));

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
