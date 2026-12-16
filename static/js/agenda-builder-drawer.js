(() => {
  'use strict';

  const core = window.CTAgendaCore;
  if (!core) {
    console.error('CTAgendaCore is required before loading agenda-builder-drawer.js');
    return;
  }

  let config = {
    catalogUrl: '/agenda-catalog.json',
    fallbackCatalogUrl: '/agenda-catalog.json',
    agendaBaseUrl: '/agenda/',
    presentBaseUrl: '/present/',
  };

  let catalog = null;
  let state = core.loadDraft() || core.createEmptyAgenda();
  state.items = core.orderItemsByStage(state.items || []);
  let isOpen = false;
  let expandedItems = new Set();
  let expandedSlides = new Set();
  let statusTimeout = null;
  let lastAddedUid = null;
  let pendingScrollUid = null;
  let draggingUid = null;
  let lastPointerTarget = null;

  let backdropEl = null;
  let drawerEl = null;
  let lastTriggerEl = null;

  function readBootConfig() {
    const bootEl = document.getElementById('agenda-builder-boot');
    if (bootEl) {
      config.catalogUrl = bootEl.dataset.catalogUrl || config.catalogUrl;
      config.fallbackCatalogUrl = bootEl.dataset.fallbackCatalogUrl || config.fallbackCatalogUrl;
      config.agendaBaseUrl = bootEl.dataset.agendaBaseUrl || config.agendaBaseUrl;
      config.presentBaseUrl = bootEl.dataset.presentBaseUrl || config.presentBaseUrl;
    }
  }

  async function ensureCatalog() {
    if (catalog) return catalog;
    catalog = await core.fetchCatalog(config.catalogUrl, config.fallbackCatalogUrl);
    return catalog;
  }

  function persistAndNotify() {
    core.saveDraft(state);
    window.dispatchEvent(new CustomEvent('ct:agenda-updated', { detail: { state } }));
  }

  function ensureDom() {
    if (drawerEl) return;

    backdropEl = document.createElement('div');
    backdropEl.className = 'ab-backdrop';
    backdropEl.addEventListener('click', () => close());

    drawerEl = document.createElement('aside');
    drawerEl.className = 'ab-drawer';
    drawerEl.setAttribute('role', 'dialog');
    drawerEl.setAttribute('aria-modal', 'true');
    drawerEl.setAttribute('aria-label', 'Agenda Builder');

    document.body.appendChild(backdropEl);
    document.body.appendChild(drawerEl);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) {
        close();
      }
    });
  }

  function showStatus(msg) {
    const el = drawerEl && drawerEl.querySelector('#ab-status-msg');
    if (!el) return;
    el.textContent = msg;
    if (statusTimeout) clearTimeout(statusTimeout);
    statusTimeout = setTimeout(() => {
      if (el) el.textContent = '';
    }, 2800);
  }

  function getStageItems(stageKey) {
    const norm = core.normalizeStageKey(stageKey);
    return (state.items || []).filter(it => it && it.type !== 'stage' && core.normalizeStageKey(it.stage) === norm);
  }

  function insertItemInStage(stageKey, newItem, indexInStage = null) {
    const targetStage = core.normalizeStageKey(stageKey);
    newItem.stage = targetStage;
    const buckets = new Map(core.FIXED_STAGES.map(s => [s.key, []]));
    (state.items || []).forEach((it) => {
      if (!it || it.type === 'stage') return;
      const st = core.normalizeStageKey(it.stage);
      it.stage = st;
      buckets.get(st).push(it);
    });
    const list = buckets.get(targetStage);
    const insertIdx = (indexInStage === null || indexInStage === undefined)
      ? list.length
      : Math.max(0, Math.min(list.length, Number(indexInStage) || 0));
    list.splice(insertIdx, 0, newItem);

    const rebuilt = [];
    core.FIXED_STAGES.forEach((s) => {
      buckets.get(s.key).forEach(it => rebuilt.push(it));
    });
    state.items = rebuilt;
  }

  function moveItemToStagePosition(uid, targetStageKey, targetIndexInStage) {
    const item = (state.items || []).find(i => i && i.uid === uid);
    if (!item) return;
    const oldStage = core.normalizeStageKey(item.stage);
    const oldStageItems = getStageItems(oldStage);
    const oldIdx = oldStageItems.findIndex(i => i.uid === uid);
    const destStage = core.normalizeStageKey(targetStageKey);
    let destIdx = (targetIndexInStage === null || targetIndexInStage === undefined)
      ? getStageItems(destStage).length
      : Math.max(0, Number(targetIndexInStage) || 0);

    if (oldStage === destStage && (oldIdx === destIdx || oldIdx + 1 === destIdx)) {
      return;
    }

    state.items = (state.items || []).filter(i => i && i.uid !== uid);
    if (oldStage === destStage && oldIdx !== -1 && oldIdx < destIdx) {
      destIdx = Math.max(0, destIdx - 1);
    }
    insertItemInStage(destStage, item, destIdx);
    persistAndNotify();
    render();
  }

  function moveItemByDelta(uid, delta) {
    const item = (state.items || []).find(i => i && i.uid === uid);
    if (!item) return;
    const stageKey = core.normalizeStageKey(item.stage);
    const stageItems = getStageItems(stageKey);
    const pos = stageItems.findIndex(i => i.uid === uid);
    const stageIdx = core.FIXED_STAGES.findIndex(s => s.key === stageKey);
    if (pos === -1 || stageIdx === -1) return;

    if (delta < 0) {
      if (pos > 0) {
        moveItemToStagePosition(uid, stageKey, pos - 1);
      } else if (stageIdx > 0) {
        const prevStageKey = core.FIXED_STAGES[stageIdx - 1].key;
        moveItemToStagePosition(uid, prevStageKey, getStageItems(prevStageKey).length);
      }
    } else if (delta > 0) {
      if (pos < stageItems.length - 1) {
        moveItemToStagePosition(uid, stageKey, pos + 2);
      } else if (stageIdx < core.FIXED_STAGES.length - 1) {
        const nextStageKey = core.FIXED_STAGES[stageIdx + 1].key;
        moveItemToStagePosition(uid, nextStageKey, 0);
      }
    }
  }

  function removeItemByUid(uid) {
    state.items = (state.items || []).filter(i => i && i.uid !== uid);
    if (lastAddedUid === uid) lastAddedUid = null;
    persistAndNotify();
    render();
  }

  function getDefaultInsertStage() {
    for (let i = core.FIXED_STAGES.length - 1; i >= 0; i--) {
      const k = core.FIXED_STAGES[i].key;
      if (getStageItems(k).length > 0) return k;
    }
    return 'learning';
  }

  function insertBreakAt(stageKey, insertIdx = null) {
    const normStage = core.normalizeStageKey(stageKey);
    const newBreak = {
      uid: core.nextUid(),
      type: 'break',
      stage: normStage,
      title: 'Break',
      duration: 15,
      notes: '',
      showSlide: true,
    };
    insertItemInStage(normStage, newBreak, insertIdx);
    lastAddedUid = newBreak.uid;
    pendingScrollUid = newBreak.uid;
    persistAndNotify();
    render();
    showStatus('Added 15 min break.');
  }

  function getItemTimingSummary(itemIdx, timeline) {
    let minS = Infinity;
    let maxE = -Infinity;
    timeline.rows.forEach((r) => {
      if (r.itemIdx === itemIdx && r.startMin !== undefined && r.endMin !== undefined) {
        minS = Math.min(minS, r.startMin);
        maxE = Math.max(maxE, r.endMin);
      }
    });
    if (!Number.isFinite(minS) || !Number.isFinite(maxE)) return null;
    return { startMin: minS, endMin: maxE, duration: maxE - minS };
  }

  function countActivitySlides(item) {
    const act = (catalog.activities || {})[item.slug];
    if (!act) return { enabled: 0, total: 0 };
    const excludedSteps = new Set((item.excludedSteps || []).map(String));
    const exclMap = item.excludedElements || {};
    const seen = new Set();
    let enabled = 0;
    let total = 0;

    if (act.has_agenda && act.agenda_sections) {
      act.agenda_sections.forEach((sec) => {
        if (excludedSteps.has(String(sec.number))) return;
        const { entry } = core.getActiveEntryForSection(sec, item);
        if (!entry) return;
        (entry.content_items || []).forEach((cSlug) => {
          if (seen.has(cSlug)) return;
          seen.add(cSlug);
          const cItem = (catalog.content || {})[cSlug];
          if (!cItem || !cItem.is_breakdown_eligible) return;
          const els = cItem.elements || [];
          const exclSet = new Set((exclMap[cSlug] || []).map(Number));
          total += els.length;
          enabled += els.filter((el, idx) => !exclSet.has(el.index !== undefined ? el.index : idx)).length;
        });
      });
    }
    return { enabled, total };
  }

  function renderSlidesChecklist(cItem, exclArr, slidePanelKey, onToggleChange, onBulkChange) {
    const els = cItem.elements || [];
    if (els.length === 0) return '';
    const exclSet = new Set((exclArr || []).map(Number));
    const enabledCount = els.filter((el, idx) => !exclSet.has(el.index !== undefined ? el.index : idx)).length;
    const isExpanded = expandedSlides.has(slidePanelKey);

    const rowsHtml = isExpanded ? els.map((el, idx) => {
      const elIdx = el.index !== undefined ? el.index : idx;
      const checked = !exclSet.has(elIdx);
      const label = el.title || `Slide ${idx + 1}`;
      return `
        <label class="ab-slide-toggle-item${checked ? '' : ' is-off'}">
          <input type="checkbox" class="ab-el-checkbox" data-panel-key="${core.escapeHtml(slidePanelKey)}" data-el-idx="${elIdx}" ${checked ? 'checked' : ''}>
          <span>${idx + 1}. ${core.escapeHtml(label)}</span>
        </label>
      `;
    }).join('') : '';

    return `
      <div class="ab-slides-box" data-slide-panel="${core.escapeHtml(slidePanelKey)}">
        <div class="ab-slides-head">
          <button type="button" class="ab-expand-btn ab-toggle-slides-panel" data-panel-key="${core.escapeHtml(slidePanelKey)}">
            <span>${isExpanded ? '▾' : '▸'}</span>
            <span>📽️ ${core.escapeHtml(cItem.title)} (${enabledCount}/${els.length})</span>
          </button>
          ${isExpanded ? `
            <span style="display:inline-flex; gap:0.25rem;">
              <button type="button" class="ab-btn is-xs ab-slides-all" data-panel-key="${core.escapeHtml(slidePanelKey)}">All</button>
              <button type="button" class="ab-btn is-xs ab-slides-none" data-panel-key="${core.escapeHtml(slidePanelKey)}">None</button>
            </span>
          ` : ''}
        </div>
        ${rowsHtml}
      </div>
    `;
  }

  function render() {
    if (!drawerEl || !catalog) return;
    const prevScrollEl = drawerEl.querySelector('#ab-items-list');
    const savedScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
    const t = catalog.i18n || {};
    const timeline = core.computeTimeline(state, catalog);
    const startClock = core.formatClock(timeline.startMin);
    const endClock = core.formatClock(timeline.endMin);
    const totalDurStr = core.formatHoursMinutes(timeline.totalDuration, t);

    const modulesOpts = (catalog.modules || []).map(m =>
      `<option value="${core.escapeHtml(m.slug)}">${core.escapeHtml(m.title)}${m.status ? ` (${core.escapeHtml(m.status)})` : ''}</option>`
    ).join('');

    const activityList = Object.values(catalog.activities || {}).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    const activityOpts = activityList.map(a =>
      `<option value="${core.escapeHtml(a.slug)}">${core.escapeHtml(a.title)} (${a.duration_min}–${a.duration_max}m)</option>`
    ).join('');

    const modMap = new Map((catalog.modules || []).map(m => [m.slug, m]));

    function renderItemCard(item, stageKey, stageIdx, stageCount) {
      const idx = state.items.indexOf(item);
      const isFirstOverall = (stageKey === core.FIXED_STAGES[0].key && stageIdx === 0);
      const isLastOverall = (stageKey === core.FIXED_STAGES[core.FIXED_STAGES.length - 1].key && stageIdx === stageCount - 1);
      const isRecent = item.uid === lastAddedUid;
      const recentBadge = isRecent ? `<span class="ab-recent-badge">Just added</span>` : '';
      const dragHandle = `<span class="ab-drag-handle" title="Drag to reorder" aria-hidden="true">⋮⋮</span>`;
      const moveBtns = `
        <button type="button" class="ab-icon-btn ab-move-up" data-uid="${core.escapeHtml(item.uid)}" title="Move up" ${isFirstOverall ? 'disabled' : ''}>▲</button>
        <button type="button" class="ab-icon-btn ab-move-down" data-uid="${core.escapeHtml(item.uid)}" title="Move down" ${isLastOverall ? 'disabled' : ''}>▼</button>
        <button type="button" class="ab-icon-btn is-remove ab-remove-item" data-uid="${core.escapeHtml(item.uid)}" title="Remove">✕</button>
      `;
      const cardAttrs = `draggable="true" data-item-uid="${core.escapeHtml(item.uid)}" data-item-idx="${idx}" data-stage-key="${core.escapeHtml(stageKey)}" data-stage-idx="${stageIdx}"`;
      const recentClass = isRecent ? ' is-recently-added' : '';

      if (item.type === 'break') {
        const timing = getItemTimingSummary(idx, timeline);
        const clockTag = timing ? `${core.formatClock(timing.startMin)}–${core.formatClock(timing.endMin)}` : '';
        return `
          <div class="ab-item-card is-break${recentClass}" ${cardAttrs}>
            <div class="ab-item-head">
              <div class="ab-item-head-main">
                ${dragHandle}
                <span class="ab-item-clock">${core.escapeHtml(clockTag)}</span>
                <span class="ab-item-title">☕ Break</span>
                ${recentBadge}
              </div>
              <div class="ab-item-actions">${moveBtns}</div>
            </div>
            <div class="ab-field-row">
              <input type="text" class="ab-inline-input ab-break-title-input" data-idx="${idx}" style="flex:1; min-width:120px;" value="${core.escapeHtml(item.title)}" placeholder="Break label">
              <label style="display:inline-flex; align-items:center; gap:0.25rem;">
                <input type="number" class="ab-num-input ab-break-dur-input" data-idx="${idx}" min="0" max="600" value="${item.duration}">
                <span>mins</span>
              </label>
            </div>
            <input type="text" class="ab-inline-input ab-break-notes-input" data-idx="${idx}" value="${core.escapeHtml(item.notes || '')}" placeholder="Optional note (e.g. Tea & coffee available)">
            <label class="ab-field-row" style="cursor:pointer;">
              <input type="checkbox" class="ab-break-slide-toggle" data-idx="${idx}" ${item.showSlide !== false ? 'checked' : ''}>
              <span>Include break slide in timed deck</span>
            </label>
          </div>
        `;
      }

      if (item.type === 'custom') {
        const timing = getItemTimingSummary(idx, timeline);
        const clockTag = timing ? `${core.formatClock(timing.startMin)}–${core.formatClock(timing.endMin)}` : '';
        return `
          <div class="ab-item-card is-custom${recentClass}" ${cardAttrs}>
            <div class="ab-item-head">
              <div class="ab-item-head-main">
                ${dragHandle}
                <span class="ab-item-clock">${core.escapeHtml(clockTag)}</span>
                <span class="ab-item-title">📌 Custom Item</span>
                ${recentBadge}
              </div>
              <div class="ab-item-actions">${moveBtns}</div>
            </div>
            <div class="ab-field-row">
              <input type="text" class="ab-inline-input ab-custom-title-input" data-idx="${idx}" style="flex:1; min-width:120px;" value="${core.escapeHtml(item.title)}" placeholder="Item title">
              <label style="display:inline-flex; align-items:center; gap:0.25rem;">
                <input type="number" class="ab-num-input ab-custom-dur-input" data-idx="${idx}" min="0" max="600" value="${item.duration}">
                <span>mins</span>
              </label>
            </div>
            <textarea class="ab-inline-textarea ab-custom-desc-input" data-idx="${idx}" placeholder="Description (optional)">${core.escapeHtml(item.description || '')}</textarea>
            <input type="text" class="ab-inline-input ab-custom-notes-input" data-idx="${idx}" value="${core.escapeHtml(item.notes || '')}" placeholder="Facilitator notes (optional)">
            <label class="ab-field-row" style="cursor:pointer;">
              <input type="checkbox" class="ab-custom-slide-toggle" data-idx="${idx}" ${item.showSlide ? 'checked' : ''}>
              <span>Include title slide in timed deck</span>
            </label>
          </div>
        `;
      }

      if (item.type === 'content') {
        const cItem = (catalog.content || {})[item.slug];
        const timing = getItemTimingSummary(idx, timeline);
        const clockTag = timing ? `${core.formatClock(timing.startMin)}–${core.formatClock(timing.endMin)}` : '';
        const panelKey = `${item.uid}::${item.slug}`;
        const slidesHtml = cItem && cItem.is_breakdown_eligible
          ? renderSlidesChecklist(cItem, item.excludedElements || [], panelKey)
          : '';
        return `
          <div class="ab-item-card is-content${recentClass}" ${cardAttrs}>
            <div class="ab-item-head">
              <div class="ab-item-head-main">
                ${dragHandle}
                <span class="ab-item-clock">${core.escapeHtml(clockTag)}</span>
                <span class="ab-item-title">📑 ${core.escapeHtml(cItem ? cItem.title : item.slug)}</span>
                ${recentBadge}
              </div>
              <div class="ab-item-actions">${moveBtns}</div>
            </div>
            <div class="ab-field-row">
              <label style="display:inline-flex; align-items:center; gap:0.25rem;">
                <span>Duration:</span>
                <input type="number" class="ab-num-input ab-content-dur-input" data-idx="${idx}" min="0" max="600" value="${item.duration}">
                <span>mins</span>
              </label>
            </div>
            ${slidesHtml}
          </div>
        `;
      }

      if (item.type === 'activity') {
        const act = (catalog.activities || {})[item.slug];
        if (!act) {
          return `
            <div class="ab-item-card${recentClass}" ${cardAttrs}>
              <div class="ab-item-head">
                <div class="ab-item-head-main">
                  ${dragHandle}
                  <span class="ab-item-title">Missing activity: ${core.escapeHtml(item.slug)}</span>
                  ${recentBadge}
                </div>
                <div class="ab-item-actions">${moveBtns}</div>
              </div>
            </div>
          `;
        }

        const timing = getItemTimingSummary(idx, timeline);
        const clockTag = timing ? `${core.formatClock(timing.startMin)}–${core.formatClock(timing.endMin)}` : '';
        const durTag = timing ? core.formatHoursMinutes(timing.duration, t) : '';
        const slideCounts = countActivitySlides(item);
        const isExpanded = expandedItems.has(item.uid);

        // If this activity came from a module choice step, allow switching between module alternatives
        let altSelectorHtml = '';
        if (item.moduleSlug && item.stepId) {
          const mod = modMap.get(item.moduleSlug);
          if (mod) {
            let foundStep = null;
            (mod.stages || []).forEach((st) => {
              (st.steps || []).forEach((s) => {
                if (s.step_id === item.stepId) foundStep = s;
              });
            });
            if (foundStep && foundStep.is_choice && foundStep.activities.length > 1) {
              const opts = foundStep.activities.map((aSlug) => {
                const altAct = (catalog.activities || {})[aSlug];
                return `<option value="${core.escapeHtml(aSlug)}" ${aSlug === item.slug ? 'selected' : ''}>${core.escapeHtml(altAct ? altAct.title : aSlug)}</option>`;
              }).join('');
              altSelectorHtml = `
                <div class="ab-field-row">
                  <span>Module choice:</span>
                  <select class="ab-select ab-alt-activity-select" data-idx="${idx}">${opts}</select>
                </div>
              `;
            }
          }
        }

        let stepsHtml = '';
        if (isExpanded) {
          const excludedSteps = new Set((item.excludedSteps || []).map(String));
          if (act.has_agenda && act.agenda_sections && act.agenda_sections.length > 0) {
            const stepBoxes = act.agenda_sections.map((sec) => {
              const stepKey = String(sec.number);
              const isIncluded = !excludedSteps.has(stepKey);
              const { entry, optionIdx } = core.getActiveEntryForSection(sec, item);
              if (!entry) return '';
              const stepDur = core.getStepDuration(item, stepKey, core.getDefaultStepDuration(entry));
              const rowMatch = timeline.rows.find(r => r.itemIdx === idx && r.stepKey === stepKey);
              const stepClock = rowMatch ? `${core.formatClock(rowMatch.startMin)}–${core.formatClock(rowMatch.endMin)}` : '';

              const choiceSelectHtml = sec.is_choice ? `
                <select class="ab-select ab-step-option-select" data-idx="${idx}" data-step-key="${core.escapeHtml(stepKey)}">
                  ${(sec.entries || []).map((opt, oIdx) => `
                    <option value="${oIdx}" ${oIdx === optionIdx ? 'selected' : ''}>Option ${core.LETTERS[oIdx] || (oIdx + 1)}: ${core.escapeHtml(opt.title)} (${core.formatDuration(opt.min_time, opt.max_time, t)})</option>
                  `).join('')}
                </select>
              ` : '';

              const cPanelsHtml = isIncluded ? (entry.content_items || []).map((cSlug) => {
                const cItem = (catalog.content || {})[cSlug];
                if (!cItem || !cItem.is_breakdown_eligible) return '';
                const panelKey = `${item.uid}::${stepKey}::${cSlug}`;
                const exclArr = (item.excludedElements && item.excludedElements[cSlug]) || [];
                return renderSlidesChecklist(cItem, exclArr, panelKey);
              }).join('') : '';

              return `
                <div class="ab-step-box${isIncluded ? '' : ' is-excluded'}">
                  <div class="ab-step-top">
                    <label class="ab-step-check-label">
                      <input type="checkbox" class="ab-step-include-toggle" data-idx="${idx}" data-step-key="${core.escapeHtml(stepKey)}" ${isIncluded ? 'checked' : ''}>
                      <span>${sec.number}. ${core.escapeHtml(entry.title)}</span>
                    </label>
                    <div class="ab-step-timing-wrap">
                      ${stepClock ? `<span>${core.escapeHtml(stepClock)}</span>` : ''}
                      <input type="number" class="ab-num-input ab-step-dur-input" data-idx="${idx}" data-step-key="${core.escapeHtml(stepKey)}" min="0" max="600" value="${stepDur}" ${isIncluded ? '' : 'disabled'}>
                      <span>m</span>
                    </div>
                  </div>
                  ${choiceSelectHtml}
                  ${cPanelsHtml}
                </div>
              `;
            }).join('');
            stepsHtml = `<div class="ab-steps-list">${stepBoxes}</div>`;
          } else {
            const stepDur = core.getStepDuration(item, '0', core.getDefaultActivityDuration(act));
            stepsHtml = `
              <div class="ab-steps-list">
                <div class="ab-step-box">
                  <div class="ab-step-top">
                    <span style="font-size:0.8rem; font-weight:600;">Activity duration</span>
                    <div class="ab-step-timing-wrap">
                      <input type="number" class="ab-num-input ab-step-dur-input" data-idx="${idx}" data-step-key="0" min="0" max="600" value="${stepDur}">
                      <span>m</span>
                    </div>
                  </div>
                </div>
              </div>
            `;
          }
        }

        const slidesBadge = slideCounts.total > 0 ? ` · 📽️ ${slideCounts.enabled}/${slideCounts.total}` : '';
        return `
          <div class="ab-item-card${recentClass}" ${cardAttrs}>
            <div class="ab-item-head">
              <div class="ab-item-head-main">
                ${dragHandle}
                ${clockTag ? `<span class="ab-item-clock">${core.escapeHtml(clockTag)}</span>` : ''}
                <span class="ab-item-title">${core.escapeHtml(act.title)}</span>
                <span style="font-size:0.75rem; color:var(--color-slate);">(${core.escapeHtml(durTag)}${core.escapeHtml(slidesBadge)})</span>
                ${recentBadge}
              </div>
              <div class="ab-item-actions">${moveBtns}</div>
            </div>
            ${altSelectorHtml}
            <button type="button" class="ab-expand-btn ab-toggle-activity-steps" data-uid="${core.escapeHtml(item.uid)}">
              <span>${isExpanded ? '▾' : '▸'}</span>
              <span>${isExpanded ? 'Hide steps & slides' : 'Edit timings, options & slides'}</span>
            </button>
            ${stepsHtml}
          </div>
        `;
      }

      return '';
    }

    const stagesHtml = core.FIXED_STAGES.map((stageDef) => {
      const stageItems = getStageItems(stageDef.key);
      const summary = timeline.stageSummaries && timeline.stageSummaries[stageDef.key];
      const stageMetaHtml = (summary && summary.itemCount > 0)
        ? `<span class="ab-stage-timing-pill">${core.escapeHtml(core.formatClock(summary.startMin))}–${core.escapeHtml(core.formatClock(summary.endMin))} · ${core.escapeHtml(core.formatHoursMinutes(summary.duration, t))}</span>`
        : `<span class="ab-stage-empty-pill">Empty</span>`;

      let stageBodyHtml = '';
      if (stageItems.length === 0) {
        stageBodyHtml = `
          <div class="ab-stage-empty-drop" data-stage-key="${core.escapeHtml(stageDef.key)}" data-insert-idx="0">
            Drop items here or add activities above
          </div>
        `;
      } else {
        const leadingGap = `<div class="ab-gap-zone is-drop-only" data-stage-key="${core.escapeHtml(stageDef.key)}" data-insert-idx="0"></div>`;
        const rowsHtml = stageItems.map((item, k) => {
          const cardHtml = renderItemCard(item, stageDef.key, k, stageItems.length);
          const gapHtml = `
            <div class="ab-gap-zone" data-stage-key="${core.escapeHtml(stageDef.key)}" data-insert-idx="${k + 1}">
              <button type="button" class="ab-inline-break-btn" data-stage-key="${core.escapeHtml(stageDef.key)}" data-insert-idx="${k + 1}" title="Insert a break here">
                ☕ + Add break
              </button>
            </div>
          `;
          return `${cardHtml}${gapHtml}`;
        }).join('');
        stageBodyHtml = `${leadingGap}${rowsHtml}`;
      }

      return `
        <section class="ab-stage-container" data-stage-key="${core.escapeHtml(stageDef.key)}">
          <div class="ab-stage-header">
            <span class="ab-stage-heading">${stageDef.number}. ${core.escapeHtml(stageDef.icon)} ${core.escapeHtml(stageDef.title)}</span>
            ${stageMetaHtml}
          </div>
          <div class="ab-stage-body" data-stage-key="${core.escapeHtml(stageDef.key)}">
            ${stageBodyHtml}
          </div>
        </section>
      `;
    }).join('');

    drawerEl.innerHTML = `
      <div class="ab-header">
        <div class="ab-header-top">
          <h2 class="ab-brand-title">🧰 Agenda Builder</h2>
          <button type="button" class="ab-close-btn" id="ab-btn-close" aria-label="Close Agenda Builder">&times;</button>
        </div>
        <div class="ab-meta-row">
          <input type="text" class="ab-title-input" id="ab-session-title" value="${core.escapeHtml(state.title)}" placeholder="Workshop Agenda Title" aria-label="Workshop Agenda Title">
          <div class="ab-start-group">
            <label for="ab-start-time" class="ab-start-label">Start</label>
            <input type="time" class="ab-time-input" id="ab-start-time" value="${core.escapeHtml(state.startTime)}">
            <button type="button" class="ab-btn is-xs" id="ab-btn-start-zero" title="Elapsed 00:00">00:00</button>
          </div>
        </div>
        <div class="ab-summary-bar">
          <span class="ab-summary-pill">⏱️ ${core.escapeHtml(startClock)}–${core.escapeHtml(endClock)} · ${core.escapeHtml(totalDurStr)}</span>
          <span class="ab-summary-meta">🧩 ${timeline.activityCount} ${timeline.activityCount === 1 ? 'activity' : 'activities'} · 📽️ ${timeline.totalEnabledSlides} slides</span>
        </div>
      </div>

      <div class="ab-toolbar">
        <div class="ab-picker-row">
          <select class="ab-select" id="ab-module-select" aria-label="Select module">
            <option value="">Choose a module…</option>
            ${modulesOpts}
          </select>
          <button type="button" class="ab-btn primary is-xs" id="ab-btn-load-module">Load Module</button>
        </div>
        <div class="ab-picker-row">
          <select class="ab-select" id="ab-activity-select" aria-label="Select activity">
            <option value="">Add an activity…</option>
            ${activityOpts}
          </select>
          <button type="button" class="ab-btn is-xs" id="ab-btn-add-activity">+ Add</button>
        </div>
        <div class="ab-quick-add-row">
          <button type="button" class="ab-btn is-xs" id="ab-btn-add-break">☕ + Break</button>
          <button type="button" class="ab-btn is-xs" id="ab-btn-add-custom">📌 + Custom Item</button>
        </div>
      </div>

      <div class="ab-items-scroll" id="ab-items-list">
        ${stagesHtml}
      </div>

      <div class="ab-footer">
        <div class="ab-footer-options">
          <label>
            <span>Deck:</span>
            <select class="ab-select" id="ab-slide-mode" style="padding:0.18rem 0.35rem; font-size:0.76rem;">
              <option value="linear" ${state.slideMode !== '2d' ? 'selected' : ''}>Linear</option>
              <option value="2d" ${state.slideMode === '2d' ? 'selected' : ''}>2D Grid</option>
            </select>
          </label>
          <label>
            <input type="checkbox" id="ab-include-dividers" ${state.includeDividers !== false ? 'checked' : ''}>
            <span>Activity divider slides</span>
          </label>
          <label>
            <input type="checkbox" id="ab-show-breakdown" ${state.showBreakdown ? 'checked' : ''}>
            <span>Slide breakdown in print</span>
          </label>
        </div>
        <div class="ab-footer-actions">
          <button type="button" class="ab-btn primary" id="ab-btn-open-agenda">📋 Full Timed Agenda</button>
          <button type="button" class="ab-btn accent" id="ab-btn-launch-slides">📽️ Timed Slides ↗</button>
          <button type="button" class="ab-btn" id="ab-btn-copy-link">🔗 Permalink</button>
          <button type="button" class="ab-btn danger" id="ab-btn-clear">Clear</button>
        </div>
        <div id="ab-status-msg" class="ab-status-msg" role="status" aria-live="polite"></div>
      </div>
    `;

    bindDrawerEvents();

    const nextScrollEl = drawerEl.querySelector('#ab-items-list');
    if (pendingScrollUid) {
      const scrollUid = pendingScrollUid;
      pendingScrollUid = null;
      const targetEl = drawerEl.querySelector(`[data-item-uid="${CSS.escape(scrollUid)}"]`);
      if (targetEl) {
        requestAnimationFrame(() => {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
    } else if (nextScrollEl && savedScrollTop > 0) {
      nextScrollEl.scrollTop = savedScrollTop;
    }
  }

  function clearDropHighlights() {
    if (!drawerEl) return;
    drawerEl.querySelectorAll('.is-drag-over, .is-drop-before, .is-drop-after').forEach((el) => {
      el.classList.remove('is-drag-over', 'is-drop-before', 'is-drop-after');
    });
  }

  function bindDrawerEvents() {
    drawerEl.querySelector('#ab-btn-close').addEventListener('click', close);

    const titleInput = drawerEl.querySelector('#ab-session-title');
    titleInput.addEventListener('input', () => {
      state.title = titleInput.value;
      persistAndNotify();
    });

    const startInput = drawerEl.querySelector('#ab-start-time');
    startInput.addEventListener('change', () => {
      state.startTime = startInput.value || '09:30';
      persistAndNotify();
      render();
    });

    drawerEl.querySelector('#ab-btn-start-zero').addEventListener('click', () => {
      state.startTime = '00:00';
      persistAndNotify();
      render();
    });

    drawerEl.querySelector('#ab-btn-load-module').addEventListener('click', () => {
      const sel = drawerEl.querySelector('#ab-module-select');
      const slug = sel ? sel.value : '';
      if (!slug) return;
      loadModule(slug);
    });

    drawerEl.querySelector('#ab-btn-add-activity').addEventListener('click', () => {
      const sel = drawerEl.querySelector('#ab-activity-select');
      const slug = sel ? sel.value : '';
      if (!slug) return;
      addActivity(slug);
    });

    drawerEl.querySelector('#ab-btn-add-break').addEventListener('click', () => {
      insertBreakAt(getDefaultInsertStage(), null);
    });

    drawerEl.querySelector('#ab-btn-add-custom').addEventListener('click', () => {
      const targetStage = getDefaultInsertStage();
      const newCustom = {
        uid: core.nextUid(),
        type: 'custom',
        stage: targetStage,
        title: 'Custom Session Item',
        duration: 15,
        description: '',
        notes: '',
        showSlide: false,
      };
      insertItemInStage(targetStage, newCustom, null);
      lastAddedUid = newCustom.uid;
      pendingScrollUid = newCustom.uid;
      persistAndNotify();
      render();
      showStatus('Added custom item to agenda.');
    });

    drawerEl.querySelectorAll('.ab-inline-break-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stageKey = btn.dataset.stageKey || 'learning';
        const insertIdx = parseInt(btn.dataset.insertIdx, 10);
        insertBreakAt(stageKey, Number.isFinite(insertIdx) ? insertIdx : null);
      });
    });

    drawerEl.querySelectorAll('.ab-move-up').forEach((btn) => {
      btn.addEventListener('click', () => moveItemByDelta(btn.dataset.uid, -1));
    });
    drawerEl.querySelectorAll('.ab-move-down').forEach((btn) => {
      btn.addEventListener('click', () => moveItemByDelta(btn.dataset.uid, 1));
    });
    drawerEl.querySelectorAll('.ab-remove-item').forEach((btn) => {
      btn.addEventListener('click', () => removeItemByUid(btn.dataset.uid));
    });

    // Drag and drop reordering within and across fixed stages
    const scrollContainer = drawerEl.querySelector('#ab-items-list');
    if (scrollContainer) {
      scrollContainer.addEventListener('pointerdown', (e) => {
        lastPointerTarget = e.target;
      });
      scrollContainer.addEventListener('mousedown', (e) => {
        lastPointerTarget = e.target;
      });
    }

    drawerEl.querySelectorAll('.ab-item-card[draggable="true"]').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        if (lastPointerTarget && lastPointerTarget.closest('input, textarea, select, button, label, a')) {
          e.preventDefault();
          return;
        }
        draggingUid = card.dataset.itemUid || null;
        if (!draggingUid) {
          e.preventDefault();
          return;
        }
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', draggingUid);
        }
        card.classList.add('is-dragging');
        drawerEl.classList.add('is-dragging-item');
      });

      card.addEventListener('dragend', () => {
        draggingUid = null;
        lastPointerTarget = null;
        card.classList.remove('is-dragging');
        drawerEl.classList.remove('is-dragging-item');
        clearDropHighlights();
      });

      card.addEventListener('dragover', (e) => {
        if (!draggingUid || card.dataset.itemUid === draggingUid) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        const rect = card.getBoundingClientRect();
        const isBefore = e.clientY < rect.top + rect.height / 2;
        clearDropHighlights();
        card.classList.add(isBefore ? 'is-drop-before' : 'is-drop-after');
      });

      card.addEventListener('dragleave', (e) => {
        if (e.relatedTarget && card.contains(e.relatedTarget)) return;
        card.classList.remove('is-drop-before', 'is-drop-after');
      });

      card.addEventListener('drop', (e) => {
        if (!draggingUid || card.dataset.itemUid === draggingUid) return;
        e.preventDefault();
        e.stopPropagation();
        const rect = card.getBoundingClientRect();
        const isBefore = e.clientY < rect.top + rect.height / 2;
        const targetStage = card.dataset.stageKey || 'learning';
        const cardStageIdx = parseInt(card.dataset.stageIdx, 10) || 0;
        const insertIdx = isBefore ? cardStageIdx : cardStageIdx + 1;
        const uid = draggingUid;
        draggingUid = null;
        drawerEl.classList.remove('is-dragging-item');
        clearDropHighlights();
        moveItemToStagePosition(uid, targetStage, insertIdx);
      });
    });

    drawerEl.querySelectorAll('.ab-gap-zone, .ab-stage-empty-drop').forEach((zone) => {
      zone.addEventListener('dragover', (e) => {
        if (!draggingUid) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        clearDropHighlights();
        zone.classList.add('is-drag-over');
      });

      zone.addEventListener('dragleave', (e) => {
        if (e.relatedTarget && zone.contains(e.relatedTarget)) return;
        zone.classList.remove('is-drag-over');
      });

      zone.addEventListener('drop', (e) => {
        if (!draggingUid) return;
        e.preventDefault();
        e.stopPropagation();
        const targetStage = zone.dataset.stageKey || 'learning';
        const insertIdx = parseInt(zone.dataset.insertIdx, 10);
        const uid = draggingUid;
        draggingUid = null;
        drawerEl.classList.remove('is-dragging-item');
        clearDropHighlights();
        moveItemToStagePosition(uid, targetStage, Number.isFinite(insertIdx) ? insertIdx : null);
      });
    });

    drawerEl.querySelectorAll('.ab-stage-container').forEach((container) => {
      container.addEventListener('dragover', (e) => {
        if (!draggingUid) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      });

      container.addEventListener('drop', (e) => {
        if (!draggingUid) return;
        e.preventDefault();
        const targetStage = container.dataset.stageKey || 'learning';
        const uid = draggingUid;
        draggingUid = null;
        drawerEl.classList.remove('is-dragging-item');
        clearDropHighlights();
        moveItemToStagePosition(uid, targetStage, getStageItems(targetStage).length);
      });
    });

    // Break inputs
    drawerEl.querySelectorAll('.ab-break-title-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = state.items[parseInt(inp.dataset.idx, 10)];
        if (item) { item.title = inp.value; persistAndNotify(); }
      });
    });
    drawerEl.querySelectorAll('.ab-break-dur-input').forEach((inp) => {
      inp.addEventListener('change', () => {
        const item = state.items[parseInt(inp.dataset.idx, 10)];
        if (item) { item.duration = Math.max(0, parseInt(inp.value, 10) || 0); persistAndNotify(); render(); }
      });
    });
    drawerEl.querySelectorAll('.ab-break-notes-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = state.items[parseInt(inp.dataset.idx, 10)];
        if (item) { item.notes = inp.value; persistAndNotify(); }
      });
    });
    drawerEl.querySelectorAll('.ab-break-slide-toggle').forEach((cb) => {
      cb.addEventListener('change', () => {
        const item = state.items[parseInt(cb.dataset.idx, 10)];
        if (item) { item.showSlide = cb.checked; persistAndNotify(); }
      });
    });

    // Custom inputs
    drawerEl.querySelectorAll('.ab-custom-title-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = state.items[parseInt(inp.dataset.idx, 10)];
        if (item) { item.title = inp.value; persistAndNotify(); }
      });
    });
    drawerEl.querySelectorAll('.ab-custom-dur-input').forEach((inp) => {
      inp.addEventListener('change', () => {
        const item = state.items[parseInt(inp.dataset.idx, 10)];
        if (item) { item.duration = Math.max(0, parseInt(inp.value, 10) || 0); persistAndNotify(); render(); }
      });
    });
    drawerEl.querySelectorAll('.ab-custom-desc-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = state.items[parseInt(inp.dataset.idx, 10)];
        if (item) { item.description = inp.value; persistAndNotify(); }
      });
    });
    drawerEl.querySelectorAll('.ab-custom-notes-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = state.items[parseInt(inp.dataset.idx, 10)];
        if (item) { item.notes = inp.value; persistAndNotify(); }
      });
    });
    drawerEl.querySelectorAll('.ab-custom-slide-toggle').forEach((cb) => {
      cb.addEventListener('change', () => {
        const item = state.items[parseInt(cb.dataset.idx, 10)];
        if (item) { item.showSlide = cb.checked; persistAndNotify(); }
      });
    });

    // Content duration
    drawerEl.querySelectorAll('.ab-content-dur-input').forEach((inp) => {
      inp.addEventListener('change', () => {
        const item = state.items[parseInt(inp.dataset.idx, 10)];
        if (item) { item.duration = Math.max(0, parseInt(inp.value, 10) || 0); persistAndNotify(); render(); }
      });
    });

    // Activity expand & option/step controls
    drawerEl.querySelectorAll('.ab-toggle-activity-steps').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.uid;
        if (expandedItems.has(uid)) expandedItems.delete(uid);
        else expandedItems.add(uid);
        render();
      });
    });

    drawerEl.querySelectorAll('.ab-alt-activity-select').forEach((sel) => {
      sel.addEventListener('change', () => {
        const item = state.items[parseInt(sel.dataset.idx, 10)];
        if (!item) return;
        item.slug = sel.value;
        item.choices = {};
        item.durations = {};
        item.excludedSteps = [];
        item.excludedElements = {};
        persistAndNotify();
        render();
      });
    });

    drawerEl.querySelectorAll('.ab-step-include-toggle').forEach((cb) => {
      cb.addEventListener('change', () => {
        const item = state.items[parseInt(cb.dataset.idx, 10)];
        const stepKey = cb.dataset.stepKey;
        if (!item) return;
        const set = new Set((item.excludedSteps || []).map(String));
        if (cb.checked) set.delete(stepKey);
        else set.add(stepKey);
        item.excludedSteps = Array.from(set);
        persistAndNotify();
        render();
      });
    });

    drawerEl.querySelectorAll('.ab-step-option-select').forEach((sel) => {
      sel.addEventListener('change', () => {
        const item = state.items[parseInt(sel.dataset.idx, 10)];
        const stepKey = sel.dataset.stepKey;
        if (!item) return;
        item.choices = item.choices || {};
        item.choices[stepKey] = parseInt(sel.value, 10) || 0;
        if (item.durations) delete item.durations[stepKey];
        persistAndNotify();
        render();
      });
    });

    drawerEl.querySelectorAll('.ab-step-dur-input').forEach((inp) => {
      inp.addEventListener('change', () => {
        const item = state.items[parseInt(inp.dataset.idx, 10)];
        const stepKey = inp.dataset.stepKey;
        if (!item) return;
        item.durations = item.durations || {};
        item.durations[stepKey] = Math.max(0, parseInt(inp.value, 10) || 0);
        persistAndNotify();
        render();
      });
    });

    // Slide breakdown toggles inside drawer
    function findTargetForPanel(panelKey) {
      const parts = panelKey.split('::');
      const uid = parts[0];
      const item = state.items.find(i => i.uid === uid);
      if (!item) return null;
      if (item.type === 'content') {
        const cItem = (catalog.content || {})[item.slug];
        return {
          cItem,
          getArr: () => item.excludedElements || [],
          setArr: (arr) => { item.excludedElements = arr; },
        };
      }
      if (item.type === 'activity') {
        const cSlug = parts[2];
        const cItem = (catalog.content || {})[cSlug];
        return {
          cItem,
          getArr: () => (item.excludedElements && item.excludedElements[cSlug]) || [],
          setArr: (arr) => {
            item.excludedElements = item.excludedElements || {};
            if (arr.length > 0) item.excludedElements[cSlug] = arr;
            else delete item.excludedElements[cSlug];
          },
        };
      }
      return null;
    }

    drawerEl.querySelectorAll('.ab-toggle-slides-panel').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.panelKey;
        if (expandedSlides.has(k)) expandedSlides.delete(k);
        else expandedSlides.add(k);
        render();
      });
    });

    drawerEl.querySelectorAll('.ab-el-checkbox').forEach((cb) => {
      cb.addEventListener('change', () => {
        const target = findTargetForPanel(cb.dataset.panelKey);
        if (!target) return;
        const elIdx = parseInt(cb.dataset.elIdx, 10);
        const set = new Set(target.getArr().map(Number));
        if (cb.checked) set.delete(elIdx);
        else set.add(elIdx);
        target.setArr(Array.from(set).sort((a, b) => a - b));
        persistAndNotify();
        render();
      });
    });

    drawerEl.querySelectorAll('.ab-slides-all').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = findTargetForPanel(btn.dataset.panelKey);
        if (!target) return;
        target.setArr([]);
        persistAndNotify();
        render();
      });
    });

    drawerEl.querySelectorAll('.ab-slides-none').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = findTargetForPanel(btn.dataset.panelKey);
        if (!target || !target.cItem) return;
        const allIdx = (target.cItem.elements || []).map((el, i) => (el.index !== undefined ? el.index : i));
        target.setArr(allIdx);
        persistAndNotify();
        render();
      });
    });

    // Footer options & outputs
    drawerEl.querySelector('#ab-slide-mode').addEventListener('change', (e) => {
      state.slideMode = e.target.value === '2d' ? '2d' : 'linear';
      persistAndNotify();
    });

    drawerEl.querySelector('#ab-include-dividers').addEventListener('change', (e) => {
      state.includeDividers = e.target.checked;
      persistAndNotify();
    });

    drawerEl.querySelector('#ab-show-breakdown').addEventListener('change', (e) => {
      state.showBreakdown = e.target.checked;
      persistAndNotify();
    });

    drawerEl.querySelector('#ab-btn-open-agenda').addEventListener('click', async () => {
      const encoded = await core.encodeAgenda(state);
      const url = core.buildEncodedTargetUrl(config.agendaBaseUrl, encoded);
      window.location.href = url;
    });

    drawerEl.querySelector('#ab-btn-launch-slides').addEventListener('click', async () => {
      const encoded = await core.encodeAgenda(state);
      const url = core.buildEncodedTargetUrl(config.presentBaseUrl, encoded);
      window.open(url, '_blank', 'noopener');
    });

    drawerEl.querySelector('#ab-btn-copy-link').addEventListener('click', async () => {
      const encoded = await core.encodeAgenda(state);
      const url = core.buildEncodedTargetUrl(config.agendaBaseUrl, encoded, window.location.origin);
      const fullUrl = new URL(url, window.location.origin).toString();
      try {
        await navigator.clipboard.writeText(fullUrl);
        showStatus('Agenda permalink copied to clipboard!');
      } catch (e) {
        showStatus(fullUrl);
      }
    });

    drawerEl.querySelector('#ab-btn-clear').addEventListener('click', () => {
      state = core.createEmptyAgenda();
      expandedItems.clear();
      expandedSlides.clear();
      lastAddedUid = null;
      pendingScrollUid = null;
      core.clearDraft();
      window.dispatchEvent(new CustomEvent('ct:agenda-updated', { detail: { state } }));
      render();
    });
  }

  async function open(triggerEl) {
    readBootConfig();
    lastTriggerEl = triggerEl || document.activeElement;
    ensureDom();
    backdropEl.classList.add('is-open');
    drawerEl.classList.add('is-open');
    document.documentElement.classList.add('ab-drawer-open');
    document.body.classList.add('ab-drawer-open');
    isOpen = true;
    drawerEl.innerHTML = `<div class="ab-header"><div class="ab-header-top"><h2 class="ab-brand-title">🧰 Agenda Builder</h2><button type="button" class="ab-close-btn" id="ab-loading-close">&times;</button></div></div><div class="ab-items-scroll"><div class="ab-empty-state">Loading toolkit catalog…</div></div>`;
    const closeBtn = drawerEl.querySelector('#ab-loading-close');
    if (closeBtn) closeBtn.addEventListener('click', close);

    try {
      await ensureCatalog();
      render();
      const focusTarget = drawerEl.querySelector('#ab-btn-close');
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    } catch (err) {
      drawerEl.querySelector('.ab-items-scroll').innerHTML = `<div class="ab-empty-state" style="color:#9c0018;">Failed to load agenda catalog: ${core.escapeHtml(err.message)}</div>`;
    }
  }

  function close() {
    if (!drawerEl) return;
    isOpen = false;
    backdropEl.classList.remove('is-open');
    drawerEl.classList.remove('is-open');
    document.documentElement.classList.remove('ab-drawer-open');
    document.body.classList.remove('ab-drawer-open');
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
      lastTriggerEl = null;
    }
  }

  async function loadModule(slug, triggerEl) {
    readBootConfig();
    await ensureCatalog();
    state = core.buildAgendaFromModule(catalog, slug);
    expandedItems.clear();
    expandedSlides.clear();
    lastAddedUid = null;
    pendingScrollUid = null;
    persistAndNotify();
    await open(triggerEl);
    showStatus('Module loaded into Agenda Builder.');
  }

  async function addActivity(slug, stageKeyOrTrigger, maybeTriggerEl) {
    const stageKeyArg = (typeof stageKeyOrTrigger === 'string') ? stageKeyOrTrigger : '';
    const triggerEl = (typeof stageKeyOrTrigger === 'string') ? maybeTriggerEl : stageKeyOrTrigger;
    readBootConfig();
    await ensureCatalog();
    const act = (catalog.activities || {})[slug];
    if (!act) return;
    const targetStage = stageKeyArg
      ? core.normalizeStageKey(stageKeyArg)
      : core.inferActivityStage(catalog, act.slug);
    const stageDef = core.FIXED_STAGES.find(s => s.key === targetStage);
    const newItem = {
      uid: core.nextUid(),
      type: 'activity',
      stage: targetStage,
      slug: act.slug,
      moduleSlug: '',
      stepId: '',
      choices: {},
      durations: {},
      excludedSteps: [],
      excludedElements: {},
    };
    if (state.items.length === 0) {
      state.title = act.title || state.title;
    }
    insertItemInStage(targetStage, newItem, null);
    lastAddedUid = newItem.uid;
    pendingScrollUid = newItem.uid;
    expandedItems.add(newItem.uid);
    persistAndNotify();
    await open(triggerEl);
    showStatus(`Added "${act.title}" to ${stageDef ? stageDef.title : targetStage}.`);
  }

  async function addContent(slug, triggerEl) {
    readBootConfig();
    await ensureCatalog();
    const cItem = (catalog.content || {})[slug];
    if (!cItem) return;
    const count = (cItem.elements || []).length;
    const targetStage = getDefaultInsertStage();
    const newItem = {
      uid: core.nextUid(),
      type: 'content',
      stage: targetStage,
      slug: cItem.slug,
      duration: Math.max(5, count * 3 || 15),
      excludedElements: [],
    };
    if (state.items.length === 0) {
      state.title = cItem.title || state.title;
    }
    insertItemInStage(targetStage, newItem, null);
    lastAddedUid = newItem.uid;
    pendingScrollUid = newItem.uid;
    expandedSlides.add(`${newItem.uid}::${cItem.slug}`);
    persistAndNotify();
    await open(triggerEl);
    showStatus(`Added "${cItem.title}" to agenda.`);
  }

  async function loadStateAndOpen(nextState, triggerEl) {
    readBootConfig();
    await ensureCatalog();
    if (nextState && typeof nextState === 'object') {
      state = JSON.parse(JSON.stringify(nextState));
      state.items = core.orderItemsByStage(state.items || []);
      lastAddedUid = null;
      pendingScrollUid = null;
      persistAndNotify();
    }
    await open(triggerEl);
  }

  window.CTAgendaDrawer = {
    open,
    close,
    loadModule,
    addActivity,
    addContent,
    loadStateAndOpen,
    getState: () => state,
  };
})();
