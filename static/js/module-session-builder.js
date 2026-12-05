(() => {
  'use strict';

  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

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

  function formatDuration(minVal, maxVal, t) {
    const min = Number.isFinite(Number(minVal)) ? Number(minVal) : 0;
    const max = Number.isFinite(Number(maxVal)) ? Number(maxVal) : min;
    const minUnit = t.min_singular || 'min';
    const minsUnit = t.min_plural || 'mins';
    if (min === max) {
      return `${min} ${min === 1 ? minUnit : minsUnit}`;
    }
    return `${min}–${max} ${minsUnit}`;
  }

  function formatHoursMinutes(totalMinutes, t) {
    const total = Math.max(0, Math.round(Number(totalMinutes) || 0));
    const hours = Math.floor(total / 60);
    const mins = total % 60;
    const hrUnit = t.hour_singular || 'hr';
    const hrsUnit = t.hour_plural || 'hrs';
    const minUnit = t.min_singular || 'min';
    const minsUnit = t.min_plural || 'mins';

    if (hours === 0) {
      return `${mins} ${mins === 1 ? minUnit : minsUnit}`;
    }
    const hourPart = `${hours} ${hours === 1 ? hrUnit : hrsUnit}`;
    if (mins === 0) {
      return hourPart;
    }
    return `${hourPart} ${mins} ${mins === 1 ? minUnit : minsUnit}`;
  }

  function formatTotalDuration(minVal, maxVal, t) {
    const min = Number.isFinite(Number(minVal)) ? Number(minVal) : 0;
    const max = Number.isFinite(Number(maxVal)) ? Number(maxVal) : min;
    if (min === max) {
      return formatHoursMinutes(min, t);
    }
    if (min < 60 && max < 60) {
      return `${min}–${max} ${t.min_plural || 'mins'}`;
    }
    return `${formatHoursMinutes(min, t)} – ${formatHoursMinutes(max, t)}`;
  }

  function subchoiceKey(stepId, slug, sectionNum) {
    return `${stepId}::${slug}::${sectionNum}`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const dataEl = document.getElementById('module-builder-data');
    if (!dataEl) return;

    let data;
    try {
      data = JSON.parse(dataEl.textContent);
    } catch (err) {
      console.error('Failed to parse module-builder-data JSON:', err);
      return;
    }

    const t = data.i18n || {};
    const builderView = document.getElementById('module-builder-view');
    const agendaView = document.getElementById('module-facilitator-agenda-view');
    const agendaBody = document.getElementById('module-facilitator-agenda-body');

    const statDuration = document.getElementById('stat-est-duration');
    const outputsDuration = document.getElementById('outputs-est-duration');
    const statActsCount = document.getElementById('stat-activities-count');
    const statActsLabel = document.getElementById('stat-activities-label');
    const statDecksCount = document.getElementById('stat-decks-count');
    const statDecksLabel = document.getElementById('stat-decks-label');
    const statMaterialsCount = document.getElementById('stat-materials-count');

    const planListEl = document.getElementById('module-selected-plan-list');
    const slidesListEl = document.getElementById('module-slides-list');
    const worksheetsListEl = document.getElementById('module-worksheets-list');
    const cardsListEl = document.getElementById('module-cards-list');
    const filesGroupEl = document.getElementById('module-files-group');
    const filesListEl = document.getElementById('module-files-list');

    const btnBarAgenda = document.getElementById('btn-bar-view-agenda');
    const btnViewAgenda = document.getElementById('btn-view-facilitator-agenda');
    const btnPrintAgendaDirect = document.getElementById('btn-print-facilitator-agenda-direct');
    const btnFaBack = document.getElementById('btn-fa-back');
    const btnFaPrint = document.getElementById('btn-fa-print');

    const slideLinks = [
      document.getElementById('btn-bar-launch-slides'),
      document.getElementById('btn-launch-full-slides'),
      document.getElementById('btn-fa-slides')
    ].filter(Boolean);

    // Selection State
    const selectedActivityByStep = Object.create(null);
    const selectedSubchoiceByKey = Object.create(null);
    let slideMode = 'linear';
    let lastAgendaTrigger = null;

    // Initialize state from DOM radios & schema
    (data.stages || []).forEach(stage => {
      (stage.steps || []).forEach(step => {
        const checkedRadio = document.querySelector(`.module-activity-radio[name="module-step-${CSS.escape(step.step_id)}"]:checked`);
        if (checkedRadio) {
          selectedActivityByStep[step.step_id] = checkedRadio.value;
        } else if (step.activities && step.activities.length > 0) {
          selectedActivityByStep[step.step_id] = step.activities[0].slug;
        }

        (step.activities || []).forEach(act => {
          if (act.missing || !act.has_agenda) return;
          (act.agenda_sections || []).forEach(sec => {
            if (!sec.is_choice) return;
            const key = subchoiceKey(step.step_id, act.slug, sec.number);
            const checkedSub = document.querySelector(
              `.module-subchoice-radio[data-step-id="${CSS.escape(step.step_id)}"][data-activity-slug="${CSS.escape(act.slug)}"][data-section="${CSS.escape(String(sec.number))}"]:checked`
            );
            selectedSubchoiceByKey[key] = checkedSub ? (parseInt(checkedSub.value, 10) || 0) : 0;
          });
        });
      });
    });

    const checkedModeRadio = document.querySelector('input[name="module-slide-mode"]:checked');
    if (checkedModeRadio && (checkedModeRadio.value === 'linear' || checkedModeRadio.value === '2d')) {
      slideMode = checkedModeRadio.value;
    }

    function computeSession() {
      let totalMin = 0;
      let totalMax = 0;
      const selectedActivities = [];
      const slidesMap = new Map();
      const worksheetsMap = new Map();
      const cardsMap = new Map();
      const filesList = [];

      const stages = (data.stages || []).map(stage => {
        const stageActivities = [];

        (stage.steps || []).forEach(step => {
          const chosenSlug = selectedActivityByStep[step.step_id] || (step.activities[0] && step.activities[0].slug);
          const act = (step.activities || []).find(a => a.slug === chosenSlug) || (step.activities && step.activities[0]);
          if (!act || act.missing) return;

          let actMin = 0;
          let actMax = 0;
          const chosenAgendaSteps = [];
          const chosenVariations = [];
          const actContentMaterials = { slides: 0, cards: 0, worksheets: 0 };

          if (act.has_agenda && act.agenda_sections && act.agenda_sections.length > 0) {
            act.agenda_sections.forEach(sec => {
              const entries = sec.entries || [];
              if (entries.length === 0) return;

              let chosenIdx = 0;
              if (sec.is_choice) {
                const key = subchoiceKey(step.step_id, act.slug, sec.number);
                const rawIdx = selectedSubchoiceByKey[key];
                if (typeof rawIdx === 'number' && rawIdx >= 0 && rawIdx < entries.length) {
                  chosenIdx = rawIdx;
                }
              }

              const entry = entries[chosenIdx] || entries[0];
              const letter = LETTERS[chosenIdx] || String(chosenIdx + 1);
              actMin += entry.min_time || 0;
              actMax += entry.max_time || 0;

              if (sec.is_choice) {
                chosenVariations.push({
                  section: sec.number,
                  letter,
                  title: entry.title || `${t.option || 'Option'} ${letter}`
                });
              }

              chosenAgendaSteps.push({
                section: sec.number,
                isChoice: sec.is_choice,
                optionLetter: letter,
                entry
              });

              (entry.content_items || []).forEach(item => {
                if (!item || item.missing) return;
                if (item.has_slides) {
                  actContentMaterials.slides += 1;
                  if (!slidesMap.has(item.slug)) {
                    slidesMap.set(item.slug, { ...item, contexts: [] });
                  }
                  const rec = slidesMap.get(item.slug);
                  if (!rec.contexts.includes(act.title)) rec.contexts.push(act.title);
                }
                if (item.has_worksheets || item.has_canvas) {
                  actContentMaterials.worksheets += 1;
                  if (!worksheetsMap.has(item.slug)) {
                    worksheetsMap.set(item.slug, { ...item, contexts: [] });
                  }
                  const rec = worksheetsMap.get(item.slug);
                  if (!rec.contexts.includes(act.title)) rec.contexts.push(act.title);
                }
                if (item.has_cards) {
                  actContentMaterials.cards += 1;
                  if (!cardsMap.has(item.slug)) {
                    cardsMap.set(item.slug, { ...item, contexts: [] });
                  }
                  const rec = cardsMap.get(item.slug);
                  if (!rec.contexts.includes(act.title)) rec.contexts.push(act.title);
                }
              });
            });
          } else {
            actMin = act.duration_min || 0;
            actMax = act.duration_max || actMin;
          }

          (act.files || []).forEach(file => {
            filesList.push({ ...file, activityTitle: act.title });
          });

          totalMin += actMin;
          totalMax += actMax;

          const resolvedAct = {
            stageKey: stage.key,
            stageNumber: stage.number,
            stageTitle: stage.title,
            stageIcon: stage.icon,
            stepId: step.step_id,
            stepNum: step.step_num,
            wasChoice: step.is_choice,
            choiceLabel: step.label || '',
            activity: act,
            durationMin: actMin,
            durationMax: actMax,
            chosenAgendaSteps,
            chosenVariations,
            materialCounts: {
              slides: actContentMaterials.slides,
              cards: actContentMaterials.cards,
              worksheets: actContentMaterials.worksheets,
              files: (act.files || []).length
            }
          };

          stageActivities.push(resolvedAct);
          selectedActivities.push(resolvedAct);
        });

        return {
          ...stage,
          selectedActivities
        };
      });

      const slides = Array.from(slidesMap.values());
      const worksheets = Array.from(worksheetsMap.values());
      const cards = Array.from(cardsMap.values());

      let slidesUrl = '#';
      if (slides.length > 0) {
        const params = new URLSearchParams();
        params.set('decks', slides.map(d => d.slug).join(','));
        params.set('mode', slideMode);
        if (data.module && data.module.title) {
          params.set('title', data.module.title);
        }
        slidesUrl = `${data.present_base_url}?${params.toString()}`;
      }

      return {
        stages,
        selectedActivities,
        totalMin,
        totalMax,
        slides,
        worksheets,
        cards,
        files: filesList,
        slidesUrl
      };
    }

    function updateChoiceCardStates(stepId, selectedSlug) {
      const cards = document.querySelectorAll(`.activity-embed-card[data-choice-step="${CSS.escape(stepId)}"]`);
      cards.forEach(card => {
        const isMatch = card.dataset.activitySlug === selectedSlug;
        card.classList.toggle('is-selected', isMatch);
        card.classList.toggle('is-unselected', !isMatch);

        const radio = card.querySelector('.module-activity-radio');
        if (radio) radio.checked = isMatch;

        const subBox = card.querySelector(`.module-subchoices-box[data-subchoices-for="${CSS.escape(stepId + '::' + card.dataset.activitySlug)}"]`);
        if (subBox) {
          subBox.hidden = !isMatch;
          subBox.querySelectorAll('.module-subchoice-radio').forEach(subRadio => {
            subRadio.disabled = !isMatch;
          });
        }
      });
    }

    function refreshOutputs() {
      const session = computeSession();
      const durText = formatTotalDuration(session.totalMin, session.totalMax, t);

      if (statDuration) statDuration.textContent = durText;
      if (outputsDuration) outputsDuration.textContent = durText;

      if (statActsCount) statActsCount.textContent = String(session.selectedActivities.length);
      if (statActsLabel) {
        statActsLabel.textContent = session.selectedActivities.length === 1
          ? (t.activity || 'activity')
          : (t.activities || 'activities');
      }

      if (statDecksCount) statDecksCount.textContent = String(session.slides.length);
      if (statDecksLabel) {
        statDecksLabel.textContent = session.slides.length === 1
          ? (t.deck || 'deck')
          : (t.decks || 'decks');
      }

      const materialsTotal = session.worksheets.length + session.cards.length + session.files.length;
      if (statMaterialsCount) statMaterialsCount.textContent = String(materialsTotal);

      // Update slide CTA links
      const hasSlides = session.slides.length > 0;
      slideLinks.forEach(link => {
        link.href = session.slidesUrl;
        link.classList.toggle('is-disabled', !hasSlides);
        if (!hasSlides) {
          link.setAttribute('aria-disabled', 'true');
        } else {
          link.removeAttribute('aria-disabled');
        }
      });

      // Selected session plan summary list
      if (planListEl) {
        planListEl.innerHTML = session.selectedActivities.map(item => {
          const varsHtml = item.chosenVariations.length > 0
            ? `<div class="plan-chip-vars">${item.chosenVariations.map(v =>
                `<span class="plan-var-tag">${escapeHtml(t.step || 'Step')} ${v.section}: ${escapeHtml(v.title)}</span>`
              ).join('')}</div>`
            : '';
          return `
            <li class="module-plan-chip">
              <div class="plan-chip-top">
                <span class="plan-stage-tag">${escapeHtml(item.stageIcon)} ${escapeHtml(item.stageTitle)}</span>
                <span class="plan-dur-tag">⏱️ ${escapeHtml(formatDuration(item.durationMin, item.durationMax, t))}</span>
              </div>
              <div class="plan-chip-title">${escapeHtml(item.activity.title)}</div>
              ${varsHtml}
            </li>
          `;
        }).join('');
      }

      // Slide decks ordered list
      if (slidesListEl) {
        if (session.slides.length === 0) {
          slidesListEl.innerHTML = `<li class="module-resource-empty">${escapeHtml(t.no_slides || 'No slide decks in current selection.')}</li>`;
        } else {
          slidesListEl.innerHTML = session.slides.map(deck => {
            const slideCount = (deck.elements || []).length;
            const singleUrl = sanitizeUrl(`${data.present_base_url}?decks=${encodeURIComponent(deck.slug)}`);
            return `
              <li class="module-slide-item">
                <div class="slide-item-main">
                  <a href="${escapeHtml(singleUrl)}" target="_blank" rel="noopener" class="slide-item-link">${escapeHtml(deck.title)}</a>
                  <span class="slide-item-meta">${escapeHtml(deck.contexts.join(' · '))}</span>
                </div>
                <span class="element-pill slide-count-pill">${slideCount}</span>
              </li>
            `;
          }).join('');
        }
      }

      // Printable worksheets
      if (worksheetsListEl) {
        if (session.worksheets.length === 0) {
          worksheetsListEl.innerHTML = `<li class="module-resource-empty">${escapeHtml(t.no_worksheets || 'No optional worksheets in current selection.')}</li>`;
        } else {
          worksheetsListEl.innerHTML = session.worksheets.map(item => `
            <li class="module-resource-item">
              <div class="resource-item-info">
                <a href="${escapeHtml(sanitizeUrl(item.permalink))}" class="resource-item-title">${item.has_canvas ? '<span aria-hidden="true">🖼️ </span>' : ''}${escapeHtml(item.title)}</a>
                <span class="resource-item-ctx">${escapeHtml(item.contexts.join(' · '))}</span>
              </div>
              <div class="resource-item-actions">
                <a href="${escapeHtml(sanitizeUrl(item.permalink))}" class="agenda-content-action">${escapeHtml(t.open_worksheet || 'Open')}</a>
                <a href="${escapeHtml(sanitizeUrl(item.print_worksheet_url))}" target="_blank" rel="noopener" class="agenda-content-action is-print-action">
                  <span aria-hidden="true">🖨️</span>
                  <span>${escapeHtml(t.print_worksheet_short || 'Print Worksheet')}</span>
                </a>
              </div>
            </li>
          `).join('');
        }
      }

      // Printable card sets
      if (cardsListEl) {
        if (session.cards.length === 0) {
          cardsListEl.innerHTML = `<li class="module-resource-empty">${escapeHtml(t.no_cards || 'No card sets in current selection.')}</li>`;
        } else {
          cardsListEl.innerHTML = session.cards.map(item => `
            <li class="module-resource-item">
              <div class="resource-item-info">
                <a href="${escapeHtml(sanitizeUrl(item.cards_url))}" class="resource-item-title">${escapeHtml(item.title)}</a>
                <span class="resource-item-ctx">${escapeHtml(item.contexts.join(' · '))}</span>
              </div>
              <div class="resource-item-actions">
                <a href="${escapeHtml(sanitizeUrl(item.cards_url))}" class="agenda-content-action">${escapeHtml(t.view_cards_short || 'View Cards')}</a>
                <a href="${escapeHtml(sanitizeUrl(item.print_cards_url))}" target="_blank" rel="noopener" class="agenda-content-action is-print-action">
                  <span aria-hidden="true">🎴</span>
                  <span>${escapeHtml(t.print_cards_short || 'Print Cards')}</span>
                </a>
              </div>
            </li>
          `).join('');
        }
      }

      // Attached activity files
      if (filesGroupEl && filesListEl) {
        filesGroupEl.hidden = session.files.length === 0;
        if (session.files.length > 0) {
          filesListEl.innerHTML = session.files.map(file => {
            const url = sanitizeUrl(file.url);
            return `
              <li class="module-resource-item">
                <div class="resource-item-info">
                  <span class="resource-item-title">
                    ${escapeHtml(file.title)}
                    ${file.ext ? `<span class="resource-ext-badge">${escapeHtml(file.ext)}</span>` : ''}
                  </span>
                  <span class="resource-item-ctx">${escapeHtml(file.activityTitle)}</span>
                </div>
                <div class="resource-item-actions">
                  ${file.can_preview && url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="agenda-content-action">${escapeHtml(t.preview || 'Preview Online')}</a>` : ''}
                  ${file.is_download && url ? `<a href="${escapeHtml(url)}" download class="agenda-content-action is-print-action">${escapeHtml(t.download || 'Download')}</a>` : ''}
                  ${!file.is_download && !file.can_preview && url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="agenda-content-action">${escapeHtml(t.open_link || 'Open Link →')}</a>` : ''}
                </div>
              </li>
            `;
          }).join('');
        } else {
          filesListEl.innerHTML = '';
        }
      }

      return session;
    }

    function renderCreatorsPills(creators) {
      if (!creators || creators.length === 0) return '';
      return `<div class="fa-activity-creators">${creators.map(c => {
        const name = escapeHtml(c.name || '');
        const url = sanitizeUrl(c.url);
        const role = c.role ? ` <span class="fa-creator-role">(${escapeHtml(c.role)})</span>` : '';
        return url
          ? `<span class="fa-meta-chip"><a href="${escapeHtml(url)}" target="_blank" rel="noopener">${name}</a>${role}</span>`
          : `<span class="fa-meta-chip">${name}${role}</span>`;
      }).join('')}</div>`;
    }

    function renderContentItemBlock(item) {
      const formatPills = [
        item.has_slides ? `<span class="fa-fmt-pill">📽️ ${escapeHtml(t.slides || 'Slides')}</span>` : '',
        item.has_cards ? `<span class="fa-fmt-pill">🎴 ${escapeHtml(t.cards || 'Cards')}</span>` : '',
        item.has_worksheets ? `<span class="fa-fmt-pill">📄 ${escapeHtml(t.worksheet || 'Worksheet')}</span>` : '',
        item.has_canvas ? `<span class="fa-fmt-pill">🖼️ ${escapeHtml(t.canvas || 'Canvas')}</span>` : ''
      ].filter(Boolean).join('');

      const elementsHtml = (item.elements || []).map(el => {
        const hasNotesCol = Boolean(
          (el.facilitator_notes_html && el.facilitator_notes_html.trim()) ||
          (el.source_html && el.source_html.trim())
        );
        const imgUrl = sanitizeUrl(el.image);
        const imgHtml = imgUrl ? `
          <figure class="element-image-figure fa-element-figure">
            <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(el.image_alt || '')}" class="element-image">
            ${(el.image_alt || el.image_attribution) ? `
              <figcaption class="element-image-caption">
                ${el.image_alt ? `<span class="image-alt-text">${escapeHtml(el.image_alt)}</span>` : ''}
                ${el.image_attribution ? `<span class="image-attribution-text">${el.image_alt ? ' — ' : ''}${escapeHtml(t.credit || 'Credit')}: ${escapeHtml(el.image_attribution)}</span>` : ''}
              </figcaption>
            ` : ''}
          </figure>
        ` : '';

        return `
          <div class="fa-element-row${hasNotesCol ? '' : ' no-notes'}">
            <div class="fa-element-main">
              ${el.title ? `<h6 class="fa-element-title">${escapeHtml(el.title)}</h6>` : ''}
              ${imgHtml}
              ${el.content_html ? `<div class="fa-element-body">${el.content_html}</div>` : ''}
              ${el.reveal_html ? `
                <div class="fa-reveal-box">
                  <div class="fa-reveal-label">${escapeHtml(t.reveal_heading || 'Extra Information')}</div>
                  <div class="fa-reveal-body">${el.reveal_html}</div>
                </div>
              ` : ''}
            </div>
            <aside class="fa-element-notes">
              ${el.facilitator_notes_html ? `
                <div class="element-notes-box">
                  <div class="element-notes-label">${escapeHtml(t.facilitator_notes || 'Facilitator Notes')}</div>
                  <div class="element-notes-content">${el.facilitator_notes_html}</div>
                </div>
              ` : ''}
              ${el.source_html ? `
                <div class="element-source-block">
                  <div class="element-source-label">${escapeHtml(t.source || 'Source')}</div>
                  <div class="element-source-content">${el.source_html}</div>
                </div>
              ` : ''}
            </aside>
          </div>
        `;
      }).join('');

      return `
        <div class="fa-content-block${item.has_canvas ? ' is-canvas' : ''}">
          <div class="fa-content-header">
            <div class="fa-content-title-row">
              <span aria-hidden="true">📑</span>
              <strong>${escapeHtml(item.title)}</strong>
              ${item.is_fallback && item.fallback_label ? `<span class="fa-fallback-badge">🌐 ${escapeHtml(item.fallback_label)}</span>` : ''}
            </div>
            <div class="fa-content-formats">${formatPills}</div>
          </div>
          ${item.facilitator_overview_html ? `
            <div class="facilitator-box fa-overview-box">
              <div class="facilitator-box-label">${escapeHtml(t.facilitator_overview || 'Facilitator Overview')}</div>
              <div class="facilitator-box-text">${item.facilitator_overview_html}</div>
            </div>
          ` : ''}
          ${(item.elements && item.elements.length > 0) ? `
            <div class="fa-content-grid-head" aria-hidden="true">
              <div>${escapeHtml(t.agenda_content_col || 'Content')}</div>
              <div>${escapeHtml(t.agenda_notes_col || 'Facilitator Notes & Source')}</div>
            </div>
            <div class="fa-elements-list">${elementsHtml}</div>
          ` : ''}
          ${item.adaptation_guidance_html ? `
            <div class="guidance-box fa-adaptation-box">
              <div class="guidance-header">${escapeHtml(t.adaptation_guidance || 'Adaptation & Localisation Guidance')}</div>
              <div class="guidance-content">${item.adaptation_guidance_html}</div>
            </div>
          ` : ''}
        </div>
      `;
    }

    function renderFacilitatorAgenda(session) {
      if (!agendaBody) return;
      const mod = data.module || {};
      const durText = formatTotalDuration(session.totalMin, session.totalMax, t);
      const actCountText = `${session.selectedActivities.length} ${session.selectedActivities.length === 1 ? (t.activity || 'activity') : (t.activities || 'activities')}`;

      const timetableRows = session.selectedActivities.map(item => {
        const varText = item.chosenVariations.length > 0
          ? `<ul class="fa-timetable-vars">${item.chosenVariations.map(v =>
              `<li>${escapeHtml(t.step || 'Step')} ${v.section}: <strong>${escapeHtml(v.title)}</strong></li>`
            ).join('')}</ul>`
          : '';
        const mats = [];
        if (item.materialCounts.slides > 0) mats.push(`📽️ ${item.materialCounts.slides}`);
        if (item.materialCounts.cards > 0) mats.push(`🎴 ${item.materialCounts.cards}`);
        if (item.materialCounts.worksheets > 0) mats.push(`📄 ${item.materialCounts.worksheets}`);
        if (item.materialCounts.files > 0) mats.push(`📁 ${item.materialCounts.files}`);
        return `
          <tr>
            <td><span class="fa-stage-pill">${escapeHtml(item.stageIcon)} ${item.stageNumber}. ${escapeHtml(item.stageTitle)}</span></td>
            <td>
              <strong>${escapeHtml(item.activity.title)}</strong>
              ${varText}
            </td>
            <td class="fa-col-time">${escapeHtml(formatDuration(item.durationMin, item.durationMax, t))}</td>
            <td class="fa-col-mats">${mats.length > 0 ? mats.join(' · ') : '—'}</td>
          </tr>
        `;
      }).join('');

      const stagesHtml = session.stages.map(stage => {
        if (!stage.description_html && stage.selectedActivities.length === 0) return '';

        const activitiesHtml = stage.selectedActivities.map(item => {
          const act = item.activity;
          const actDur = formatDuration(item.durationMin, item.durationMax, t);

          const filesHtml = (act.files && act.files.length > 0) ? `
            <div class="fa-act-files">
              <strong>📁 ${escapeHtml(t.files_resources || 'Files & Attached Resources')}:</strong>
              <ul>
                ${act.files.map(f => {
                  const u = sanitizeUrl(f.url);
                  return `<li>${u ? `<a href="${escapeHtml(u)}" target="_blank" rel="noopener">${escapeHtml(f.title)}</a>` : escapeHtml(f.title)}${f.ext ? ` <code>${escapeHtml(f.ext)}</code>` : ''}${f.description ? ` — ${escapeHtml(f.description)}` : ''}</li>`;
                }).join('')}
              </ul>
            </div>
          ` : '';

          let processHtml = '';
          if (act.has_agenda && item.chosenAgendaSteps.length > 0) {
            const seenInActivity = new Map();
            processHtml = `
              <div class="fa-agenda-steps">
                <h4 class="fa-subhead">⏱️ ${escapeHtml(t.timed_agenda || 'Timed Agenda')}</h4>
                ${item.chosenAgendaSteps.map(step => {
                  const e = step.entry;
                  const stepDur = formatDuration(e.min_time, e.max_time, t);
                  const choiceTag = step.isChoice
                    ? `<span class="fa-choice-pill">${escapeHtml(t.option || 'Option')} ${escapeHtml(step.optionLetter)}</span>`
                    : '';

                  const itemsHtml = (e.content_items || []).map(cItem => {
                    if (!cItem) return '';
                    if (cItem.missing) {
                      return `<div class="fa-missing-note">⚠️ ${escapeHtml(t.missing_item || 'Missing content item')}: <code>${escapeHtml(cItem.slug)}</code></div>`;
                    }
                    if (seenInActivity.has(cItem.slug)) {
                      const firstStep = seenInActivity.get(cItem.slug);
                      return `
                        <div class="fa-content-ref-note">
                          <span aria-hidden="true">📑</span>
                          <strong>${escapeHtml(cItem.title)}</strong> —
                          <span>${escapeHtml(t.agenda_see_above || 'Included above in Step')} ${firstStep}.</span>
                        </div>
                      `;
                    }
                    seenInActivity.set(cItem.slug, step.section);
                    return renderContentItemBlock(cItem);
                  }).join('');

                  const hasStepNotes = Boolean(e.facilitator_notes_html && e.facilitator_notes_html.trim());
                  const stepMainHtml = `
                    <div class="fa-step-header">
                      <div class="fa-step-title-wrap">
                        <span class="fa-step-num">${step.section}</span>
                        <h5 class="fa-step-title">${escapeHtml(e.title)}</h5>
                        ${choiceTag}
                      </div>
                      <span class="fa-step-dur">⏱️ ${escapeHtml(stepDur)}</span>
                    </div>
                    ${e.description_html ? `<div class="fa-step-desc">${e.description_html}</div>` : ''}
                  `;

                  return `
                    <div class="fa-step-block${hasStepNotes ? ' has-step-notes' : ''}">
                      ${hasStepNotes ? `
                        <div class="fa-step-grid">
                          <div class="fa-step-main">${stepMainHtml}</div>
                          <aside class="fa-step-notes-col">
                            <div class="element-notes-box">
                              <div class="element-notes-label">${escapeHtml(t.facilitator_notes || 'Facilitator Notes')}</div>
                              <div class="element-notes-content">${e.facilitator_notes_html}</div>
                            </div>
                          </aside>
                        </div>
                      ` : stepMainHtml}
                      ${itemsHtml ? `<div class="fa-step-content-items">${itemsHtml}</div>` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            `;
          } else if (act.body_html) {
            processHtml = `<div class="fa-activity-body">${act.body_html}</div>`;
          }

          return `
            <article class="fa-activity-section">
              <header class="fa-activity-header">
                <div class="fa-activity-badges">
                  ${item.wasChoice ? `<span class="fa-selected-tag">✓ ${escapeHtml(t.selected_badge || 'Selected')}</span>` : `<span class="fa-included-tag">✓ ${escapeHtml(t.included_badge || 'Included')}</span>`}
                  <span class="fa-dur-tag">⏱️ ${escapeHtml(actDur)}</span>
                  ${act.license_name ? `<span class="fa-license-tag">⚖️ ${escapeHtml(act.license_name)}</span>` : ''}
                  ${act.is_fallback && act.fallback_label ? `<span class="fa-fallback-badge">🌐 ${escapeHtml(act.fallback_label)}</span>` : ''}
                </div>
                <h3 class="fa-activity-heading">${escapeHtml(act.title)}</h3>
                ${renderCreatorsPills(act.creators)}
              </header>

              ${(act.purpose_html || act.preparation_html) ? `
                <div class="fa-meta-boxes">
                  ${act.purpose_html ? `
                    <div class="fa-meta-box fa-purpose-box">
                      <h4>🎯 ${escapeHtml(t.purpose || 'Purpose')}</h4>
                      <div>${act.purpose_html}</div>
                    </div>
                  ` : ''}
                  ${act.preparation_html ? `
                    <div class="fa-meta-box fa-prep-box">
                      <h4>🛠️ ${escapeHtml(t.preparation || 'Preparation')}</h4>
                      <div>${act.preparation_html}</div>
                    </div>
                  ` : ''}
                </div>
              ` : ''}

              ${filesHtml}
              ${processHtml}
              ${act.notes_html ? `
                <div class="fa-act-notes">
                  <h4>📝 ${escapeHtml(t.facilitator_notes || 'Facilitator Notes')}</h4>
                  <div>${act.notes_html}</div>
                </div>
              ` : ''}
            </article>
          `;
        }).join('');

        return `
          <section class="fa-stage-section">
            <header class="fa-stage-header">
              <span class="fa-stage-step-pill">${stage.number}</span>
              <h2 class="fa-stage-heading">${escapeHtml(stage.icon)} ${escapeHtml(stage.title)}</h2>
            </header>
            ${stage.description_html ? `<div class="fa-stage-desc">${stage.description_html}</div>` : ''}
            ${activitiesHtml}
          </section>
        `;
      }).join('');

      const checklistSlidesHtml = session.slides.length > 0 ? `
        <div class="fa-checklist-group">
          <h4>📽️ ${escapeHtml(t.launch_slides || 'Launch Full Slide Deck')}</h4>
          <p><a href="${escapeHtml(sanitizeUrl(session.slidesUrl))}" target="_blank" rel="noopener">${escapeHtml(mod.title || 'Slide Deck')} (${session.slides.length} ${escapeHtml(session.slides.length === 1 ? (t.deck || 'deck') : (t.decks || 'decks'))}) ↗</a></p>
        </div>
      ` : '';

      const checklistWorksheetsHtml = session.worksheets.length > 0 ? `
        <div class="fa-checklist-group">
          <h4>📄 ${escapeHtml(t.worksheets_heading || 'Printable Worksheets')}</h4>
          <ul>${session.worksheets.map(w => `<li><a href="${escapeHtml(sanitizeUrl(w.print_worksheet_url))}" target="_blank" rel="noopener">${escapeHtml(w.title)}</a> <span class="fa-check-ctx">(${escapeHtml(w.contexts.join(', '))})</span></li>`).join('')}</ul>
        </div>
      ` : '';

      const checklistCardsHtml = session.cards.length > 0 ? `
        <div class="fa-checklist-group">
          <h4>🎴 ${escapeHtml(t.cards_heading || 'Printable Card Sets')}</h4>
          <ul>${session.cards.map(c => `<li><a href="${escapeHtml(sanitizeUrl(c.print_cards_url))}" target="_blank" rel="noopener">${escapeHtml(c.title)}</a> <span class="fa-check-ctx">(${escapeHtml(c.contexts.join(', '))})</span></li>`).join('')}</ul>
        </div>
      ` : '';

      const checklistFilesHtml = session.files.length > 0 ? `
        <div class="fa-checklist-group">
          <h4>📁 ${escapeHtml(t.files_heading || 'Attached Activity Files')}</h4>
          <ul>${session.files.map(f => `<li><a href="${escapeHtml(sanitizeUrl(f.url))}" target="_blank" rel="noopener">${escapeHtml(f.title)}</a> <span class="fa-check-ctx">(${escapeHtml(f.activityTitle)})</span></li>`).join('')}</ul>
        </div>
      ` : '';

      const hasChecklist = checklistSlidesHtml || checklistWorksheetsHtml || checklistCardsHtml || checklistFilesHtml;

      agendaBody.innerHTML = `
        <header class="fa-doc-header">
          <div class="fa-doc-badges">
            <span class="collection-badge">${escapeHtml(t.agenda_doc_badge || "Facilitator's Agenda")}</span>
            <span class="element-pill">⏱️ ${escapeHtml(durText)}</span>
            <span class="element-pill">🧩 ${escapeHtml(actCountText)}</span>
          </div>
          <h1 class="fa-doc-title">${escapeHtml(mod.title || '')}</h1>
          ${mod.description ? `<p class="fa-doc-desc">${escapeHtml(mod.description)}</p>` : ''}
        </header>

        <section class="fa-timetable-section">
          <h2 class="fa-section-banner">📅 ${escapeHtml(t.agenda_timetable || 'Session Timetable')}</h2>
          <div class="fa-table-wrap">
            <table class="fa-timetable">
              <thead>
                <tr>
                  <th>${escapeHtml(t.agenda_col_stage || 'Stage')}</th>
                  <th>${escapeHtml(t.agenda_col_activity || 'Activity & Variations')}</th>
                  <th>${escapeHtml(t.agenda_col_duration || 'Est. Time')}</th>
                  <th>${escapeHtml(t.agenda_col_materials || 'Materials')}</th>
                </tr>
              </thead>
              <tbody>${timetableRows}</tbody>
              <tfoot>
                <tr>
                  <th colspan="2">${escapeHtml(t.est_total || 'Estimated Total')}</th>
                  <th class="fa-col-time">${escapeHtml(durText)}</th>
                  <th>${session.slides.length} 📽️ · ${session.cards.length} 🎴 · ${session.worksheets.length} 📄</th>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <div class="fa-stages-stream">${stagesHtml}</div>

        ${mod.extra_notes_html ? `
          <section class="fa-stage-section fa-extra-notes">
            <header class="fa-stage-header">
              <h2 class="fa-stage-heading">📝 ${escapeHtml(t.extra_notes_title || 'Additional Facilitator Notes')}</h2>
            </header>
            <div class="fa-stage-desc">${mod.extra_notes_html}</div>
          </section>
        ` : ''}

        ${hasChecklist ? `
          <section class="fa-checklist-section">
            <h2 class="fa-section-banner">🖨️ ${escapeHtml(t.agenda_materials_checklist || 'Session Materials & Print Checklist')}</h2>
            <div class="fa-checklist-grid">
              ${checklistSlidesHtml}
              ${checklistWorksheetsHtml}
              ${checklistCardsHtml}
              ${checklistFilesHtml}
            </div>
          </section>
        ` : ''}
      `;
    }

    function openFacilitatorAgenda({ triggerPrint = false, triggerBtn = null } = {}) {
      if (!agendaView || !builderView) return;
      lastAgendaTrigger = triggerBtn || document.activeElement;
      const session = computeSession();
      renderFacilitatorAgenda(session);

      builderView.hidden = true;
      agendaView.hidden = false;

      if (triggerPrint) {
        document.body.dataset.modulePrintMode = 'facilitator-agenda';
        setTimeout(() => window.print(), 150);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (btnFaBack) btnFaBack.focus();
      }
    }

    function closeFacilitatorAgenda() {
      if (!agendaView || !builderView) return;
      agendaView.hidden = true;
      builderView.hidden = false;
      delete document.body.dataset.modulePrintMode;
      if (lastAgendaTrigger && typeof lastAgendaTrigger.focus === 'function') {
        lastAgendaTrigger.focus();
      }
    }

    // Bind activity choice radios
    document.querySelectorAll('.module-activity-radio').forEach(radio => {
      radio.addEventListener('change', () => {
        const stepId = radio.dataset.stepId;
        if (!stepId) return;
        selectedActivityByStep[stepId] = radio.value;
        updateChoiceCardStates(stepId, radio.value);
        refreshOutputs();
      });
    });

    // Clicking anywhere on a choice activity card (outside interactive controls or subchoices) selects it
    document.querySelectorAll('.activity-embed-card[data-choice-step]').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('a, button, input, label, summary, details, .module-subchoices-box')) return;
        const radio = card.querySelector('.module-activity-radio');
        if (radio && !radio.checked) {
          radio.checked = true;
          radio.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
    });

    // Bind sub-choice variation radios
    document.querySelectorAll('.module-subchoice-radio').forEach(radio => {
      radio.addEventListener('change', () => {
        const stepId = radio.dataset.stepId;
        const slug = radio.dataset.activitySlug;
        const secNum = radio.dataset.section;
        if (!stepId || !slug || !secNum) return;

        const key = subchoiceKey(stepId, slug, secNum);
        selectedSubchoiceByKey[key] = parseInt(radio.value, 10) || 0;

        const optionsWrap = radio.closest('.module-subchoice-options');
        if (optionsWrap) {
          optionsWrap.querySelectorAll('.module-subchoice-card').forEach(optCard => {
            const optRadio = optCard.querySelector('.module-subchoice-radio');
            optCard.classList.toggle('is-selected', Boolean(optRadio && optRadio.checked));
          });
        }

        refreshOutputs();
      });
    });

    // Bind slide layout mode toggle
    document.querySelectorAll('input[name="module-slide-mode"]').forEach(radio => {
      radio.addEventListener('change', () => {
        if (radio.checked && (radio.value === 'linear' || radio.value === '2d')) {
          slideMode = radio.value;
          refreshOutputs();
        }
      });
    });

    // Guard disabled slide links
    slideLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        if (link.classList.contains('is-disabled')) {
          e.preventDefault();
        }
      });
    });

    // Bind agenda view / print controls
    if (btnBarAgenda) {
      btnBarAgenda.addEventListener('click', () => openFacilitatorAgenda({ triggerPrint: false, triggerBtn: btnBarAgenda }));
    }
    if (btnViewAgenda) {
      btnViewAgenda.addEventListener('click', () => openFacilitatorAgenda({ triggerPrint: false, triggerBtn: btnViewAgenda }));
    }
    if (btnPrintAgendaDirect) {
      btnPrintAgendaDirect.addEventListener('click', () => openFacilitatorAgenda({ triggerPrint: true, triggerBtn: btnPrintAgendaDirect }));
    }
    if (btnFaBack) {
      btnFaBack.addEventListener('click', closeFacilitatorAgenda);
    }
    if (btnFaPrint) {
      btnFaPrint.addEventListener('click', () => {
        document.body.dataset.modulePrintMode = 'facilitator-agenda';
        setTimeout(() => window.print(), 100);
      });
    }

    window.addEventListener('afterprint', () => {
      delete document.body.dataset.modulePrintMode;
    });

    // Initial render
    refreshOutputs();
  });
})();
