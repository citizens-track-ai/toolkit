// Sveltia CMS Custom Live Preview Template for Content Items
// Supports Live Page View and Interactive 3D Two-Sided Cards

if (typeof CMS !== 'undefined') {
  const { useState } = CMS.React;

  CMS.registerPreviewStyle('/css/toolkit.css');

  // Deep normalization of Immutable Maps/Lists to standard JS Objects/Arrays
  function normalize(val) {
    if (!val) return val;
    if (typeof val.toJS === 'function') return val.toJS();
    if (typeof val.get === 'function') {
      const entries = val.entries ? Array.from(val.entries()) : [];
      if (entries.length > 0) {
        const obj = {};
        entries.forEach(([k, v]) => { obj[k] = normalize(v); });
        return obj;
      }
    }
    if (Array.isArray(val)) return val.map(normalize);
    if (typeof val === 'object') {
      const obj = {};
      Object.keys(val).forEach(k => { obj[k] = normalize(val[k]); });
      return obj;
    }
    return val;
  }

  function renderMarkdown(md) {
    if (md == null || md === '') return '';
    const str = String(md);
    try {
      if (typeof marked !== 'undefined') {
        const parsed = typeof marked.parse === 'function'
          ? marked.parse(str, { breaks: true, gfm: true })
          : marked(str);
        if (typeof DOMPurify !== 'undefined' && typeof DOMPurify.sanitize === 'function') {
          return DOMPurify.sanitize(parsed);
        }
        return parsed;
      }
    } catch (err) {
      console.warn('Markdown parsing error in preview:', err);
    }
    return str.replace(/\n/g, '<br/>');
  }

  const ContentItemPreview = ({ entry }) => {
    const [viewMode, setViewMode] = useState('page'); // 'page' | 'cards'
    const [flippedCards, setFlippedCards] = useState({});

    const rawData = entry.get('data');
    const data = normalize(rawData) || {};
    const title = data.title || 'Untitled Content Item';
    const formats = Array.isArray(data.formats) ? data.formats : ['slides', 'cards', 'worksheets'];
    const allowSlides = formats.includes('slides');
    const allowCards = formats.includes('cards');
    const allowWorksheets = formats.includes('worksheets');
    const allowCanvas = formats.includes('canvas');
    const activeViewMode = (!allowCards && viewMode === 'cards') ? 'page' : viewMode;
    const overview = data.facilitator_overview || '';
    const elements = Array.isArray(data.elements) ? data.elements : [];
    const guidance = data.adaptation_guidance || '';

    const toggleCard = (idx) => {
      setFlippedCards(prev => ({ ...prev, [idx]: !prev[idx] }));
    };

    const flipAllCards = () => {
      const allFlipped = Object.values(flippedCards).filter(Boolean).length === elements.length;
      const nextState = {};
      elements.forEach((_, idx) => {
        nextState[idx] = !allFlipped;
      });
      setFlippedCards(nextState);
    };

    return html`
      <div class="main-wrapper" style="padding: 1rem 1.25rem 3rem;">
        <!-- View Switcher Toolbar inside CMS Preview -->
        <div class="view-switcher-bar" style="position: static; margin-bottom: 1.5rem;">
          <div class="view-tabs">
            <button 
              type="button" 
              class="view-tab ${activeViewMode === 'page' ? 'active' : ''}" 
              onClick=${() => setViewMode('page')}
            >
              📄 Page View
            </button>
            ${allowCards && html`
              <button 
                type="button" 
                class="view-tab ${activeViewMode === 'cards' ? 'active' : ''}" 
                onClick=${() => setViewMode('cards')}
              >
                🎴 Two-Sided Cards
              </button>
            `}
          </div>

          ${activeViewMode === 'cards' && html`
            <div class="view-actions">
              <button type="button" class="action-btn" onClick=${flipAllCards}>
                ↺ Flip All Cards
              </button>
            </div>
          `}
        </div>

        <!-- (a) PAGE VIEW -->
        ${activeViewMode === 'page' && html`
          <div class="view-section active">
            <article class="page-header" style="margin-bottom: 1.5rem;">
              <div style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                <span class="collection-badge" style="background: var(--color-primary-light); color: var(--color-primary-dark);">Content Item Preview</span>
                ${allowSlides && html`<span class="element-pill" style="background: rgba(64, 169, 255, 0.14); color: var(--ct-color-fjord);">📽️ Slides</span>`}
                ${allowCards && html`<span class="element-pill" style="background: rgba(0, 216, 180, 0.14); color: #006655;">🎴 Cards</span>`}
                ${allowWorksheets && html`<span class="element-pill" style="background: #f1f5f9; color: var(--color-slate);">📄 Worksheet</span>`}
                ${allowCanvas && html`<span class="element-pill" style="background: rgba(139, 92, 246, 0.14); color: #5b21b6;">🖼️ Canvas</span>`}
              </div>
              <h1 class="page-title" style="margin-top: 0.5rem;">${title}</h1>

              ${overview && html`
                <div class="facilitator-box">
                  <div class="facilitator-box-label">Facilitator Overview</div>
                  <div class="facilitator-box-text" dangerouslySetInnerHTML=${{ __html: renderMarkdown(overview) }} />
                </div>
              `}
            </article>

            <div class="elements-stream">
              ${elements.map((el, idx) => {
      const elTitle = (el.title || '').trim();
      const elContent = (el.content || el.text || '').trim();
      const elReveal = (el.reveal || '').trim();
      const elSource = (el.source || el.citation || '').trim();
      const elNotes = (el.facilitator_notes || el.notes || '').trim();
      const hasNotesCol = Boolean(elNotes || elSource);

      return html`
                  <article key=${idx} class="element-block content-element-block ${allowCanvas ? 'is-canvas' : ''} ${hasNotesCol ? '' : 'no-facilitator-notes'}">
                    <div class="content-element-main">
                      ${elTitle && html`<h2 class="content-element-title">${elTitle}</h2>`}

                      ${el.image && html`
                        <figure class="element-image-figure">
                          <img src=${el.image} alt=${el.image_alt || ''} class="element-image" />
                          ${(el.image_alt || el.image_attribution) && html`
                            <figcaption class="element-image-caption">
                              ${el.image_alt && html`<span class="image-alt-text">${el.image_alt}</span>`}
                              ${el.image_attribution && html`<span class="image-attribution-text">${el.image_alt ? ' — ' : ''}Credit: ${el.image_attribution}</span>`}
                            </figcaption>
                          `}
                        </figure>
                      `}

                      ${elContent && html`
                        <div class="content-element-body" dangerouslySetInnerHTML=${{ __html: renderMarkdown(elContent) }} />
                      `}

                      ${elReveal && html`
                        <div class="element-reveal-block">
                          <details class="element-reveal-details">
                            <summary>Extra Information</summary>
                            <div class="element-reveal-body" dangerouslySetInnerHTML=${{ __html: renderMarkdown(elReveal) }} />
                          </details>
                        </div>
                      `}
                    </div>

                    <aside class="content-element-notes-col">
                      ${elNotes && html`
                        <div class="element-notes-box">
                          <div class="element-notes-label">Facilitator Notes</div>
                          <div class="element-notes-content" dangerouslySetInnerHTML=${{ __html: renderMarkdown(elNotes) }} />
                        </div>
                      `}
                      ${elSource && html`
                        <div class="element-source-block">
                          <div class="element-source-label">Source</div>
                          <div class="element-source-content" dangerouslySetInnerHTML=${{ __html: renderMarkdown(elSource) }} />
                        </div>
                      `}
                    </aside>
                  </article>
                `;
    })}
            </div>

            ${guidance && html`
              <div class="guidance-box">
                <div class="guidance-header">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                  Adaptation & Localisation Guidance
                </div>
                <div class="guidance-content" dangerouslySetInnerHTML=${{ __html: renderMarkdown(guidance) }} />
              </div>
            `}
          </div>
        `}

        <!-- (c) TWO-SIDED CARDS VIEW -->
        ${activeViewMode === 'cards' && html`
          <div class="view-section active">
            <div class="cards-intro-bar">
              <div class="cards-intro-text">
                <span>Click any card below to 3D flip between <strong>Front</strong> and <strong>Back</strong>.</span>
              </div>
            </div>

            <div class="cards-grid">
              ${elements.map((el, idx) => {
      const isFlipped = !!flippedCards[idx];
      const elTitle = (el.title || '').trim();
      const elContent = (el.content || el.text || '').trim();
      const elReveal = (el.reveal || '').trim();
      const hasReveal = Boolean(elReveal);
      const fallbackTitle = !elTitle && !hasReveal && elContent
        ? elContent.replace(/\r\n/g, '\n').split('\n').map(l => l.trim()).find(Boolean) || ''
        : '';
      const displayTitle = elTitle || fallbackTitle;
      const isCanvasImageCard = Boolean(allowCanvas && el.image);

      return html`
                  <div 
                    key=${idx} 
                    class="card-3d-wrapper ${isCanvasImageCard ? 'card-canvas' : ''} ${isFlipped ? 'is-flipped' : ''}" 
                    onClick=${() => toggleCard(idx)}
                  >
                    <div class="card-3d-inner">
                      <!-- FRONT -->
                      <div class="card-face card-face-front ${isCanvasImageCard ? 'card-face-front-canvas' : (hasReveal ? '' : 'card-front-info')}">
                        ${isCanvasImageCard ? html`
                          <div class="card-canvas-front-wrap">
                            <img src=${el.image} alt=${el.image_alt || displayTitle || 'Canvas visual'} class="card-canvas-front-image" />
                            ${el.image_attribution && html`<div class="card-canvas-front-caption">Credit: ${el.image_attribution}</div>`}
                          </div>
                          <span class="card-canvas-flip-overlay">Click to flip ↺</span>
                        ` : html`
                          <div class="card-face-header">
                            <span class="element-pill-spacer"></span>
                            <span class="card-flip-prompt">Click to flip ↺</span>
                          </div>

                          <div class="card-face-body">
                            ${hasReveal ? html`
                              ${displayTitle && html`<div class="card-main-title">${displayTitle}</div>`}
                              ${elContent && html`<div class="card-front-body-text" dangerouslySetInnerHTML=${{ __html: renderMarkdown(elContent) }} />`}
                              ${el.image && html`
                                <div class="card-front-image-wrap">
                                  <img src=${el.image} alt=${el.image_alt || 'Card visual'} class="card-front-image" />
                                </div>
                              `}
                            ` : html`
                              <div class="card-info-front-content">
                                ${displayTitle && html`<div class="card-front-title"><h3>${displayTitle}</h3></div>`}
                                ${el.image && html`
                                  <div class="card-front-image-wrap">
                                    <img src=${el.image} alt=${el.image_alt || 'Card visual'} class="card-front-image" />
                                  </div>
                                `}
                              </div>
                            `}
                          </div>

                          <div class="card-face-footer">
                            <span class="card-flip-btn">${hasReveal ? 'Flip to Reveal →' : 'Flip to Details →'}</span>
                          </div>
                        `}
                      </div>

                      <!-- BACK -->
                      <div class="card-face card-face-back ${isCanvasImageCard ? 'card-face-back-canvas' : ''}">
                        <div class="card-face-header">
                          <span class="element-pill" style="background: rgba(0, 68, 124, 0.1); color: var(--ct-color-fjord); border: 1px solid rgba(0, 68, 124, 0.2);">
                            ${isCanvasImageCard ? 'Canvas' : (hasReveal ? 'Extra Information' : 'Details')}
                          </span>
                          <span class="card-flip-prompt">Click to flip ↺</span>
                        </div>

                        <div class="card-face-body">
                          ${isCanvasImageCard ? html`
                            ${displayTitle && html`<h3 class="card-back-title">${displayTitle}</h3>`}
                            ${elContent && html`<div class="card-back-text" dangerouslySetInnerHTML=${{ __html: renderMarkdown(elContent) }} />`}
                            ${hasReveal && html`
                              <div class="card-back-reveal">
                                <div class="card-back-reveal-label">Extra Information</div>
                                <div dangerouslySetInnerHTML=${{ __html: renderMarkdown(elReveal) }} />
                              </div>
                            `}
                          ` : (hasReveal ? html`
                            <div class="card-back-text" dangerouslySetInnerHTML=${{ __html: renderMarkdown(elReveal) }} />
                          ` : (elContent && html`
                            <div class="card-back-text" dangerouslySetInnerHTML=${{ __html: renderMarkdown(elContent) }} />
                          `))}
                        </div>

                        <div class="card-face-footer">
                          <span class="card-flip-btn">← Flip to Front</span>
                        </div>
                      </div>
                    </div>
                  </div>
                `;
    })}
            </div>
          </div>
        `}
      </div>
    `;
  };

  function formatAgendaDuration(min, max) {
    if (min === max) {
      return `${min} ${min === 1 ? 'min' : 'mins'}`;
    }
    return `${min}–${max} mins`;
  }

  function buildAgendaModel(rawAgenda, selectedOptions) {
    if (!Array.isArray(rawAgenda) || rawAgenda.length === 0) return null;

    const sectionMap = new Map();
    rawAgenda.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') return;
      const parsedSec = parseInt(raw.section, 10);
      const section = Number.isFinite(parsedSec) && parsedSec > 0 ? parsedSec : idx + 1;
      const parsedMin = parseInt(raw.min_time, 10);
      const minTime = Number.isFinite(parsedMin) && parsedMin >= 0 ? parsedMin : 0;
      const parsedMax = parseInt(raw.max_time, 10);
      const maxTime = Number.isFinite(parsedMax) ? Math.max(minTime, parsedMax) : minTime;
      let contentItems = [];
      if (Array.isArray(raw.content_items)) {
        contentItems = raw.content_items.map(s => String(s || '').trim()).filter(Boolean);
      } else if (raw.content_items != null && String(raw.content_items).trim() !== '') {
        contentItems = [String(raw.content_items).trim()];
      }
      const normalized = {
        section,
        title: raw.title || 'Untitled Agenda Entry',
        description: raw.description || '',
        facilitatorNotes: raw.facilitator_notes || raw.facilitators_notes || '',
        minTime,
        maxTime,
        contentItems
      };
      if (!sectionMap.has(section)) {
        sectionMap.set(section, []);
      }
      sectionMap.get(section).push(normalized);
    });

    const sortedSectionNums = Array.from(sectionMap.keys()).sort((a, b) => a - b);
    if (sortedSectionNums.length === 0) return null;

    let selectedMin = 0;
    let selectedMax = 0;
    let overallMin = 0;
    let overallMax = 0;
    let choiceCount = 0;
    let hasTimeVariance = false;
    const selectedDecks = [];
    const seenDecks = new Set();

    const sections = sortedSectionNums.map((secNum) => {
      const entries = sectionMap.get(secNum);
      const rawChoice = selectedOptions[secNum];
      const activeIdx = (typeof rawChoice === 'number' && rawChoice >= 0 && rawChoice < entries.length) ? rawChoice : 0;
      const activeEntry = entries[activeIdx];

      selectedMin += activeEntry.minTime;
      selectedMax += activeEntry.maxTime;
      activeEntry.contentItems.forEach((slug) => {
        if (!seenDecks.has(slug)) {
          seenDecks.add(slug);
          selectedDecks.push(slug);
        }
      });

      let secMin = entries[0].minTime;
      let secMax = entries[0].maxTime;
      if (entries.length > 1) {
        choiceCount += 1;
        entries.forEach((ent) => {
          if (ent.minTime < secMin) secMin = ent.minTime;
          if (ent.maxTime > secMax) secMax = ent.maxTime;
          if (ent.minTime !== entries[0].minTime || ent.maxTime !== entries[0].maxTime) {
            hasTimeVariance = true;
          }
        });
      }
      overallMin += secMin;
      overallMax += secMax;

      return { number: secNum, entries, activeIdx };
    });

    return {
      sections,
      stepCount: sections.length,
      choiceCount,
      selectedMin,
      selectedMax,
      overallMin,
      overallMax,
      hasTimeVariance,
      selectedDecks
    };
  }

  const ActivityPreview = ({ entry }) => {
    const [selectedOptions, setSelectedOptions] = useState({});

    const rawData = entry.get('data');
    const data = normalize(rawData) || {};
    const title = data.title || 'Untitled Activity';
    const duration = data.duration || {};
    const license = data.license || {};
    const creators = Array.isArray(data.creators) ? data.creators : [];
    const files = Array.isArray(data.files) ? data.files : [];
    const purpose = data.purpose || '';
    const preparation = data.preparation || '';
    const agendaModel = buildAgendaModel(data.agenda, selectedOptions);
    const body = data.body || '';

    const selectOption = (secNum, optIdx) => {
      setSelectedOptions(prev => ({ ...prev, [secNum]: optIdx }));
    };

    return html`
      <div class="main-wrapper" style="padding: 1.5rem 1.75rem 3rem;">
        <nav class="breadcrumbs" style="margin-bottom: 1.5rem;">
          <span>Home</span>
          <span>/</span>
          <span>Activities</span>
          <span>/</span>
          <strong>${title}</strong>
        </nav>

        <article class="page-header" style="margin-bottom: 2rem;">
          <div style="display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.5rem; flex-wrap: wrap;">
            <span class="collection-badge" style="background: #e0f2fe; color: #0369a1;">Activity</span>
            ${(duration.min || duration.max) && html`
              <span class="element-pill" style="background: #f1f5f9; color: var(--color-dark);">
                ⏱️ ${duration.min || 15}-${duration.max || 45} mins
              </span>
            `}
            ${license.name && html`
              <span class="element-pill" style="background: #ecfdf5; color: #047857;">
                ⚖️ ${license.name}
              </span>
            `}
          </div>

          <h1 class="page-title">${title}</h1>

          ${creators.length > 0 && html`
            <div style="font-size: 0.9rem; color: var(--color-slate); margin-top: 0.75rem; display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center;">
              <strong style="color: var(--color-muted); font-size: 0.85rem;">Attribution:</strong>
              ${creators.map((c, idx) => {
      const cName = typeof c === 'string' ? c : (c.name || 'Unknown');
      const cUrl = typeof c === 'object' ? c.url : '';
      const cRole = typeof c === 'object' ? c.role : '';
      return html`
                  <span key=${idx} class="element-pill" style="background: #f1f5f9; color: var(--color-dark); padding: 0.25rem 0.65rem; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 0.35rem;">
                    ${cUrl ? html`<a href=${cUrl} target="_blank" rel="noopener" style="font-weight: 700; color: var(--color-primary);">${cName}</a>` : html`<strong style="color: var(--color-dark);">${cName}</strong>`}
                    ${cRole && html`<span style="color: var(--color-muted); font-size: 0.75rem;">(${cRole})</span>`}
                  </span>
                `;
    })}
            </div>
          `}
        </article>

        ${files.length > 0 && html`
          <div class="element-block" style="margin-bottom: 2rem;">
            <div class="element-block-header">
              <span class="element-pill" style="background: #e0f2fe; color: #0369a1;">📁 Files & Attached Resources</span>
            </div>
            <div class="element-block-content">
              <div style="display: flex; flex-direction: column; gap: 0.75rem;">
                ${files.map((f, idx) => {
      const target = f.file || f.url || '';
      const cleanPath = target.split('?')[0].split('#')[0];
      const ext = cleanPath.includes('.') ? cleanPath.split('.').pop().toLowerCase() : '';
      const isPdf = ext === 'pdf';
      const isHtml = ext === 'html' || ext === 'htm';
      const isImage = ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif', 'avif'].includes(ext);
      const canPreview = isPdf || isHtml || isImage;

      return html`
                    <div key=${idx} style="display: flex; justify-content: space-between; align-items: center; padding: 0.75rem 1rem; background: var(--color-bg-alt); border-radius: var(--radius-sm); border: 1px solid var(--color-border); flex-wrap: wrap; gap: 0.75rem;">
                      <div style="min-width: 200px; flex: 1;">
                        <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                          <strong style="color: var(--color-dark);">${f.title || 'Untitled file'}</strong>
                          ${ext ? html`
                            <span class="element-pill" style="font-size: 0.68rem; padding: 0.15rem 0.4rem; background: #e2e8f0; color: #475569; font-weight: 700; text-transform: uppercase;">
                              ${ext}
                            </span>
                          ` : ''}
                        </div>
                        ${f.description && html`<div style="font-size: 0.85rem; color: var(--color-muted); margin-top: 0.2rem;">${f.description}</div>`}
                      </div>
                      <div style="display: flex; gap: 0.45rem; align-items: center; flex-wrap: wrap;">
                        ${canPreview ? html`
                          <span class="action-btn" style="font-size: 0.78rem; padding: 0.35rem 0.75rem; display: inline-flex; align-items: center; gap: 0.35rem;">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                            Preview Online
                          </span>
                        ` : ''}
                        ${f.file ? html`
                          <span class="action-btn primary" style="font-size: 0.78rem; padding: 0.35rem 0.75rem; display: inline-flex; align-items: center; gap: 0.35rem;">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                            Download
                          </span>
                        ` : f.url && !canPreview ? html`
                          <span class="action-btn" style="font-size: 0.78rem; padding: 0.35rem 0.75rem; display: inline-flex; align-items: center; gap: 0.35rem;">Open Link &rarr;</span>
                        ` : ''}
                      </div>
                    </div>
                  `;
    })}
              </div>
            </div>
          </div>
        `}

        ${purpose && html`
          <section class="element-block activity-section-block">
            <div class="element-block-header">
              <h2 class="activity-section-heading">
                <span class="element-pill" style="background: #dbeafe; color: #1e40af;">🎯 Purpose</span>
              </h2>
            </div>
            <div class="element-block-content activity-section-body" dangerouslySetInnerHTML=${{ __html: renderMarkdown(purpose) }} />
          </section>
        `}

        ${preparation && html`
          <section class="element-block activity-section-block">
            <div class="element-block-header">
              <h2 class="activity-section-heading">
                <span class="element-pill" style="background: #f3e8ff; color: #6b21a8;">🛠️ Preparation</span>
              </h2>
            </div>
            <div class="element-block-content activity-section-body" dangerouslySetInnerHTML=${{ __html: renderMarkdown(preparation) }} />
          </section>
        `}

        ${agendaModel && html`
          <section class="element-block agenda-block">
            <div class="element-block-header agenda-header">
              <div class="agenda-heading-group">
                <h2 class="agenda-heading">
                  <span class="agenda-heading-icon" aria-hidden="true">⏱️</span>
                  <span>Timed Agenda</span>
                </h2>
                <span class="element-pill agenda-steps-pill">
                  ${agendaModel.stepCount} ${agendaModel.stepCount === 1 ? 'step' : 'steps'}
                  ${agendaModel.choiceCount > 0 ? ` · ${agendaModel.choiceCount} ${agendaModel.choiceCount === 1 ? 'choice' : 'choices'}` : ''}
                </span>
              </div>

              <div class="agenda-header-controls">
                <div class="agenda-total-pill">
                  <span class="agenda-total-label">Total:</span>
                  <strong>${formatAgendaDuration(agendaModel.selectedMin, agendaModel.selectedMax)}</strong>
                  ${agendaModel.hasTimeVariance && html`
                    <span class="agenda-range-note">(across options: ${formatAgendaDuration(agendaModel.overallMin, agendaModel.overallMax)})</span>
                  `}
                </div>
                ${agendaModel.selectedDecks.length > 0 && html`
                  <span class="action-btn primary agenda-present-btn">
                    ▶ Present Linked Slides (${agendaModel.selectedDecks.length} ${agendaModel.selectedDecks.length === 1 ? 'deck' : 'decks'}) ↗
                  </span>
                `}
              </div>
            </div>

            <div class="element-block-content agenda-body">
              ${agendaModel.choiceCount > 0 && html`
                <p class="agenda-choice-hint">Select an option in choice sections to update total duration and linked slides.</p>
              `}

              <ol class="agenda-timeline" role="list">
                ${agendaModel.sections.map((sec) => {
      const isChoice = sec.entries.length > 1;
      return html`
                    <li key=${sec.number} class="agenda-step ${isChoice ? 'has-alternatives' : ''}">
                      <div class="agenda-step-marker" aria-hidden="true">${sec.number}</div>
                      <div class="agenda-step-content">
                        ${!isChoice ? (() => {
          const item = sec.entries[0];
          return html`
                            <article class="agenda-entry-card">
                              <div class="agenda-entry-header">
                                <div class="agenda-entry-title-wrap">
                                  <h3 class="agenda-entry-title">${item.title}</h3>
                                </div>
                                <span class="element-pill agenda-duration-pill">
                                  ⏱️ ${formatAgendaDuration(item.minTime, item.maxTime)}
                                </span>
                              </div>
                              ${item.description && html`
                                <div class="agenda-entry-desc" dangerouslySetInnerHTML=${{ __html: renderMarkdown(item.description) }} />
                              `}

                              ${item.facilitatorNotes && html`
                                <div class="agenda-notes-block">
                                  <details class="agenda-notes-details">
                                    <summary>
                                      <span class="agenda-notes-summary-label">Facilitator Notes</span>
                                    </summary>
                                    <div class="agenda-notes-body" dangerouslySetInnerHTML=${{ __html: renderMarkdown(item.facilitatorNotes) }} />
                                  </details>
                                </div>
                              `}
                              ${item.contentItems.length > 0 && html`
                                <div class="agenda-linked-items">
                                  <div class="agenda-linked-label">Linked content:</div>
                                  <div class="agenda-linked-list">
                                    ${item.contentItems.map((slug, sIdx) => html`
                                      <div key=${sIdx} class="agenda-content-chip">
                                        <div class="agenda-content-main">
                                          <span class="agenda-content-title">📑 ${slug}</span>
                                        </div>
                                        <div class="agenda-content-actions">
                                          <span class="agenda-content-action">🎴 Cards</span>
                                          <span class="agenda-content-action">📽️ Slides ↗</span>
                                        </div>
                                      </div>
                                    `)}
                                  </div>
                                </div>
                              `}
                            </article>
                          `;
        })() : html`
                          <fieldset class="agenda-alternatives-group">
                            <legend class="agenda-alternatives-legend">
                              <span class="agenda-legend-section">Section ${sec.number}</span>
                              <span class="element-pill agenda-choice-badge">Alternative options — choose 1 of ${sec.entries.length}</span>
                            </legend>
                            <div class="agenda-alternatives-grid" data-option-count=${sec.entries.length}>
                              ${sec.entries.map((opt, optIdx) => {
          const isSelected = sec.activeIdx === optIdx;
          const optLetter = optIdx < 26 ? String.fromCharCode(65 + optIdx) : String(optIdx + 1);
          const radioId = `preview-agenda-sec-${sec.number}-opt-${optIdx}`;
          return html`
                                  ${optIdx > 0 && html`<div class="agenda-or-divider" aria-hidden="true"><span>OR</span></div>`}
                                  <article
                                    key=${optIdx}
                                    class="agenda-option-card ${isSelected ? 'is-selected' : ''}"
                                    onClick=${(e) => { if (!e.target.closest('summary, details, a, button, input, label')) selectOption(sec.number, optIdx); }}
                                  >
                                    <div class="agenda-entry-header agenda-option-header">
                                      <div class="agenda-option-choice-row">
                                        <input
                                          type="radio"
                                          class="agenda-option-radio"
                                          id=${radioId}
                                          name=${`preview-agenda-sec-${sec.number}`}
                                          checked=${isSelected}
                                          onChange=${() => selectOption(sec.number, optIdx)}
                                        />
                                        <h3 class="agenda-entry-title">
                                          <label class="agenda-option-label" htmlFor=${radioId}>
                                            <span class="agenda-option-tag">Option ${optLetter}:</span>
                                            <span class="agenda-option-title-text">${opt.title}</span>
                                          </label>
                                        </h3>
                                      </div>
                                      <span class="element-pill agenda-duration-pill">
                                        ⏱️ ${formatAgendaDuration(opt.minTime, opt.maxTime)}
                                      </span>
                                    </div>
                                    ${opt.description && html`
                                      <div class="agenda-entry-desc" dangerouslySetInnerHTML=${{ __html: renderMarkdown(opt.description) }} />
                                    `}

                                    ${opt.facilitatorNotes && html`
                                      <div class="agenda-notes-block">
                                        <details class="agenda-notes-details">
                                          <summary>
                                            <span class="agenda-notes-summary-label">Facilitator Notes</span>
                                          </summary>
                                          <div class="agenda-notes-body" dangerouslySetInnerHTML=${{ __html: renderMarkdown(opt.facilitatorNotes) }} />
                                        </details>
                                      </div>
                                    `}
                                    ${opt.contentItems.length > 0 && html`
                                      <div class="agenda-linked-items">
                                        <div class="agenda-linked-label">Linked content:</div>
                                        <div class="agenda-linked-list">
                                          ${opt.contentItems.map((slug, sIdx) => html`
                                            <div key=${sIdx} class="agenda-content-chip">
                                              <div class="agenda-content-main">
                                                <span class="agenda-content-title">📑 ${slug}</span>
                                              </div>
                                              <div class="agenda-content-actions">
                                                <span class="agenda-content-action">🎴 Cards</span>
                                                <span class="agenda-content-action">📽️ Slides ↗</span>
                                              </div>
                                            </div>
                                          `)}
                                        </div>
                                      </div>
                                    `}
                                  </article>
                                `;
        })}
                            </div>
                          </fieldset>
                        `}
                      </div>
                    </li>
                  `;
    })}
              </ol>
            </div>
          </section>
        `}

        ${body && body.trim() && html`
          <div class="element-block" style="margin-bottom: 2.5rem;">
            <div 
              class="element-block-content activity-body-container" 
              style="padding: 2.25rem 2.5rem; font-size: 1.05rem; line-height: 1.75;"
              dangerouslySetInnerHTML=${{ __html: renderMarkdown(body) }}
            />
          </div>
        `}
      </div>
    `;
  };

  const renderLinkedActivities = (items) => {
    if (!Array.isArray(items) || items.length === 0) return null;
    const renderActivityCard = (slug) => html`
      <div class="toolkit-embed-card activity-embed-card">
        <div class="embed-card-header">
          <div class="embed-badges">
            <span class="element-pill" style="background: rgba(255, 196, 64, 0.18); color: #7a5000; border: 1px solid rgba(255, 196, 64, 0.35); font-weight: 700;">Activity</span>
          </div>
        </div>
        <h4 class="embed-card-title"><a href="/activities/${slug}">📌 ${slug}</a></h4>
        <div class="embed-card-footer">
          <span class="action-btn-link">Open Activity & Instructions &rarr;</span>
        </div>
      </div>
    `;

    return html`
      <div class="module-activities-list">
        <div class="module-activities-label">Linked Activities</div>
        <ol class="module-activity-steps">
          ${items.map((entry, idx) => {
      if (!entry || typeof entry !== 'object') return null;
      const isChoice = entry.type === 'choice';
      const slugs = isChoice
        ? (Array.isArray(entry.activities) ? entry.activities.filter(Boolean) : [])
        : (entry.activity ? [entry.activity] : []);
      if (slugs.length === 0) return null;

      return html`
              <li key=${idx} class="module-activity-step ${isChoice ? 'is-choice' : ''}">
                <div class="module-step-marker">${idx + 1}</div>
                <div class="module-step-body">
                  ${isChoice ? html`
                    <div class="module-choice-group">
                      <div class="module-choice-header">
                        <span class="module-choice-badge">Choice — choose 1 of ${slugs.length}</span>
                        ${entry.label && html`<strong class="module-choice-title">${entry.label}</strong>`}
                      </div>
                      ${entry.note && html`<p class="module-step-note">${entry.note}</p>`}
                      <div class="module-choice-options">
                        ${slugs.map((slug, sIdx) => html`
                          ${sIdx > 0 && html`<div class="module-choice-or"><span>OR</span></div>`}
                          ${renderActivityCard(slug)}
                        `)}
                      </div>
                    </div>
                  ` : html`
                    ${entry.note && html`<p class="module-step-note">${entry.note}</p>`}
                    ${renderActivityCard(slugs[0])}
                  `}
                </div>
              </li>
            `;
    })}
        </ol>
      </div>
    `;
  };

  const ModulePreview = ({ entry }) => {
    const rawData = entry.get('data');
    const data = normalize(rawData) || {};
    const title = data.title || 'Untitled Module';
    const status = data.status || '';
    const status_notes = data.status_notes || '';
    const description = data.description || '';
    const welcome = data.welcome || '';
    const welcomeActivities = Array.isArray(data.welcome_activities) ? data.welcome_activities : [];
    const learning = data.learning || '';
    const learningActivities = Array.isArray(data.learning_activities) ? data.learning_activities : [];
    const discussion = data.discussion || '';
    const discussionActivities = Array.isArray(data.discussion_activities) ? data.discussion_activities : [];
    const action = data.action || '';
    const actionActivities = Array.isArray(data.action_activities) ? data.action_activities : [];
    const body = data.body || '';

    const isPlanned = status === 'Planned';

    return html`
      <div class="main-wrapper" style="padding: 1.5rem 1.75rem 3rem;">
        <nav class="breadcrumbs" style="margin-bottom: 1.5rem;">
          <span>Home</span>
          <span>/</span>
          <span>Modules</span>
          <span>/</span>
          <strong>${title}</strong>
        </nav>

        <article class="page-header" style="margin-bottom: 2rem;">
          <div style="display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.5rem; flex-wrap: wrap;">
            <span class="collection-badge" style="background: rgba(255, 95, 111, 0.15); color: #9c0018; font-weight: 700;">Workshop Module</span>
            ${status && html`<span class="module-status-badge status-${status.toLowerCase()}">${status}</span>`}
            ${status_notes && html`<span class="module-status-notes">⏰ ${status_notes}</span>`}
            ${!isPlanned ? html`<span class="element-pill" style="background: #f1f5f9; color: var(--color-slate); font-weight: 600;">4 Sections</span>` : ''}
          </div>
          <h1 class="page-title">${title}</h1>
          ${description && html`<p style="font-size: 1.1rem; color: var(--color-slate); margin: 0; line-height: 1.6;">${description}</p>`}
        </article>

        ${isPlanned ? html`
          <div class="module-coming-soon-card">
            <div class="coming-soon-icon-wrap" aria-hidden="true">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
            </div>
            <div class="coming-soon-content">
              <span class="coming-soon-pill">Module In Development</span>
              <h2 class="coming-soon-title">Coming Soon</h2>
              ${status_notes && html`<p class="coming-soon-target">Expected availability: <strong>${status_notes}</strong></p>`}
              <p class="coming-soon-desc">
                This workshop module is currently being authored and prepared for community assembly trials. The complete session agenda, facilitation guidance, and interactive activity materials will be available here soon.
              </p>
            </div>
          </div>
        ` : html`
          <!-- Section Navigation Pills in Preview -->
          <div class="module-nav-bar" style="margin-bottom: 1.5rem;">
            <span class="module-nav-label">Module Structure:</span>
            <div class="module-nav-links">
              <span class="module-nav-btn"><span class="step-num">1</span> 👋 Welcome</span>
              <span class="module-nav-btn"><span class="step-num">2</span> 💡 Learning</span>
              <span class="module-nav-btn"><span class="step-num">3</span> 💬 Discussion</span>
              <span class="module-nav-btn"><span class="step-num">4</span> ⚡ Action</span>
            </div>
          </div>

          <div class="module-sections-stream">
            <!-- 1. WELCOME -->
            <section class="module-section-card">
              <div class="module-section-header">
                <span class="section-step-pill">Section 1</span>
                <h2 class="module-section-title">👋 Welcome</h2>
              </div>
              <div class="module-section-content">
                ${welcome ? html`<div dangerouslySetInnerHTML=${{ __html: renderMarkdown(welcome) }} />` : (!welcomeActivities.length && html`<p style="color: #94a3b8; font-style: italic;">No welcome notes added yet.</p>`)}
                ${renderLinkedActivities(welcomeActivities)}
              </div>
            </section>

            <!-- 2. LEARNING -->
            <section class="module-section-card">
              <div class="module-section-header">
                <span class="section-step-pill learning">Section 2</span>
                <h2 class="module-section-title">💡 Learning</h2>
              </div>
              <div class="module-section-content">
                ${learning ? html`<div dangerouslySetInnerHTML=${{ __html: renderMarkdown(learning) }} />` : (!learningActivities.length && html`<p style="color: #94a3b8; font-style: italic;">No learning notes added yet.</p>`)}
                ${renderLinkedActivities(learningActivities)}
              </div>
            </section>

            <!-- 3. DISCUSSION -->
            <section class="module-section-card">
              <div class="module-section-header">
                <span class="section-step-pill discussion">Section 3</span>
                <h2 class="module-section-title">💬 Discussion</h2>
              </div>
              <div class="module-section-content">
                ${discussion ? html`<div dangerouslySetInnerHTML=${{ __html: renderMarkdown(discussion) }} />` : (!discussionActivities.length && html`<p style="color: #94a3b8; font-style: italic;">No discussion notes added yet.</p>`)}
                ${renderLinkedActivities(discussionActivities)}
              </div>
            </section>

            <!-- 4. ACTION -->
            <section class="module-section-card">
              <div class="module-section-header">
                <span class="section-step-pill action">Section 4</span>
                <h2 class="module-section-title">⚡ Action</h2>
              </div>
              <div class="module-section-content">
                ${action ? html`<div dangerouslySetInnerHTML=${{ __html: renderMarkdown(action) }} />` : (!actionActivities.length && html`<p style="color: #94a3b8; font-style: italic;">No action notes added yet.</p>`)}
                ${renderLinkedActivities(actionActivities)}
              </div>
            </section>

            ${body && html`
              <section class="module-section-card extra-notes">
                <div class="module-section-header">
                  <h2 class="module-section-title" style="font-size: 1.25rem;">📝 Additional Facilitator Notes</h2>
                </div>
                <div class="module-section-content" dangerouslySetInnerHTML=${{ __html: renderMarkdown(body) }} />
              </section>
            `}
          </div>
        `}
      </div>
    `;
  };

  CMS.registerPreviewTemplate('content_items', ContentItemPreview);
  CMS.registerPreviewTemplate('activities', ActivityPreview);
  CMS.registerPreviewTemplate('modules', ModulePreview);
}

// Sveltia CMS Locale Label Enhancer for custom & context-specific locales
(function () {
  const LOCALE_LABELS = {
    'en': 'English',
    'es': 'Español',
    'fr': 'Français',
    'de': 'Deutsch',
    'es-uy': 'Español (Uruguay)',
    'es-gb': 'Español (Reino Unido)'
  };

  function enhanceLocaleLabels() {
    document.querySelectorAll('[role="tab"], .sui.tab, button, option').forEach(el => {
      const text = el.textContent ? el.textContent.trim() : '';
      if (LOCALE_LABELS[text]) {
        el.textContent = LOCALE_LABELS[text];
      }
    });
  }

  const observer = new MutationObserver(() => {
    enhanceLocaleLabels();
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
    enhanceLocaleLabels();
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      observer.observe(document.body, { childList: true, subtree: true });
      enhanceLocaleLabels();
    });
  }
})();

