(() => {
  'use strict';

  document.addEventListener('DOMContentLoaded', async () => {
    const core = window.CTAgendaCore;
    const scriptEl = document.getElementById('agenda-page-script');
    const docEl = document.getElementById('agenda-document');
    const emptyPickerEl = document.getElementById('agenda-empty-picker');
    const controlsBar = document.getElementById('agenda-controls-bar');

    if (!core || !scriptEl || !docEl) return;

    const catalogUrl = scriptEl.dataset.catalogUrl || '/agenda-catalog.json';
    const fallbackCatalogUrl = scriptEl.dataset.fallbackCatalogUrl || '/agenda-catalog.json';

    const startInput = document.getElementById('ap-start-time');
    const btnStartZero = document.getElementById('btn-ap-start-zero');
    const lengthRange = document.getElementById('ap-length-range');
    const lengthInput = document.getElementById('ap-length-input');
    const lengthHint = document.getElementById('ap-length-range-hint');
    const customBadge = document.getElementById('ap-custom-badge');
    const btnResetTimes = document.getElementById('btn-ap-reset-times');
    const toggleBreakdown = document.getElementById('ap-toggle-breakdown');
    const btnEditBuilder = document.getElementById('btn-ap-edit-builder');
    const btnCopyLink = document.getElementById('btn-ap-copy-link');
    const copyStatus = document.getElementById('ap-copy-status');
    const btnLaunchSlides = document.getElementById('btn-ap-launch-slides');
    const btnPrint = document.getElementById('btn-ap-print');

    let catalog;
    try {
      catalog = await core.fetchCatalog(catalogUrl, fallbackCatalogUrl);
    } catch (err) {
      docEl.innerHTML = `<p style="color:#9c0018;">Could not load agenda catalog: ${core.escapeHtml(err.message)}</p>`;
      return;
    }

    const t = catalog.i18n || {};
    let state = null;
    let hasCustomDurations = false;
    let urlSyncTimer = null;

    async function hydrateInitialState() {
      const url = new URL(window.location.href);
      const token = core.readEncodedParamFromLocation(window.location);
      if (token) {
        const decoded = await core.decodeAgenda(token);
        if (decoded) {
          return decoded;
        }
      }

      const modSlug = url.searchParams.get('module');
      if (modSlug) {
        const built = core.buildAgendaFromModule(catalog, modSlug);
        if (url.searchParams.get('start')) built.startTime = url.searchParams.get('start');
        return built;
      }

      const actSlug = url.searchParams.get('activity');
      if (actSlug) {
        const built = core.buildAgendaFromActivity(catalog, actSlug);
        if (url.searchParams.get('start')) built.startTime = url.searchParams.get('start');
        if (url.searchParams.get('bd') === '1') built.showBreakdown = true;
        return built;
      }

      const contentSlug = url.searchParams.get('content');
      if (contentSlug) {
        return core.buildAgendaFromContent(catalog, contentSlug);
      }

      const draft = core.loadDraft();
      if (draft && draft.items && draft.items.length > 0) {
        return draft;
      }

      return core.createEmptyAgenda();
    }

    state = await hydrateInitialState();

    function collectScalableSteps() {
      const refs = [];
      core.orderItemsByStage(state.items || []).forEach((item) => {
        if (!item) return;
        if (item.type === 'activity') {
          const act = (catalog.activities || {})[item.slug];
          if (!act) return;
          const excl = new Set((item.excludedSteps || []).map(String));
          if (act.has_agenda && act.agenda_sections && act.agenda_sections.length > 0) {
            act.agenda_sections.forEach((sec) => {
              const stepKey = String(sec.number);
              if (excl.has(stepKey)) return;
              const { entry } = core.getActiveEntryForSection(sec, item);
              if (!entry) return;
              refs.push({
                item,
                stepKey,
                min_time: entry.min_time || 0,
                max_time: entry.max_time || entry.min_time || 0,
              });
            });
          } else if (!excl.has('0')) {
            refs.push({
              item,
              stepKey: '0',
              min_time: act.duration_min || 15,
              max_time: act.duration_max || act.duration_min || 15,
            });
          }
        } else if (item.type === 'content' || item.type === 'break' || item.type === 'custom') {
          const d = Math.max(0, Math.round(Number(item.duration) || 0));
          refs.push({
            item,
            stepKey: item.type,
            min_time: d,
            max_time: d,
          });
        }
      });
      return refs;
    }

    function syncControlsAndLinks(timeline) {
      if (startInput) startInput.value = state.startTime || '09:30';
      if (toggleBreakdown) toggleBreakdown.checked = Boolean(state.showBreakdown);

      const refs = collectScalableSteps();
      const rangeMin = refs.reduce((a, r) => a + r.min_time, 0);
      const rangeMax = refs.reduce((a, r) => a + r.max_time, 0);
      const total = timeline.totalDuration;

      if (lengthHint) {
        lengthHint.textContent = refs.length > 0
          ? `(${core.formatTotalDuration(rangeMin, rangeMax, t)})`
          : '';
      }
      if (lengthRange) {
        const sMin = Math.max(5, Math.min(rangeMin || 15, total || 15));
        const sMax = Math.max(sMin + 30, Math.max(rangeMax || 60, total || 60, 120));
        lengthRange.min = String(sMin);
        lengthRange.max = String(sMax);
        lengthRange.value = String(total);
        lengthRange.disabled = refs.length === 0;
      }
      if (lengthInput) {
        lengthInput.value = String(total);
        lengthInput.disabled = refs.length === 0;
      }
      if (customBadge) customBadge.hidden = !hasCustomDurations;
      if (btnResetTimes) btnResetTimes.hidden = !hasCustomDurations;

      if (btnLaunchSlides) {
        const hasSlides = timeline.slideSequence && timeline.slideSequence.length > 0;
        btnLaunchSlides.classList.toggle('is-disabled', !hasSlides);
        if (!hasSlides) {
          btnLaunchSlides.setAttribute('aria-disabled', 'true');
          btnLaunchSlides.href = '#';
        } else {
          btnLaunchSlides.removeAttribute('aria-disabled');
        }
      }
    }

    async function syncPermalinkAndSlides() {
      if (!state || !state.items || state.items.length === 0) return;
      core.saveDraft(state);
      const encoded = await core.encodeAgenda(state);
      const agendaUrl = core.buildEncodedTargetUrl(window.location.pathname, encoded, window.location.origin);
      window.history.replaceState(null, '', agendaUrl);
      if (btnLaunchSlides && !btnLaunchSlides.classList.contains('is-disabled')) {
        btnLaunchSlides.href = core.buildEncodedTargetUrl(catalog.present_base_url || '/present/', encoded);
      }
    }

    function scheduleSync() {
      if (urlSyncTimer) clearTimeout(urlSyncTimer);
      urlSyncTimer = setTimeout(() => { syncPermalinkAndSlides(); }, 120);
    }

    function renderEmptyPicker() {
      if (!emptyPickerEl) return;
      const modCards = (catalog.modules || []).map(m => `
        <button type="button" class="agenda-pick-card" data-pick-module="${core.escapeHtml(m.slug)}">
          <strong>${core.escapeHtml(m.title)}</strong>
          <span>${core.escapeHtml(m.description || '')}</span>
        </button>
      `).join('');

      const actCards = Object.values(catalog.activities || {}).sort((a, b) => (a.title || '').localeCompare(b.title || '')).map(a => `
        <button type="button" class="agenda-pick-card is-act" data-pick-activity="${core.escapeHtml(a.slug)}">
          <strong>${core.escapeHtml(a.title)}</strong>
          <span>⏱️ ${a.duration_min}–${a.duration_max} mins</span>
        </button>
      `).join('');

      emptyPickerEl.innerHTML = `
        <div class="agenda-empty-hero">
          <h2>🧰 Build or Open a Timed Workshop Agenda</h2>
          <p>Start from any toolkit module or individual activity below, or open the floating Agenda Builder to combine stages, activities, breaks, and toggle specific slides.</p>
          <button type="button" class="action-btn primary" id="btn-empty-open-builder">🧰 Open Agenda Builder</button>
        </div>
        ${modCards ? `<h3 class="agenda-pick-heading">Modules</h3><div class="agenda-pick-grid">${modCards}</div>` : ''}
        ${actCards ? `<h3 class="agenda-pick-heading">Activities</h3><div class="agenda-pick-grid">${actCards}</div>` : ''}
      `;

      emptyPickerEl.querySelector('#btn-empty-open-builder').addEventListener('click', () => {
        if (window.CTAgendaBoot && typeof window.CTAgendaBoot.openBuilder === 'function') {
          window.CTAgendaBoot.openBuilder();
        }
      });

      emptyPickerEl.querySelectorAll('[data-pick-module]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state = core.buildAgendaFromModule(catalog, btn.dataset.pickModule);
          hasCustomDurations = false;
          render();
          syncPermalinkAndSlides();
        });
      });

      emptyPickerEl.querySelectorAll('[data-pick-activity]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state = core.buildAgendaFromActivity(catalog, btn.dataset.pickActivity);
          hasCustomDurations = false;
          render();
          syncPermalinkAndSlides();
        });
      });
    }

    function updateTimingsInPlace() {
      const timeline = core.computeTimeline(state, catalog);
      syncControlsAndLinks(timeline);

      const headerTimingEl = document.getElementById('pa-header-timing');
      const totalClockEl = document.getElementById('pa-total-clock');
      const totalMinsEl = document.getElementById('pa-total-mins');
      const startClock = core.formatClock(timeline.startMin);
      const endClock = core.formatClock(timeline.endMin);
      const durLabel = core.formatHoursMinutes(timeline.totalDuration, t);

      if (headerTimingEl) headerTimingEl.textContent = `⏱️ ${startClock}–${endClock} (${durLabel})`;
      if (totalClockEl) totalClockEl.textContent = `${startClock}–${endClock}`;
      if (totalMinsEl) totalMinsEl.textContent = `(${durLabel})`;

      timeline.rows.forEach((row) => {
        if (row.type === 'activity_header') {
          const el = docEl.querySelector(`tr.pa-activity-banner-row`);
          // Re-check all header rows safely by querying matching item
        }
        if (row.stepKey || row.type === 'break' || row.type === 'custom' || row.type === 'content') {
          const selector = row.stepKey
            ? `tr.pa-step-row[data-pa-uid="${CSS.escape(row.uid)}"][data-pa-step-key="${CSS.escape(row.stepKey)}"]`
            : `tr.pa-step-row[data-pa-uid="${CSS.escape(row.uid)}"]`;
          const tr = docEl.querySelector(selector);
          if (tr) {
            const rangeEl = tr.querySelector('.pa-time-range');
            const printEl = tr.querySelector('.pa-time-dur-print');
            const inputEl = tr.querySelector('.pa-step-min-input');
            if (rangeEl) rangeEl.textContent = `${core.formatClock(row.startMin)}–${core.formatClock(row.endMin)}`;
            if (printEl) printEl.textContent = `(${core.formatDuration(row.duration, row.duration, t)})`;
            if (inputEl && document.activeElement !== inputEl) {
              inputEl.value = String(row.duration);
            }
          }
        }
      });

      // Keep multi-activity banner clock ranges in sync cleanly
      const headerRows = timeline.rows.filter(r => r.type === 'activity_header' && r.stepCount > 0);
      const bannerEls = docEl.querySelectorAll('tr.pa-activity-banner-row');
      if (headerRows.length === bannerEls.length) {
        headerRows.forEach((r, i) => {
          const rangeEl = bannerEls[i].querySelector('.pa-time-range');
          const subEl = bannerEls[i].querySelector('.pa-act-dur-sub');
          if (rangeEl) rangeEl.textContent = `${core.formatClock(r.startMin)}–${core.formatClock(r.endMin)}`;
          if (subEl) subEl.textContent = `(${core.formatHoursMinutes(r.duration, t)})`;
        });
      }
    }

    function render() {
      const hasItems = Boolean(state && state.items && state.items.length > 0);
      if (controlsBar) controlsBar.hidden = !hasItems;
      if (emptyPickerEl) emptyPickerEl.hidden = hasItems;
      docEl.hidden = !hasItems;

      if (!hasItems) {
        renderEmptyPicker();
        return;
      }

      const timeline = core.computeTimeline(state, catalog);
      syncControlsAndLinks(timeline);
      docEl.innerHTML = core.renderFacilitatorAgendaHtml(timeline, state, catalog);

      docEl.querySelectorAll('.pa-step-min-input').forEach((input) => {
        input.addEventListener('input', () => {
          const uid = input.dataset.itemUid;
          const stepKey = input.dataset.stepKey;
          const item = (state.items || []).find(i => i.uid === uid);
          if (!item) return;
          const val = Math.max(0, parseInt(input.value, 10) || 0);
          if (item.type === 'activity') {
            item.durations = item.durations || {};
            item.durations[stepKey] = val;
          } else {
            item.duration = val;
          }
          hasCustomDurations = true;
          updateTimingsInPlace();
          scheduleSync();
        });
      });

      syncPermalinkAndSlides();
    }

    if (startInput) {
      startInput.addEventListener('change', () => {
        state.startTime = startInput.value || '09:30';
        updateTimingsInPlace();
        syncPermalinkAndSlides();
      });
    }

    if (btnStartZero) {
      btnStartZero.addEventListener('click', () => {
        state.startTime = '00:00';
        if (startInput) startInput.value = '00:00';
        updateTimingsInPlace();
        syncPermalinkAndSlides();
      });
    }

    function applyTargetLength(newLen) {
      const refs = collectScalableSteps();
      if (refs.length === 0) return;
      const alloc = core.allocateRoundedDurations(refs, newLen);
      refs.forEach((ref, i) => {
        const dur = alloc[i];
        if (ref.item.type === 'activity') {
          ref.item.durations = ref.item.durations || {};
          ref.item.durations[ref.stepKey] = dur;
        } else {
          ref.item.duration = dur;
        }
      });
      hasCustomDurations = false;
      updateTimingsInPlace();
      scheduleSync();
    }

    if (lengthRange) {
      lengthRange.addEventListener('input', () => {
        const val = Math.max(1, parseInt(lengthRange.value, 10) || 1);
        if (lengthInput) lengthInput.value = String(val);
        applyTargetLength(val);
      });
    }

    if (lengthInput) {
      lengthInput.addEventListener('change', () => {
        const val = Math.max(1, parseInt(lengthInput.value, 10) || 1);
        applyTargetLength(val);
      });
    }

    if (btnResetTimes) {
      btnResetTimes.addEventListener('click', () => {
        (state.items || []).forEach((item) => {
          if (item.type === 'activity') {
            item.durations = {};
          }
        });
        hasCustomDurations = false;
        render();
      });
    }

    if (toggleBreakdown) {
      toggleBreakdown.addEventListener('change', () => {
        state.showBreakdown = toggleBreakdown.checked;
        render();
      });
    }

    if (btnEditBuilder) {
      btnEditBuilder.addEventListener('click', async () => {
        if (window.CTAgendaBoot && typeof window.CTAgendaBoot.openWithState === 'function') {
          await window.CTAgendaBoot.openWithState(state, btnEditBuilder);
        }
      });
    }

    if (btnCopyLink) {
      btnCopyLink.addEventListener('click', async () => {
        const encoded = await core.encodeAgenda(state);
        const rel = core.buildEncodedTargetUrl(window.location.pathname, encoded, window.location.origin);
        const full = new URL(rel, window.location.origin).toString();
        try {
          await navigator.clipboard.writeText(full);
          if (copyStatus) copyStatus.textContent = t.permalink_copied || 'Permalink copied!';
        } catch (e) {
          if (copyStatus) copyStatus.textContent = full;
        }
        setTimeout(() => { if (copyStatus) copyStatus.textContent = ''; }, 3000);
      });
    }

    if (btnPrint) {
      btnPrint.addEventListener('click', () => {
        let styleEl = document.getElementById('activity-print-agenda-page');
        if (!styleEl) {
          styleEl = document.createElement('style');
          styleEl.id = 'activity-print-agenda-page';
          styleEl.textContent = '@page { size: A4 portrait; margin: 12mm 13mm; }';
          document.head.appendChild(styleEl);
        }
        document.body.setAttribute('data-activity-print-mode', 'print-agenda');
        window.print();
      });
    }

    window.addEventListener('afterprint', () => {
      document.body.removeAttribute('data-activity-print-mode');
    });

    // Live-sync when edited inside the floating Agenda Builder drawer
    window.addEventListener('ct:agenda-updated', (e) => {
      if (e && e.detail && e.detail.state) {
        state = JSON.parse(JSON.stringify(e.detail.state));
        hasCustomDurations = false;
        render();
      }
    });

    render();
  });
})();
