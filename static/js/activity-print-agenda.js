(() => {
  'use strict';

  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  function parseStartTime(str) {
    if (!str || typeof str !== 'string') return 0;
    const match = str.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return 0;
    const h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
      return 0;
    }
    return h * 60 + m;
  }

  function formatClock(totalMins) {
    const mins = Math.round(Number(totalMins) || 0);
    const wrapped = ((mins % 1440) + 1440) % 1440;
    const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
    const mm = String(wrapped % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function clampNum(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function allocateRoundedDurations(steps, targetTotal) {
    if (!Array.isArray(steps) || steps.length === 0) return [];
    const target = Math.max(0, Math.round(Number(targetTotal) || 0));
    if (steps.length === 1) return [target];

    const bounds = steps.map((s) => {
      const minT = Math.max(0, Math.round(Number(s && s.min_time) || 0));
      const maxRaw = (s && s.max_time != null) ? Number(s.max_time) : minT;
      const maxT = Math.max(minT, Math.round(Number.isFinite(maxRaw) ? maxRaw : minT));
      return { min: minT, max: maxT };
    });

    const minTotal = bounds.reduce((acc, b) => acc + b.min, 0);
    const maxTotal = bounds.reduce((acc, b) => acc + b.max, 0);
    const insideRange = target >= minTotal && target <= maxTotal;

    if (insideRange && minTotal === maxTotal) {
      return bounds.map(b => b.min);
    }

    const raw = bounds.map((b) => {
      if (insideRange && maxTotal > minTotal) {
        const t = (target - minTotal) / (maxTotal - minTotal);
        return b.min + t * (b.max - b.min);
      }
      if (target < minTotal && minTotal > 0) {
        return (b.min / minTotal) * target;
      }
      if (maxTotal > 0) {
        return (b.max / maxTotal) * target;
      }
      return target / bounds.length;
    });

    // Prefer 5-minute increments when target is a multiple of 5 and bounds allow it cleanly
    if (target % 5 === 0) {
      const bounds5 = bounds.map((b) => {
        const low5 = insideRange ? Math.ceil(b.min / 5) * 5 : 0;
        const high5 = insideRange ? Math.floor(b.max / 5) * 5 : Infinity;
        return { low: low5, high: high5 };
      });
      const allValid5 = bounds5.every(b => b.low <= b.high);
      const sumLow5 = bounds5.reduce((acc, b) => acc + b.low, 0);
      const sumHigh5 = bounds5.reduce((acc, b) => (Number.isFinite(b.high) && Number.isFinite(acc)) ? acc + b.high : Infinity, 0);

      if (allValid5 && target >= sumLow5 && target <= sumHigh5) {
        const alloc5 = raw.map((r, i) => clampNum(Math.round(r / 5) * 5, bounds5[i].low, bounds5[i].high));
        let diff = target - alloc5.reduce((acc, v) => acc + v, 0);

        while (diff > 0) {
          let bestIdx = -1;
          let bestScore = -Infinity;
          for (let i = 0; i < alloc5.length; i++) {
            if (alloc5[i] + 5 <= bounds5[i].high) {
              const score = raw[i] - alloc5[i];
              if (score > bestScore) {
                bestScore = score;
                bestIdx = i;
              }
            }
          }
          if (bestIdx === -1) break;
          alloc5[bestIdx] += 5;
          diff -= 5;
        }

        while (diff < 0) {
          let bestIdx = -1;
          let bestScore = -Infinity;
          for (let i = 0; i < alloc5.length; i++) {
            if (alloc5[i] - 5 >= bounds5[i].low) {
              const score = alloc5[i] - raw[i];
              if (score > bestScore) {
                bestScore = score;
                bestIdx = i;
              }
            }
          }
          if (bestIdx === -1) break;
          alloc5[bestIdx] -= 5;
          diff += 5;
        }

        if (diff === 0) {
          return alloc5;
        }
      }
    }

    // Fallback: 1-minute largest-remainder allocation summing exactly to target
    const low1 = bounds.map(b => (insideRange ? b.min : 0));
    const high1 = bounds.map(b => (insideRange ? b.max : Infinity));
    const alloc1 = raw.map((r, i) => clampNum(Math.floor(r), low1[i], high1[i]));
    let rem = target - alloc1.reduce((acc, v) => acc + v, 0);

    while (rem > 0) {
      let bestIdx = -1;
      let bestScore = -Infinity;
      for (let i = 0; i < alloc1.length; i++) {
        if (alloc1[i] + 1 <= high1[i]) {
          const score = raw[i] - alloc1[i];
          if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
      }
      if (bestIdx === -1) break;
      alloc1[bestIdx] += 1;
      rem -= 1;
    }

    while (rem < 0) {
      let bestIdx = -1;
      let bestScore = -Infinity;
      for (let i = 0; i < alloc1.length; i++) {
        if (alloc1[i] - 1 >= low1[i]) {
          const score = alloc1[i] - raw[i];
          if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
      }
      if (bestIdx === -1) break;
      alloc1[bestIdx] -= 1;
      rem += 1;
    }

    return alloc1;
  }

  const mathExports = { parseStartTime, formatClock, allocateRoundedDurations };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = mathExports;
  }
  if (typeof window === 'undefined') {
    return;
  }
  window.__ctPrintAgendaMath = mathExports;

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function sanitizeUrl(url) {
    if (!url) return '';
    const trimmed = String(url).trim();
    if (/^(?:https?:|\/|\.\/|\.\.\/|#)/i.test(trimmed)) {
      return trimmed;
    }
    return '';
  }

  function formatDurationLabel(mins, t) {
    const val = Math.max(0, Math.round(Number(mins) || 0));
    const singular = t.min_singular || 'min';
    const plural = t.min_plural || 'mins';
    return `${val} ${val === 1 ? singular : plural}`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const dataEl = document.getElementById('activity-print-agenda-data');
    if (!dataEl) return;

    let payload;
    try {
      payload = JSON.parse(dataEl.textContent);
    } catch (err) {
      console.error('Failed to parse activity-print-agenda-data JSON:', err);
      return;
    }

    const act = payload.activity || {};
    const t = payload.i18n || {};

    const tabStandard = document.getElementById('tab-activity-page');
    const tabAgenda = document.getElementById('tab-activity-print-agenda');
    const standardView = document.getElementById('activity-standard-view');
    const agendaView = document.getElementById('activity-print-agenda-view');
    const docEl = document.getElementById('pa-document');

    const startInput = document.getElementById('pa-start-time');
    const btnStartZero = document.getElementById('btn-pa-start-zero');
    const lengthRange = document.getElementById('pa-length-range');
    const lengthNumber = document.getElementById('pa-length-input');
    const rangeHintEl = document.getElementById('pa-length-range-hint');
    const customBadgeEl = document.getElementById('pa-custom-badge');
    const btnResetTimes = document.getElementById('btn-pa-reset-times');
    const breakdownToggle = document.getElementById('pa-toggle-breakdown');
    const choicesBarEl = document.getElementById('pa-choices-bar');
    const btnCopyLink = document.getElementById('btn-pa-copy-link');
    const copyStatusEl = document.getElementById('pa-copy-status');
    const btnPrint = document.getElementById('btn-pa-print');

    // State
    let activeView = 'standard'; // 'standard' | 'agenda'
    let startTimeStr = '00:00';
    let targetLength = null;
    let customDurations = null; // null or array of per-step ints
    let showBreakdown = false;
    const selectedChoices = Object.create(null); // sectionNum -> optionIndex

    function readChoicesFromStandardDom() {
      if (!act.has_agenda || !Array.isArray(act.agenda_sections)) return;
      act.agenda_sections.forEach((sec) => {
        if (!sec.is_choice) return;
        const checked = document.querySelector(`.agenda-option-radio[name="agenda-section-${sec.number}"]:checked`);
        selectedChoices[sec.number] = checked ? (parseInt(checked.value, 10) || 0) : (selectedChoices[sec.number] || 0);
      });
    }

    function applyChoiceToStandardDom(secNum, optIdx) {
      const radio = document.querySelector(`.agenda-option-radio[name="agenda-section-${secNum}"][value="${optIdx}"]`);
      if (radio && !radio.checked) {
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    function getActiveSteps() {
      if (act.has_agenda && Array.isArray(act.agenda_sections) && act.agenda_sections.length > 0) {
        return act.agenda_sections.map((sec) => {
          const entries = sec.entries || [];
          const idx = sec.is_choice ? clampNum(selectedChoices[sec.number] || 0, 0, Math.max(0, entries.length - 1)) : 0;
          const entry = entries[idx] || entries[0];
          const letter = LETTERS[idx] || String(idx + 1);
          return {
            section: sec.number,
            isChoice: sec.is_choice,
            optionIndex: idx,
            optionLetter: letter,
            min_time: entry ? (entry.min_time || 0) : 0,
            max_time: entry ? (entry.max_time || 0) : 0,
            entry
          };
        });
      }
      return [{
        section: 1,
        isChoice: false,
        optionIndex: 0,
        optionLetter: 'A',
        min_time: act.duration_min || 15,
        max_time: act.duration_max || act.duration_min || 30,
        entry: null
      }];
    }

    function getRangeBounds(steps) {
      const minTotal = steps.reduce((acc, s) => acc + Math.max(0, Number(s.min_time) || 0), 0);
      const maxTotal = steps.reduce((acc, s) => acc + Math.max(Number(s.min_time) || 0, Number(s.max_time) || 0), 0);
      return { minTotal, maxTotal };
    }

    function getDefaultTargetLength(steps) {
      const { minTotal, maxTotal } = getRangeBounds(steps);
      if (minTotal === maxTotal) return minTotal;
      const mid = Math.round(((minTotal + maxTotal) / 2) / 5) * 5;
      return clampNum(mid, minTotal, maxTotal);
    }

    function getEffectiveDurations(steps) {
      if (Array.isArray(customDurations) && customDurations.length === steps.length) {
        return customDurations.map(v => Math.max(0, Math.round(Number(v) || 0)));
      }
      const { minTotal, maxTotal } = getRangeBounds(steps);
      const len = targetLength != null ? targetLength : getDefaultTargetLength(steps);
      targetLength = len;
      if (!Number.isFinite(len) || (minTotal === 0 && maxTotal === 0)) {
        return steps.map(() => 0);
      }
      return allocateRoundedDurations(steps, len);
    }

    function buildPermalink() {
      const url = new URL(window.location.href);
      url.hash = '';
      ['view', 'start', 'length', 'times', 'breakdown', 'choices'].forEach(k => url.searchParams.delete(k));

      if (activeView === 'agenda') {
        url.searchParams.set('view', 'agenda');
        if (startTimeStr && startTimeStr !== '00:00') {
          url.searchParams.set('start', startTimeStr);
        }
        const steps = getActiveSteps();
        const durations = getEffectiveDurations(steps);
        const total = durations.reduce((a, b) => a + b, 0);
        url.searchParams.set('length', String(total));

        if (Array.isArray(customDurations) && customDurations.length === steps.length) {
          url.searchParams.set('times', durations.join(','));
        }
        if (showBreakdown) {
          url.searchParams.set('breakdown', '1');
        }
        if (act.has_agenda && Array.isArray(act.agenda_sections)) {
          const choicePairs = act.agenda_sections
            .filter(s => s.is_choice)
            .map(s => `${s.number}:${selectedChoices[s.number] || 0}`);
          if (choicePairs.length > 0) {
            url.searchParams.set('choices', choicePairs.join(','));
          }
        }
      }
      return url.toString();
    }

    function syncUrl() {
      if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', buildPermalink());
      }
    }

    function syncControlsUI(steps, durations) {
      const { minTotal, maxTotal } = getRangeBounds(steps);
      const total = durations.reduce((a, b) => a + b, 0);
      const isCustom = Array.isArray(customDurations) && customDurations.length === steps.length;

      if (startInput && startInput.value !== startTimeStr) {
        startInput.value = startTimeStr;
      }

      const sliderMin = Math.min(minTotal, total);
      const sliderMax = Math.max(maxTotal, total, sliderMin + 5);

      if (lengthRange) {
        lengthRange.min = String(sliderMin);
        lengthRange.max = String(sliderMax);
        lengthRange.step = (minTotal % 5 === 0 && maxTotal % 5 === 0) ? '5' : '1';
        lengthRange.value = String(total);
      }
      if (lengthNumber && document.activeElement !== lengthNumber) {
        lengthNumber.value = String(total);
      }
      if (rangeHintEl) {
        rangeHintEl.textContent = minTotal === maxTotal
          ? `(${formatDurationLabel(minTotal, t)})`
          : `(${t.range_label || 'Range'}: ${minTotal}–${maxTotal} ${t.min_plural || 'mins'})`;
      }
      if (customBadgeEl) {
        customBadgeEl.hidden = !isCustom;
      }
      if (btnResetTimes) {
        btnResetTimes.hidden = !isCustom;
      }
      if (breakdownToggle) {
        breakdownToggle.checked = Boolean(showBreakdown);
      }
    }

    function renderChoicesBar() {
      if (!choicesBarEl) return;
      if (!act.has_agenda || !Array.isArray(act.agenda_sections)) {
        choicesBarEl.hidden = true;
        choicesBarEl.innerHTML = '';
        return;
      }
      const choiceSecs = act.agenda_sections.filter(s => s.is_choice);
      if (choiceSecs.length === 0) {
        choicesBarEl.hidden = true;
        choicesBarEl.innerHTML = '';
        return;
      }

      choicesBarEl.hidden = false;
      choicesBarEl.innerHTML = `
        <span class="pa-choices-label">${escapeHtml(t.choices_label || 'Agenda Options')}:</span>
        <div class="pa-choices-selects">
          ${choiceSecs.map((sec) => {
        const activeIdx = clampNum(selectedChoices[sec.number] || 0, 0, sec.entries.length - 1);
        return `
              <label class="pa-choice-select-item">
                <span>${escapeHtml(t.step || 'Step')} ${sec.number}:</span>
                <select class="pa-choice-select" data-choice-section="${sec.number}">
                  ${sec.entries.map((ent, idx) => {
          const letter = LETTERS[idx] || String(idx + 1);
          return `<option value="${idx}"${idx === activeIdx ? ' selected' : ''}>${escapeHtml(t.option || 'Option')} ${letter}: ${escapeHtml(ent.title)} (${ent.min_time}–${ent.max_time} ${escapeHtml(t.min_plural || 'mins')})</option>`;
        }).join('')}
                </select>
              </label>
            `;
      }).join('')}
        </div>
      `;

      choicesBarEl.querySelectorAll('.pa-choice-select').forEach((sel) => {
        sel.addEventListener('change', () => {
          const secNum = parseInt(sel.dataset.choiceSection, 10);
          const optIdx = parseInt(sel.value, 10) || 0;
          selectedChoices[secNum] = optIdx;
          applyChoiceToStandardDom(secNum, optIdx);
          customDurations = null;
          const nextSteps = getActiveSteps();
          targetLength = getDefaultTargetLength(nextSteps);
          renderDocument();
          syncUrl();
        });
      });
    }

    function updateTimingsInPlace(steps, durations) {
      const startMins = parseStartTime(startTimeStr);
      let cursor = startMins;
      let total = 0;

      const rowEls = docEl ? docEl.querySelectorAll('[data-pa-step-row]') : [];
      steps.forEach((step, idx) => {
        const dur = durations[idx] || 0;
        const rowStart = cursor;
        const rowEnd = cursor + dur;
        cursor = rowEnd;
        total += dur;

        const rowEl = rowEls[idx];
        if (rowEl) {
          const clockEl = rowEl.querySelector('.pa-time-range');
          if (clockEl) clockEl.textContent = `${formatClock(rowStart)}–${formatClock(rowEnd)}`;

          const printDurEl = rowEl.querySelector('.pa-time-dur-print');
          if (printDurEl) printDurEl.textContent = `(${formatDurationLabel(dur, t)})`;

          const numInput = rowEl.querySelector('.pa-step-min-input');
          if (numInput && document.activeElement !== numInput) {
            numInput.value = String(dur);
          }
        }
      });

      const endClock = formatClock(startMins + total);
      const startClock = formatClock(startMins);
      const totalDurLabel = formatDurationLabel(total, t);

      const headerTimingEl = document.getElementById('pa-header-timing');
      if (headerTimingEl) {
        headerTimingEl.textContent = `⏱️ ${startClock}–${endClock} (${totalDurLabel})`;
      }
      const totalClockEl = document.getElementById('pa-total-clock');
      if (totalClockEl) {
        totalClockEl.textContent = `${startClock}–${endClock}`;
      }
      const totalMinsEl = document.getElementById('pa-total-mins');
      if (totalMinsEl) {
        totalMinsEl.textContent = `(${totalDurLabel})`;
      }

      syncControlsUI(steps, durations);
    }

    function renderDocument() {
      if (!docEl) return;
      const steps = getActiveSteps();
      const durations = getEffectiveDurations(steps);
      const startMins = parseStartTime(startTimeStr);
      const total = durations.reduce((a, b) => a + b, 0);
      const startClock = formatClock(startMins);
      const endClock = formatClock(startMins + total);
      const totalDurLabel = formatDurationLabel(total, t);

      syncControlsUI(steps, durations);
      renderChoicesBar();

      const expandedResources = new Map();
      let cursor = startMins;
      let rowsHtml = '';

      if (act.has_agenda && steps.length > 0) {
        steps.forEach((step, idx) => {
          const dur = durations[idx] || 0;
          const rowStart = cursor;
          const rowEnd = cursor + dur;
          cursor = rowEnd;
          const e = step.entry;
          const choiceBadge = step.isChoice
            ? `<span class="pa-option-pill">${escapeHtml(t.option || 'Option')} ${escapeHtml(step.optionLetter)}</span>`
            : '';

          const itemTags = (e.content_items || []).map((cItem) => {
            if (!cItem || cItem.missing) return '';
            const icon = cItem.has_canvas ? '🖼️' : (cItem.has_slides ? '📽️' : (cItem.has_cards ? '🎴' : '📄'));
            const itemHref = sanitizeUrl(cItem.permalink);
            return itemHref
              ? `<a href="${escapeHtml(itemHref)}" class="pa-item-tag" target="_blank" rel="noopener">${icon} ${escapeHtml(cItem.title)}</a>`
              : `<span class="pa-item-tag">${icon} ${escapeHtml(cItem.title)}</span>`;
          }).filter(Boolean).join('');
          const resourcesBlockHtml = itemTags
            ? `<div class="pa-resources-block"><div class="pa-resources-subhead">${escapeHtml(t.resources_label || 'Resources')}</div><div class="pa-item-tags">${itemTags}</div></div>`
            : '';

          rowsHtml += `
            <tr class="pa-step-row" data-pa-step-row="${idx}">
              <td class="pa-col-time">
                <div class="pa-time-range">${escapeHtml(formatClock(rowStart))}–${escapeHtml(formatClock(rowEnd))}</div>
                <label class="pa-time-edit" aria-label="${escapeHtml(t.col_time || 'Time')} — ${escapeHtml(e.title)}">
                  <input type="number" class="pa-step-min-input" data-step-idx="${idx}" min="0" max="600" step="1" value="${dur}">
                  <span>m</span>
                </label>
                <span class="pa-time-dur-print">(${escapeHtml(formatDurationLabel(dur, t))})</span>
              </td>
              <td class="pa-col-activity-desc">
                <div class="pa-step-title-line">
                  <span class="pa-step-badge">${step.section}</span>
                  <strong>${escapeHtml(e.title)}</strong>
                  ${choiceBadge}
                </div>
                ${e.description_html ? `<div class="pa-step-desc-body">${e.description_html}</div>` : ''}
                ${resourcesBlockHtml}
              </td>
              <td class="pa-col-notes">
                ${e.facilitator_notes_html || '<span class="pa-empty-cell">—</span>'}
              </td>
            </tr>
          `;

          if (showBreakdown && e.content_items && e.content_items.length > 0) {
            e.content_items.forEach((cItem) => {
              if (!cItem || cItem.missing || !cItem.is_breakdown_eligible) return;

              if (expandedResources.has(cItem.slug)) {
                const firstStep = expandedResources.get(cItem.slug);
                rowsHtml += `
                  <tr class="pa-resource-ref-row">
                    <td class="pa-col-time pa-breakdown-empty-col"></td>
                    <td colspan="2">
                      <strong>${escapeHtml(cItem.title)}</strong> —
                      <span>${escapeHtml(t.see_breakdown_above || 'See slide/resource breakdown under Step')} ${firstStep}.</span>
                    </td>
                  </tr>
                `;
                return;
              }

              expandedResources.set(cItem.slug, step.section);
              const resTypeLabel = cItem.has_canvas ? `🖼️ ${escapeHtml(t.canvas || 'Canvas')}` : `📽️ ${escapeHtml(t.slides || 'Slides')}`;
              rowsHtml += `
                <tr class="pa-resource-header-row">
                  <td class="pa-col-time pa-breakdown-empty-col"></td>
                  <td colspan="2" class="pa-col-activity-desc pa-resource-overview">
                    <div class="pa-resource-title">
                      <strong>${escapeHtml(cItem.title)}</strong>
                      <span class="pa-resource-type-pill">${resTypeLabel}</span>
                    </div>
                    ${cItem.facilitator_overview_html ? `<div class="pa-overview-text">${cItem.facilitator_overview_html}</div>` : ''}
                  </td>
                </tr>
              `;

              (cItem.elements || []).forEach((el, elIdx) => {
                const imgUrl = sanitizeUrl(el.image);
                const bodyParts = [];
                if (imgUrl) {
                  bodyParts.push(`
                    <div class="pa-slide-media">
                      <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(el.image_alt || '')}" class="pa-slide-thumb${cItem.has_canvas ? ' is-canvas-thumb' : ''}">
                      ${el.image_alt ? `<div class="pa-slide-img-alt">${escapeHtml(el.image_alt)}</div>` : ''}
                    </div>
                  `);
                }
                if (el.content_html) {
                  bodyParts.push(`<div class="pa-slide-content-text">${el.content_html}</div>`);
                }
                if (el.reveal_html) {
                  bodyParts.push(`
                    <div class="pa-slide-reveal">
                      <span class="pa-slide-reveal-label">${escapeHtml(t.reveal_heading || 'Extra Information')}:</span>
                      <div>${el.reveal_html}</div>
                    </div>
                  `);
                }

                const notesParts = [];
                if (el.facilitator_notes_html) {
                  notesParts.push(`<div class="pa-slide-notes-text">${el.facilitator_notes_html}</div>`);
                }
                if (el.source_html) {
                  notesParts.push(`<div class="pa-slide-source-text"><strong>${escapeHtml(t.source || 'Source')}:</strong> ${el.source_html}</div>`);
                }

                rowsHtml += `
                  <tr class="pa-slide-row">
                    <td class="pa-col-time pa-breakdown-empty-col"></td>
                    <td class="pa-col-activity-desc pa-slide-desc-cell">
                      <div class="pa-slide-title">
                        <span class="pa-slide-badge">${escapeHtml(t.slide_label || 'Slide')} ${elIdx + 1}</span>
                        ${el.title ? `<strong>${escapeHtml(el.title)}</strong>` : ''}
                      </div>
                      ${bodyParts.join('') || (!el.title ? '<span class="pa-empty-cell">—</span>' : '')}
                    </td>
                    <td class="pa-col-notes">
                      ${notesParts.join('') || '<span class="pa-empty-cell">—</span>'}
                    </td>
                  </tr>
                `;
              });
            });
          }
        });
      } else {
        const dur = durations[0] || 0;
        const rowStart = cursor;
        const rowEnd = cursor + dur;
        const leftContent = [act.purpose_html, act.body_html].filter(Boolean).join('');
        const rightNotes = [act.preparation_html, act.notes_html].filter(Boolean).join('');
        const fileTags = (act.files && act.files.length > 0)
          ? act.files.map((f) => {
            const label = escapeHtml(f.title + (f.ext ? ` (${f.ext})` : ''));
            const fileHref = sanitizeUrl(f.url);
            return fileHref
              ? `<a href="${escapeHtml(fileHref)}" class="pa-item-tag" target="_blank" rel="noopener">📁 ${label}</a>`
              : `<span class="pa-item-tag">📁 ${label}</span>`;
          }).join('')
          : '';
        const filesBlockHtml = fileTags
          ? `<div class="pa-resources-block"><div class="pa-resources-subhead">${escapeHtml(t.resources_label || 'Resources')}</div><div class="pa-item-tags">${fileTags}</div></div>`
          : '';

        rowsHtml = `
          <tr class="pa-step-row" data-pa-step-row="0">
            <td class="pa-col-time">
              <div class="pa-time-range">${escapeHtml(formatClock(rowStart))}–${escapeHtml(formatClock(rowEnd))}</div>
              <label class="pa-time-edit" aria-label="${escapeHtml(t.col_time || 'Time')}">
                <input type="number" class="pa-step-min-input" data-step-idx="0" min="0" max="600" step="1" value="${dur}">
                <span>m</span>
              </label>
              <span class="pa-time-dur-print">(${escapeHtml(formatDurationLabel(dur, t))})</span>
            </td>
            <td class="pa-col-activity-desc">
              <div class="pa-step-title-line"><strong>${escapeHtml(act.title)}</strong></div>
              ${leftContent ? `<div class="pa-step-desc-body">${leftContent}</div>` : ''}
              ${filesBlockHtml}
            </td>
            <td class="pa-col-notes">${rightNotes || '<span class="pa-empty-cell">—</span>'}</td>
          </tr>
        `;
      }

      const filesStrip = (act.files && act.files.length > 0)
        ? `<div class="pa-doc-files"><strong>📁 ${escapeHtml(t.files_resources || 'Files & Attached Resources')}:</strong> ${act.files.map(f => escapeHtml(f.title + (f.ext ? ` (${f.ext})` : ''))).join(', ')}</div>`
        : '';

      const purposePrepStrip = (act.has_agenda && (act.purpose_html || act.preparation_html))
        ? `<div class="pa-doc-meta-strip">
            ${act.purpose_html ? `<div class="pa-meta-item"><strong>🎯 ${escapeHtml(t.purpose || 'Purpose')}:</strong> <span>${act.purpose_html}</span></div>` : ''}
            ${act.preparation_html ? `<div class="pa-meta-item"><strong>🛠️ ${escapeHtml(t.preparation || 'Preparation')}:</strong> <span>${act.preparation_html}</span></div>` : ''}
          </div>`
        : '';

      docEl.innerHTML = `
        <header class="pa-doc-header">
          <div class="pa-doc-header-top">
            <span class="collection-badge">${escapeHtml(t.agenda_doc_badge || "Facilitator's Agenda")}</span>
            <span id="pa-header-timing" class="element-pill pa-header-timing-pill">⏱️ ${escapeHtml(startClock)}–${escapeHtml(endClock)} (${escapeHtml(totalDurLabel)})</span>
            ${act.license_name ? `<span class="element-pill">⚖️ ${escapeHtml(act.license_name)}</span>` : ''}
          </div>
          <h2 class="pa-doc-title">${escapeHtml(act.title || '')}</h2>
          ${filesStrip}
          ${purposePrepStrip}
        </header>

        <div class="pa-table-wrap">
          <table class="pa-table">
            <colgroup>
              <col class="pa-colgroup-time">
              <col class="pa-colgroup-activity-desc">
              <col class="pa-colgroup-notes">
            </colgroup>
            <thead>
              <tr>
                <th scope="col">${escapeHtml(t.col_time || 'Time')}</th>
                <th scope="col">${escapeHtml(t.col_activity_desc || 'Activity & description')}</th>
                <th scope="col">${escapeHtml(t.col_notes || 'Facilitator notes')}</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr class="pa-total-row">
                <th scope="row" colspan="1">
                  <span id="pa-total-clock">${escapeHtml(startClock)}–${escapeHtml(endClock)}</span>
                  <span id="pa-total-mins" class="pa-total-mins">(${escapeHtml(totalDurLabel)})</span>
                </th>
                <th colspan="2">${escapeHtml(t.total_row || 'Total Session')}</th>
              </tr>
            </tbody>
          </table>
        </div>
      `;

      // Bind inline per-step duration edits without losing input focus
      docEl.querySelectorAll('.pa-step-min-input').forEach((input) => {
        input.addEventListener('input', () => {
          const idx = parseInt(input.dataset.stepIdx, 10);
          if (!Number.isFinite(idx)) return;
          const curSteps = getActiveSteps();
          if (!Array.isArray(customDurations) || customDurations.length !== curSteps.length) {
            customDurations = getEffectiveDurations(curSteps);
          }
          const parsed = Math.max(0, parseInt(input.value, 10) || 0);
          customDurations[idx] = parsed;
          targetLength = customDurations.reduce((a, b) => a + b, 0);
          updateTimingsInPlace(curSteps, customDurations);
          syncUrl();
        });
      });
    }

    function setPageOrientationCss(isLandscape) {
      let styleEl = document.getElementById('activity-print-agenda-page');
      if (isLandscape) {
        if (!styleEl) {
          styleEl = document.createElement('style');
          styleEl.id = 'activity-print-agenda-page';
          document.head.appendChild(styleEl);
        }
        styleEl.textContent = '@page { size: landscape; margin: 10mm; }';
      } else if (styleEl) {
        styleEl.remove();
      }
    }

    function switchView(nextView, { skipUrlSync = false } = {}) {
      activeView = nextView === 'agenda' ? 'agenda' : 'standard';
      const isAgenda = activeView === 'agenda';

      if (standardView) standardView.hidden = isAgenda;
      if (agendaView) agendaView.hidden = !isAgenda;
      if (tabStandard) {
        tabStandard.classList.toggle('active', !isAgenda);
        tabStandard.setAttribute('aria-selected', (!isAgenda).toString());
      }
      if (tabAgenda) {
        tabAgenda.classList.toggle('active', isAgenda);
        tabAgenda.setAttribute('aria-selected', isAgenda.toString());
      }

      setPageOrientationCss(isAgenda);

      if (isAgenda) {
        readChoicesFromStandardDom();
        renderDocument();
      }
      if (!skipUrlSync) {
        syncUrl();
      }
    }

    // Read initial query parameters / hash
    const params = new URLSearchParams(window.location.search);
    const paramView = (params.get('view') || '').toLowerCase();
    const initialAgenda = paramView === 'agenda' || window.location.hash.toLowerCase() === '#print-agenda';

    const paramChoices = params.get('choices');
    if (paramChoices && act.has_agenda) {
      paramChoices.split(',').forEach((pair) => {
        const [secStr, idxStr] = pair.split(':');
        const secNum = parseInt(secStr, 10);
        const optIdx = parseInt(idxStr, 10);
        if (Number.isFinite(secNum) && Number.isFinite(optIdx) && optIdx >= 0) {
          selectedChoices[secNum] = optIdx;
          applyChoiceToStandardDom(secNum, optIdx);
        }
      });
    } else {
      readChoicesFromStandardDom();
    }

    const paramStart = params.get('start');
    if (paramStart && /^\d{1,2}:\d{2}$/.test(paramStart.trim())) {
      const [h, m] = paramStart.trim().split(':').map(Number);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        startTimeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      }
    }

    const paramBreakdown = params.get('breakdown');
    if (paramBreakdown === '1' || paramBreakdown === 'true') {
      showBreakdown = true;
    }

    const initSteps = getActiveSteps();
    const paramLength = parseInt(params.get('length'), 10);
    if (Number.isFinite(paramLength) && paramLength > 0) {
      targetLength = paramLength;
    } else {
      targetLength = getDefaultTargetLength(initSteps);
    }

    const paramTimes = params.get('times');
    if (paramTimes) {
      const parsedTimes = paramTimes.split(',').map(s => Math.max(0, parseInt(s, 10) || 0));
      if (parsedTimes.length === initSteps.length) {
        customDurations = parsedTimes;
        targetLength = parsedTimes.reduce((a, b) => a + b, 0);
      }
    }

    // Tab listeners
    if (tabStandard) tabStandard.addEventListener('click', () => switchView('standard'));
    if (tabAgenda) tabAgenda.addEventListener('click', () => switchView('agenda'));

    // Secondary open button inside Timed Agenda header
    document.querySelectorAll('[data-open-print-agenda]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchView('agenda');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    // Listen for choice changes in the Standard View timed agenda
    const agendaRoot = document.querySelector('[data-timed-agenda]');
    if (agendaRoot) {
      agendaRoot.addEventListener('change', (e) => {
        if (!e.target.matches('.agenda-option-radio')) return;
        readChoicesFromStandardDom();
        customDurations = null;
        const nextSteps = getActiveSteps();
        targetLength = getDefaultTargetLength(nextSteps);
        if (activeView === 'agenda') {
          renderDocument();
          syncUrl();
        }
      });
    }

    // Start time listeners
    if (startInput) {
      startInput.addEventListener('input', () => {
        startTimeStr = startInput.value || '00:00';
        const curSteps = getActiveSteps();
        updateTimingsInPlace(curSteps, getEffectiveDurations(curSteps));
        syncUrl();
      });
    }
    if (btnStartZero) {
      btnStartZero.addEventListener('click', () => {
        startTimeStr = '00:00';
        if (startInput) startInput.value = '00:00';
        const curSteps = getActiveSteps();
        updateTimingsInPlace(curSteps, getEffectiveDurations(curSteps));
        syncUrl();
      });
    }

    // Session length slider & number input
    function handleLengthChange(newLen) {
      if (!Number.isFinite(newLen) || newLen < 0) return;
      targetLength = Math.max(0, Math.round(newLen));
      customDurations = null;
      const curSteps = getActiveSteps();
      updateTimingsInPlace(curSteps, getEffectiveDurations(curSteps));
      syncUrl();
    }

    if (lengthRange) {
      lengthRange.addEventListener('input', () => {
        const val = parseInt(lengthRange.value, 10);
        if (lengthNumber) lengthNumber.value = String(val);
        handleLengthChange(val);
      });
    }

    if (lengthNumber) {
      lengthNumber.addEventListener('input', () => {
        const val = parseInt(lengthNumber.value, 10);
        if (Number.isFinite(val)) handleLengthChange(val);
      });
    }

    if (btnResetTimes) {
      btnResetTimes.addEventListener('click', () => {
        customDurations = null;
        const curSteps = getActiveSteps();
        if (!Number.isFinite(targetLength)) {
          targetLength = getDefaultTargetLength(curSteps);
        }
        updateTimingsInPlace(curSteps, getEffectiveDurations(curSteps));
        syncUrl();
      });
    }

    // Breakdown toggle
    if (breakdownToggle) {
      breakdownToggle.addEventListener('change', () => {
        showBreakdown = Boolean(breakdownToggle.checked);
        renderDocument();
        syncUrl();
      });
    }

    // Copy Permalink
    if (btnCopyLink) {
      btnCopyLink.addEventListener('click', () => {
        const link = buildPermalink();
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(link).then(() => {
            if (copyStatusEl) {
              copyStatusEl.textContent = t.permalink_copied || 'Permalink copied!';
              setTimeout(() => { copyStatusEl.textContent = ''; }, 2500);
            }
          }).catch(() => {
            window.prompt('Permalink:', link);
          });
        } else {
          window.prompt('Permalink:', link);
        }
      });
    }

    // Print PDF
    if (btnPrint) {
      btnPrint.addEventListener('click', () => {
        document.body.dataset.activityPrintMode = 'print-agenda';
        setTimeout(() => window.print(), 100);
      });
    }

    window.addEventListener('beforeprint', () => {
      if (activeView === 'agenda') {
        document.body.dataset.activityPrintMode = 'print-agenda';
      }
    });

    window.addEventListener('afterprint', () => {
      delete document.body.dataset.activityPrintMode;
    });

    // Apply initial view state
    if (initialAgenda) {
      switchView('agenda', { skipUrlSync: false });
    } else {
      switchView('standard', { skipUrlSync: true });
    }
  });
})();
