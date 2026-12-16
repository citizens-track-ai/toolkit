((root) => {
  'use strict';

  const DRAFT_STORAGE_KEY = 'ct_agenda_builder_draft_v1';
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const FIXED_STAGES = [
    { key: 'welcome',    code: 'w', number: 1, icon: '👋', title: 'Welcome' },
    { key: 'learning',   code: 'l', number: 2, icon: '💡', title: 'Learning' },
    { key: 'discussion', code: 'd', number: 3, icon: '💬', title: 'Discussion' },
    { key: 'action',     code: 'a', number: 4, icon: '⚡', title: 'Action' },
  ];
  const STAGE_MAP = new Map(FIXED_STAGES.map(s => [s.key, s]));
  const STAGE_CODE_TO_KEY = new Map(FIXED_STAGES.map(s => [s.code, s.key]));
  const catalogCache = new Map();

  function normalizeStageKey(key, fallback = 'learning') {
    if (key != null && key !== '') {
      const raw = String(key).trim().toLowerCase();
      if (STAGE_MAP.has(raw)) return raw;
      if (STAGE_CODE_TO_KEY.has(raw)) return STAGE_CODE_TO_KEY.get(raw);
      const match = raw.match(/\b(welcome|learning|discussion|action)\b/);
      if (match && STAGE_MAP.has(match[1])) return match[1];
    }
    return STAGE_MAP.has(fallback) ? fallback : 'learning';
  }

  function stageKeyToCode(key) {
    const norm = normalizeStageKey(key);
    const stageDef = STAGE_MAP.get(norm);
    return stageDef ? stageDef.code : 'l';
  }

  function inferActivityStage(catalog, activitySlug) {
    if (!catalog || !activitySlug) return 'learning';
    const mods = catalog.modules || [];
    for (let i = 0; i < mods.length; i++) {
      const mod = mods[i];
      const stages = (mod && mod.stages) || [];
      for (let j = 0; j < stages.length; j++) {
        const st = stages[j];
        const steps = (st && st.steps) || [];
        for (let k = 0; k < steps.length; k++) {
          const step = steps[k];
          if (step && Array.isArray(step.activities) && step.activities.includes(activitySlug)) {
            return normalizeStageKey(st.key);
          }
        }
      }
    }
    return 'learning';
  }

  function orderItemsByStage(items) {
    const buckets = new Map(FIXED_STAGES.map(s => [s.key, []]));
    (items || []).forEach((item) => {
      if (!item || !item.type || item.type === 'stage') return;
      const stage = normalizeStageKey(item.stage);
      item.stage = stage;
      buckets.get(stage).push(item);
    });
    const out = [];
    FIXED_STAGES.forEach((s) => {
      buckets.get(s.key).forEach(it => out.push(it));
    });
    return out;
  }

  function getDefaultStepDuration(entry) {
    if (!entry) return 0;
    if (entry.max_time != null && entry.max_time !== '') {
      const maxVal = Number(entry.max_time);
      if (Number.isFinite(maxVal)) return Math.max(0, Math.round(maxVal));
    }
    const minVal = Number(entry.min_time);
    return Number.isFinite(minVal) ? Math.max(0, Math.round(minVal)) : 0;
  }

  function getDefaultActivityDuration(act) {
    if (act && act.duration_max != null && Number(act.duration_max) > 0) {
      return Math.max(0, Math.round(Number(act.duration_max)));
    }
    if (act && act.duration_min != null && Number(act.duration_min) > 0) {
      return Math.max(0, Math.round(Number(act.duration_min)));
    }
    return 15;
  }

  function getDefaultChoiceIndex(sec) {
    if (!sec || !sec.is_choice || !Array.isArray(sec.entries) || sec.entries.length <= 1) {
      return 0;
    }
    let bestIdx = 0;
    let bestMax = -Infinity;
    let bestMin = -Infinity;
    sec.entries.forEach((entry, idx) => {
      const minT = Number(entry && entry.min_time) || 0;
      const maxRaw = (entry && entry.max_time != null) ? Number(entry.max_time) : minT;
      const maxT = Number.isFinite(maxRaw) ? maxRaw : minT;
      if (maxT > bestMax || (maxT === bestMax && minT > bestMin)) {
        bestMax = maxT;
        bestMin = minT;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }

  let uidCounter = 1;
  function nextUid() {
    uidCounter += 1;
    return `ag-${Date.now().toString(36)}-${uidCounter}`;
  }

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

  function formatHoursMinutes(totalMinutes, t = {}) {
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

  function formatDuration(minVal, maxVal, t = {}) {
    const min = Number.isFinite(Number(minVal)) ? Number(minVal) : 0;
    const max = Number.isFinite(Number(maxVal)) ? Number(maxVal) : min;
    const minUnit = t.min_singular || 'min';
    const minsUnit = t.min_plural || 'mins';
    if (min === max) {
      return `${min} ${min === 1 ? minUnit : minsUnit}`;
    }
    return `${min}–${max} ${minsUnit}`;
  }

  function formatTotalDuration(minVal, maxVal, t = {}) {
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

  async function fetchCatalog(catalogUrl, fallbackUrl) {
    const key = `${catalogUrl || ''}||${fallbackUrl || ''}`;
    if (catalogCache.has(key)) {
      return catalogCache.get(key);
    }
    const promise = (async () => {
      let res = null;
      try {
        res = await fetch(catalogUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } catch (err) {
        if (fallbackUrl && fallbackUrl !== catalogUrl) {
          res = await fetch(fallbackUrl);
          if (!res.ok) throw new Error(`HTTP ${res.status} (fallback)`);
        } else {
          throw err;
        }
      }
      return res.json();
    })();
    catalogCache.set(key, promise);
    try {
      return await promise;
    } catch (err) {
      catalogCache.delete(key);
      throw err;
    }
  }

  // Base64url helpers (works in browser & Node)
  function bytesToBase64Url(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    const b64 = (typeof btoa === 'function')
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function base64UrlToBytes(str) {
    let b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof atob === 'function') {
      const binary = atob(b64);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }

  async function readStreamBytes(stream) {
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }

  function compactState(state) {
    const ordered = orderItemsByStage(state.items || []);
    const items = ordered.map((item) => {
      if (!item || !item.type || item.type === 'stage') return null;
      const sg = stageKeyToCode(item.stage);
      if (item.type === 'activity') {
        const obj = { t: 'ac', sg, s: item.slug };
        if (item.moduleSlug) obj.ms = item.moduleSlug;
        if (item.stepId) obj.si = item.stepId;
        if (item.choices && Object.keys(item.choices).length > 0) obj.ch = item.choices;
        if (item.durations && Object.keys(item.durations).length > 0) obj.du = item.durations;
        if (Array.isArray(item.excludedSteps) && item.excludedSteps.length > 0) obj.ex = item.excludedSteps;
        if (item.excludedElements && Object.keys(item.excludedElements).length > 0) {
          const cleanEl = {};
          Object.keys(item.excludedElements).forEach((slug) => {
            const arr = item.excludedElements[slug];
            if (Array.isArray(arr) && arr.length > 0) cleanEl[slug] = arr;
          });
          if (Object.keys(cleanEl).length > 0) obj.el = cleanEl;
        }
        return obj;
      }
      if (item.type === 'content') {
        const obj = { t: 'cn', sg, s: item.slug, d: Number.isFinite(Number(item.duration)) ? Number(item.duration) : 15 };
        if (Array.isArray(item.excludedElements) && item.excludedElements.length > 0) obj.el = item.excludedElements;
        return obj;
      }
      if (item.type === 'break') {
        const obj = { t: 'br', sg, ti: item.title || 'Break', d: Number.isFinite(Number(item.duration)) ? Number(item.duration) : 15 };
        if (item.notes) obj.n = item.notes;
        if (item.showSlide === false) obj.sl = 0;
        return obj;
      }
      if (item.type === 'custom') {
        const obj = { t: 'cu', sg, ti: item.title || 'Custom Item', d: Number.isFinite(Number(item.duration)) ? Number(item.duration) : 15 };
        if (item.description) obj.ds = item.description;
        if (item.notes) obj.n = item.notes;
        if (item.showSlide) obj.sl = 1;
        return obj;
      }
      return null;
    }).filter(Boolean);

    const payload = {
      v: 1,
      ti: state.title || 'Workshop Agenda',
      st: state.startTime || '09:30',
      sm: state.slideMode === '2d' ? '2d' : 'linear',
      sb: state.showBreakdown ? 1 : 0,
      dv: state.includeDividers === false ? 0 : 1,
      it: items,
    };
    if (state.sourceModuleSlug) payload.ms = state.sourceModuleSlug;
    return payload;
  }

  function expandState(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.it)) return null;
    let legacyStageKey = '';
    const items = [];
    raw.it.forEach((entry) => {
      if (!entry || !entry.t) return;
      if (entry.t === 'st') {
        const candidate = entry.k || entry.ti || '';
        const match = String(candidate).toLowerCase().match(/\b(welcome|learning|discussion|action)\b/);
        legacyStageKey = entry.k
          ? normalizeStageKey(entry.k, legacyStageKey || 'learning')
          : (match ? match[1] : (legacyStageKey || 'learning'));
        return;
      }
      const itemStage = normalizeStageKey(entry.sg || legacyStageKey || 'learning');
      if (entry.t === 'ac' && entry.s) {
        items.push({
          uid: nextUid(),
          type: 'activity',
          stage: itemStage,
          slug: String(entry.s),
          moduleSlug: entry.ms ? String(entry.ms) : '',
          stepId: entry.si ? String(entry.si) : '',
          choices: (entry.ch && typeof entry.ch === 'object') ? { ...entry.ch } : {},
          durations: (entry.du && typeof entry.du === 'object') ? { ...entry.du } : {},
          excludedSteps: Array.isArray(entry.ex) ? entry.ex.map(String) : [],
          excludedElements: (entry.el && typeof entry.el === 'object') ? { ...entry.el } : {},
        });
        return;
      }
      if (entry.t === 'cn' && entry.s) {
        items.push({
          uid: nextUid(),
          type: 'content',
          stage: itemStage,
          slug: String(entry.s),
          duration: Math.max(0, Math.round(Number(entry.d) || 0)),
          excludedElements: Array.isArray(entry.el) ? entry.el.map(Number).filter(Number.isFinite) : [],
        });
        return;
      }
      if (entry.t === 'br') {
        items.push({
          uid: nextUid(),
          type: 'break',
          stage: itemStage,
          title: String(entry.ti || 'Break'),
          duration: Math.max(0, Math.round(Number(entry.d) || 0)),
          notes: String(entry.n || ''),
          showSlide: entry.sl !== 0,
        });
        return;
      }
      if (entry.t === 'cu') {
        items.push({
          uid: nextUid(),
          type: 'custom',
          stage: itemStage,
          title: String(entry.ti || 'Custom Item'),
          duration: Math.max(0, Math.round(Number(entry.d) || 0)),
          description: String(entry.ds || ''),
          notes: String(entry.n || ''),
          showSlide: Boolean(entry.sl),
        });
      }
    });

    return {
      title: String(raw.ti || 'Workshop Agenda'),
      startTime: /^\d{1,2}:\d{2}$/.test(String(raw.st || '')) ? String(raw.st) : '09:30',
      slideMode: raw.sm === '2d' ? '2d' : 'linear',
      showBreakdown: Boolean(raw.sb),
      includeDividers: raw.dv !== 0,
      sourceModuleSlug: raw.ms ? String(raw.ms) : '',
      items: orderItemsByStage(items),
    };
  }

  async function encodeAgenda(state) {
    const compact = compactState(state);
    const json = JSON.stringify(compact);
    const utf8 = new TextEncoder().encode(json);

    if (typeof CompressionStream === 'function') {
      try {
        const cs = new CompressionStream('deflate-raw');
        const writer = cs.writable.getWriter();
        writer.write(utf8);
        writer.close();
        const compressed = await readStreamBytes(cs.readable);
        return 'z:' + bytesToBase64Url(compressed);
      } catch (err) {
        // Fall through to plain base64url
      }
    }
    return 'u:' + bytesToBase64Url(utf8);
  }

  async function decodeAgenda(token) {
    if (!token || typeof token !== 'string') return null;
    try {
      let jsonText = '';
      if (token.startsWith('z:')) {
        if (typeof DecompressionStream !== 'function') return null;
        const bytes = base64UrlToBytes(token.slice(2));
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(bytes);
        writer.close();
        const decompressed = await readStreamBytes(ds.readable);
        jsonText = new TextDecoder().decode(decompressed);
      } else if (token.startsWith('u:')) {
        const bytes = base64UrlToBytes(token.slice(2));
        jsonText = new TextDecoder().decode(bytes);
      } else {
        // Attempt raw base64url JSON fallback
        const bytes = base64UrlToBytes(token);
        jsonText = new TextDecoder().decode(bytes);
      }
      const parsed = JSON.parse(jsonText);
      return expandState(parsed);
    } catch (err) {
      console.warn('Could not decode agenda permalink token:', err);
      return null;
    }
  }

  function buildEncodedTargetUrl(baseUrl, encodedToken, origin) {
    const cleanBase = baseUrl || '/';
    const resolvedOrigin = origin || (typeof window !== 'undefined' ? window.location.origin : 'https://example.org');
    const url = new URL(cleanBase, resolvedOrigin);
    url.searchParams.delete('a');
    url.hash = '';
    const candidateQuery = new URL(url.toString());
    candidateQuery.searchParams.set('a', encodedToken);
    if (candidateQuery.toString().length <= 1900) {
      return (baseUrl && !baseUrl.startsWith('http'))
        ? `${candidateQuery.pathname}${candidateQuery.search}`
        : candidateQuery.toString();
    }
    url.hash = `a=${encodeURIComponent(encodedToken)}`;
    return (baseUrl && !baseUrl.startsWith('http'))
      ? `${url.pathname}${url.search}${url.hash}`
      : url.toString();
  }

  function readEncodedParamFromLocation(loc) {
    const target = loc || (typeof window !== 'undefined' ? window.location : null);
    if (!target) return '';
    try {
      const u = new URL(target.href);
      const q = u.searchParams.get('a');
      if (q) return q;
      if (u.hash && u.hash.startsWith('#a=')) {
        return decodeURIComponent(u.hash.slice(3));
      }
    } catch (e) {}
    return '';
  }

  function createEmptyAgenda(title = 'Custom Workshop Agenda') {
    return {
      title,
      startTime: '09:30',
      slideMode: 'linear',
      showBreakdown: false,
      includeDividers: true,
      sourceModuleSlug: '',
      items: [],
    };
  }

  function buildAgendaFromModule(catalog, moduleSlug) {
    const mod = (catalog.modules || []).find(m => m.slug === moduleSlug);
    if (!mod) return createEmptyAgenda();

    const activitiesMap = (catalog && catalog.activities) || {};
    const items = [];
    (mod.stages || []).forEach((stage) => {
      if (!stage.steps || stage.steps.length === 0) return;
      const stageKey = normalizeStageKey(stage.key);
      stage.steps.forEach((step) => {
        const candidates = step.activities || [];
        if (candidates.length === 0) return;
        let actSlug = candidates[0] || '';
        if (step.is_choice && candidates.length > 1) {
          let bestMax = -Infinity;
          candidates.forEach((candSlug) => {
            const candAct = activitiesMap[candSlug];
            const candMax = candAct ? getDefaultActivityDuration(candAct) : 0;
            if (candMax > bestMax) {
              bestMax = candMax;
              actSlug = candSlug;
            }
          });
        }
        if (!actSlug) return;
        items.push({
          uid: nextUid(),
          type: 'activity',
          stage: stageKey,
          slug: actSlug,
          moduleSlug: mod.slug,
          stepId: step.step_id || '',
          choices: {},
          durations: {},
          excludedSteps: [],
          excludedElements: {},
        });
      });
    });

    return {
      title: mod.title || 'Workshop Agenda',
      startTime: '09:30',
      slideMode: 'linear',
      showBreakdown: false,
      includeDividers: true,
      sourceModuleSlug: mod.slug,
      items: orderItemsByStage(items),
    };
  }

  function buildAgendaFromActivity(catalog, activitySlug, initialChoices = {}, stageKey = '') {
    const act = (catalog.activities || {})[activitySlug];
    if (!act) return createEmptyAgenda();
    const resolvedStage = stageKey ? normalizeStageKey(stageKey) : inferActivityStage(catalog, act.slug);

    return {
      title: act.title || 'Activity Agenda',
      startTime: '00:00',
      slideMode: 'linear',
      showBreakdown: false,
      includeDividers: false,
      sourceModuleSlug: '',
      items: [
        {
          uid: nextUid(),
          type: 'activity',
          stage: resolvedStage,
          slug: act.slug,
          moduleSlug: '',
          stepId: '',
          choices: { ...initialChoices },
          durations: {},
          excludedSteps: [],
          excludedElements: {},
        },
      ],
    };
  }

  function buildAgendaFromContent(catalog, contentSlug, stageKey = '') {
    const cItem = (catalog.content || {})[contentSlug];
    if (!cItem) return createEmptyAgenda();
    const count = (cItem.elements || []).length;
    const resolvedStage = stageKey ? normalizeStageKey(stageKey) : 'learning';
    return {
      title: cItem.title || 'Workshop Session',
      startTime: '09:30',
      slideMode: 'linear',
      showBreakdown: false,
      includeDividers: false,
      sourceModuleSlug: '',
      items: [
        {
          uid: nextUid(),
          type: 'content',
          stage: resolvedStage,
          slug: cItem.slug,
          duration: Math.max(5, count * 3 || 15),
          excludedElements: [],
        },
      ],
    };
  }

  function getActiveEntryForSection(sec, item) {
    const entries = sec.entries || [];
    if (entries.length === 0) return { entry: null, optionIdx: 0, optionLetter: 'A' };
    let idx = sec.is_choice ? getDefaultChoiceIndex(sec) : 0;
    if (sec.is_choice && item.choices && item.choices[String(sec.number)] !== undefined) {
      const parsed = parseInt(item.choices[String(sec.number)], 10);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed < entries.length) {
        idx = parsed;
      }
    }
    return {
      entry: entries[idx] || entries[0],
      optionIdx: idx,
      optionLetter: LETTERS[idx] || String(idx + 1),
    };
  }

  function getStepDuration(item, stepKey, defaultMin) {
    if (item.durations && Object.prototype.hasOwnProperty.call(item.durations, stepKey)) {
      const val = Number(item.durations[stepKey]);
      if (Number.isFinite(val) && val >= 0) return Math.round(val);
    }
    return Math.max(0, Math.round(Number(defaultMin) || 0));
  }

  function computeTimeline(state, catalog) {
    const startMin = parseStartTime(state.startTime || '09:30');
    let cursor = startMin;
    const rows = [];
    const slideSequence = [];
    const worksheetsMap = new Map();
    const cardsMap = new Map();
    const filesList = [];
    const activitiesMap = (catalog && catalog.activities) || {};
    const contentMap = (catalog && catalog.content) || {};

    let activityCount = 0;
    let totalEnabledSlides = 0;
    let totalDecksCount = 0;

    function registerContentMaterials(cItem, contextTitle) {
      if (!cItem) return;
      if (cItem.has_worksheets || cItem.has_canvas) {
        if (!worksheetsMap.has(cItem.slug)) {
          worksheetsMap.set(cItem.slug, { ...cItem, contexts: [] });
        }
        const rec = worksheetsMap.get(cItem.slug);
        if (contextTitle && !rec.contexts.includes(contextTitle)) rec.contexts.push(contextTitle);
      }
      if (cItem.has_cards) {
        if (!cardsMap.has(cItem.slug)) {
          cardsMap.set(cItem.slug, { ...cItem, contexts: [] });
        }
        const rec = cardsMap.get(cItem.slug);
        if (contextTitle && !rec.contexts.includes(contextTitle)) rec.contexts.push(contextTitle);
      }
    }

    const stageSummaries = {};
    const buckets = new Map(FIXED_STAGES.map(s => [s.key, []]));
    (state.items || []).forEach((item, itemIdx) => {
      if (!item || !item.type || item.type === 'stage') return;
      const stKey = normalizeStageKey(item.stage);
      buckets.get(stKey).push({ item, itemIdx });
    });

    const populatedStagesCount = FIXED_STAGES.reduce((acc, s) => acc + (buckets.get(s.key).length > 0 ? 1 : 0), 0);
    const emitStageHeaders = populatedStagesCount > 1 || Boolean(state.sourceModuleSlug);

    FIXED_STAGES.forEach((stageDef) => {
      const bucket = buckets.get(stageDef.key);
      if (!bucket || bucket.length === 0) {
        stageSummaries[stageDef.key] = { startMin: cursor, endMin: cursor, duration: 0, itemCount: 0 };
        return;
      }

      const currentStage = { title: stageDef.title, icon: stageDef.icon, stageKey: stageDef.key, number: stageDef.number };
      const stageStart = cursor;

      if (emitStageHeaders) {
        rows.push({
          type: 'stage',
          uid: `stage-${stageDef.key}`,
          itemIdx: -1,
          title: stageDef.title,
          icon: stageDef.icon,
          stageKey: stageDef.key,
          number: stageDef.number,
        });
      }

      bucket.forEach(({ item, itemIdx }) => {
        if (item.type === 'break') {
          const dur = Math.max(0, Math.round(Number(item.duration) || 0));
          const rowStart = cursor;
          const rowEnd = cursor + dur;
          cursor = rowEnd;
          rows.push({
            type: 'break',
            uid: item.uid,
            itemIdx,
            title: item.title || 'Break',
            notes: item.notes || '',
            duration: dur,
            startMin: rowStart,
            endMin: rowEnd,
            showSlide: item.showSlide !== false,
          });
          if (item.showSlide !== false) {
            slideSequence.push({
              type: 'break',
              title: item.title || 'Break',
              notes: item.notes || '',
              duration: dur,
              startMin: rowStart,
              endMin: rowEnd,
            });
          }
          return;
        }

        if (item.type === 'custom') {
          const dur = Math.max(0, Math.round(Number(item.duration) || 0));
          const rowStart = cursor;
          const rowEnd = cursor + dur;
          cursor = rowEnd;
          rows.push({
            type: 'custom',
            uid: item.uid,
            itemIdx,
            title: item.title || 'Custom Item',
            description: item.description || '',
            notes: item.notes || '',
            duration: dur,
            startMin: rowStart,
            endMin: rowEnd,
            showSlide: Boolean(item.showSlide),
          });
          if (item.showSlide) {
            slideSequence.push({
              type: 'custom',
              title: item.title || 'Custom Item',
              description: item.description || '',
              notes: item.notes || '',
              duration: dur,
              startMin: rowStart,
              endMin: rowEnd,
              stageTitle: currentStage ? currentStage.title : '',
              stageIcon: currentStage ? currentStage.icon : '',
            });
          }
          return;
        }

        if (item.type === 'content') {
          const cItem = contentMap[item.slug];
          if (!cItem) return;
          const dur = Math.max(0, Math.round(Number(item.duration) || 0));
          const rowStart = cursor;
          const rowEnd = cursor + dur;
          cursor = rowEnd;

          const excludedArr = Array.isArray(item.excludedElements) ? item.excludedElements : [];
          const excludedSet = new Set(excludedArr.map(Number));
          const allEls = cItem.elements || [];
          const enabledEls = allEls.filter((el, idx) => !excludedSet.has(el.index !== undefined ? el.index : idx));

          registerContentMaterials(cItem, cItem.title);

          rows.push({
            type: 'content',
            uid: item.uid,
            itemIdx,
            content: cItem,
            enabledElements: enabledEls,
            excludedSet,
            duration: dur,
            startMin: rowStart,
            endMin: rowEnd,
          });

          if ((cItem.has_slides || cItem.has_canvas) && enabledEls.length > 0) {
            totalDecksCount += 1;
            totalEnabledSlides += enabledEls.length;
            slideSequence.push({
              type: 'content',
              content: cItem,
              elements: enabledEls,
              isCanvas: Boolean(cItem.has_canvas),
              activityTitle: '',
              stepTitle: cItem.title,
              startMin: rowStart,
              endMin: rowEnd,
              duration: dur,
            });
          }
          return;
        }

        if (item.type === 'activity') {
          const act = activitiesMap[item.slug];
          if (!act) return;
          activityCount += 1;
          const actStart = cursor;
          const excludedStepsSet = new Set((item.excludedSteps || []).map(String));
          const actFiles = act.files || [];
          actFiles.forEach((f) => {
            filesList.push({ ...f, activityTitle: act.title });
          });

          const actStepRows = [];
          const actSlides = [];
          const seenDecksInAct = new Set();
          const actExclMap = item.excludedElements || {};

          if (act.has_agenda && Array.isArray(act.agenda_sections) && act.agenda_sections.length > 0) {
            act.agenda_sections.forEach((sec) => {
              const stepKey = String(sec.number);
              if (excludedStepsSet.has(stepKey)) return;
              const { entry, optionIdx, optionLetter } = getActiveEntryForSection(sec, item);
              if (!entry) return;

              const dur = getStepDuration(item, stepKey, getDefaultStepDuration(entry));
              const rowStart = cursor;
              const rowEnd = cursor + dur;
              cursor = rowEnd;

              const stepContentItems = (entry.content_items || []).map((cSlug) => {
                const cItem = contentMap[cSlug];
                if (!cItem) return { slug: cSlug, missing: true };

                registerContentMaterials(cItem, act.title);
                const exclIndices = Array.isArray(actExclMap[cSlug]) ? actExclMap[cSlug] : [];
                const exclSet = new Set(exclIndices.map(Number));
                const allEls = cItem.elements || [];
                const enabledEls = allEls.filter((el, idx) => !exclSet.has(el.index !== undefined ? el.index : idx));

                if ((cItem.has_slides || cItem.has_canvas) && enabledEls.length > 0 && !seenDecksInAct.has(cSlug)) {
                  seenDecksInAct.add(cSlug);
                  totalDecksCount += 1;
                  totalEnabledSlides += enabledEls.length;
                  actSlides.push({
                    type: 'content',
                    content: cItem,
                    elements: enabledEls,
                    isCanvas: Boolean(cItem.has_canvas),
                    activityTitle: act.title,
                    stepTitle: entry.title || `${act.title} — Step ${sec.number}`,
                    startMin: rowStart,
                    endMin: rowEnd,
                    duration: dur,
                  });
                }

                return {
                  ...cItem,
                  missing: false,
                  enabledElements: enabledEls,
                  excludedSet: exclSet,
                };
              });

              actStepRows.push({
                type: 'step',
                uid: item.uid,
                itemIdx,
                activity: act,
                stepKey,
                section: sec.number,
                isChoice: Boolean(sec.is_choice),
                optionIdx,
                optionLetter,
                entry,
                contentItems: stepContentItems,
                duration: dur,
                startMin: rowStart,
                endMin: rowEnd,
              });
            });
          } else {
            const stepKey = '0';
            if (!excludedStepsSet.has(stepKey)) {
              const dur = getStepDuration(item, stepKey, getDefaultActivityDuration(act));
              const rowStart = cursor;
              const rowEnd = cursor + dur;
              cursor = rowEnd;

              actStepRows.push({
                type: 'activity_fallback',
                uid: item.uid,
                itemIdx,
                activity: act,
                stepKey,
                duration: dur,
                startMin: rowStart,
                endMin: rowEnd,
              });
            }
          }

          const actEnd = cursor;
          const actDuration = actEnd - actStart;

          rows.push({
            type: 'activity_header',
            uid: item.uid,
            itemIdx,
            activity: act,
            stage: currentStage,
            startMin: actStart,
            endMin: actEnd,
            duration: actDuration,
            stepCount: actStepRows.length,
          });

          actStepRows.forEach(r => rows.push(r));

          if (actSlides.length > 0) {
            if (state.includeDividers !== false) {
              slideSequence.push({
                type: 'divider',
                stageTitle: currentStage ? currentStage.title : '',
                stageIcon: currentStage ? currentStage.icon : '',
                title: act.title,
                permalink: act.permalink,
                overviewHtml: act.purpose_html || '',
                startMin: actStart,
                endMin: actEnd,
                duration: actDuration,
                slideCount: actSlides.reduce((acc, s) => acc + s.elements.length, 0),
              });
            }
            actSlides.forEach(s => slideSequence.push(s));
          }
        }
      });

      stageSummaries[stageDef.key] = {
        startMin: stageStart,
        endMin: cursor,
        duration: cursor - stageStart,
        itemCount: bucket.length,
      };
    });

    if (slideSequence.length > 0 && state.title) {
      slideSequence.unshift({
        type: 'cover',
        title: state.title,
        startMin,
        endMin: cursor,
        duration: cursor - startMin,
        deckCount: totalDecksCount,
        slideCount: totalEnabledSlides,
      });
    }

    return {
      startMin,
      endMin: cursor,
      totalDuration: cursor - startMin,
      activityCount,
      totalDecksCount,
      totalEnabledSlides,
      stageSummaries,
      rows,
      slideSequence,
      worksheets: Array.from(worksheetsMap.values()),
      cards: Array.from(cardsMap.values()),
      files: filesList,
    };
  }

  function renderContentBreakdownRows(cItem, stepLabelText, expandedResources, t) {
    if (!cItem || cItem.missing || !cItem.is_breakdown_eligible) return '';
    const enabledEls = cItem.enabledElements || cItem.elements || [];
    if (enabledEls.length === 0) return '';

    if (expandedResources.has(cItem.slug)) {
      const firstRef = expandedResources.get(cItem.slug);
      return `
        <tr class="pa-resource-ref-row">
          <td class="pa-col-time pa-breakdown-empty-col"></td>
          <td colspan="2">
            <strong>${escapeHtml(cItem.title)}</strong> —
            <span>${escapeHtml(t.see_breakdown_above || 'See slide/resource breakdown under Step')} ${escapeHtml(firstRef)}.</span>
          </td>
        </tr>
      `;
    }

    expandedResources.set(cItem.slug, stepLabelText);
    const resTypeLabel = cItem.has_canvas ? `🖼️ ${escapeHtml(t.canvas || 'Canvas')}` : `📽️ ${escapeHtml(t.slides || 'Slides')}`;

    let html = `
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

    enabledEls.forEach((el, idx) => {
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

      html += `
        <tr class="pa-slide-row">
          <td class="pa-col-time pa-breakdown-empty-col"></td>
          <td class="pa-col-activity-desc pa-slide-desc-cell">
            <div class="pa-slide-title">
              <span class="pa-slide-badge">${escapeHtml(t.slide_label || 'Slide')} ${idx + 1}</span>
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

    return html;
  }

  function renderFacilitatorAgendaHtml(timeline, state, catalog, opts = {}) {
    const t = (catalog && catalog.i18n) || {};
    const startClock = formatClock(timeline.startMin);
    const endClock = formatClock(timeline.endMin);
    const totalDurLabel = formatHoursMinutes(timeline.totalDuration, t);
    const expandedResources = new Map();
    const showActivitySubheaders = timeline.activityCount > 1;
    let singleActivityMetaHtml = '';

    if (timeline.activityCount === 1) {
      const headerRow = timeline.rows.find(r => r.type === 'activity_header');
      if (headerRow && headerRow.activity) {
        const act = headerRow.activity;
        const filesStrip = (act.files && act.files.length > 0)
          ? `<div class="pa-doc-files"><strong>📁 ${escapeHtml(t.files_resources || 'Files & Attached Resources')}:</strong> ${act.files.map(f => escapeHtml(f.title + (f.ext ? ` (${f.ext})` : ''))).join(', ')}</div>`
          : '';
        const purposePrepStrip = (act.has_agenda && (act.purpose_html || act.preparation_html))
          ? `<div class="pa-doc-meta-strip">
              ${act.purpose_html ? `<div class="pa-meta-item"><strong>🎯 ${escapeHtml(t.purpose || 'Purpose')}:</strong> <span>${act.purpose_html}</span></div>` : ''}
              ${act.preparation_html ? `<div class="pa-meta-item"><strong>🛠️ ${escapeHtml(t.preparation || 'Preparation')}:</strong> <span>${act.preparation_html}</span></div>` : ''}
            </div>`
          : '';
        singleActivityMetaHtml = `${filesStrip}${purposePrepStrip}`;
      }
    }

    let rowsHtml = '';

    timeline.rows.forEach((row) => {
      if (row.type === 'stage') {
        rowsHtml += `
          <tr class="pa-stage-row">
            <td colspan="3">
              <span class="pa-stage-banner-title">${row.icon ? `${escapeHtml(row.icon)} ` : ''}${escapeHtml(row.title)}</span>
            </td>
          </tr>
        `;
        return;
      }

      if (row.type === 'activity_header') {
        if (!showActivitySubheaders || row.stepCount === 0) return;
        const act = row.activity;
        const actDurLabel = formatHoursMinutes(row.duration, t);
        const metaNotes = [];
        if (act.purpose_html) metaNotes.push(`<div class="pa-act-submeta"><strong>🎯 ${escapeHtml(t.purpose || 'Purpose')}:</strong> ${act.purpose_html}</div>`);
        if (act.preparation_html) metaNotes.push(`<div class="pa-act-submeta"><strong>🛠️ ${escapeHtml(t.preparation || 'Preparation')}:</strong> ${act.preparation_html}</div>`);
        rowsHtml += `
          <tr class="pa-activity-banner-row">
            <td class="pa-col-time">
              <div class="pa-time-range">${escapeHtml(formatClock(row.startMin))}–${escapeHtml(formatClock(row.endMin))}</div>
              <span class="pa-act-dur-sub">(${escapeHtml(actDurLabel)})</span>
            </td>
            <td class="pa-col-activity-desc" colspan="2">
              <div class="pa-activity-banner-head">
                <a href="${escapeHtml(sanitizeUrl(act.permalink))}" class="pa-activity-banner-link" target="_blank" rel="noopener">${escapeHtml(act.title)}</a>
                ${act.license_name ? `<span class="pa-license-chip">⚖️ ${escapeHtml(act.license_name)}</span>` : ''}
              </div>
              ${metaNotes.join('')}
            </td>
          </tr>
        `;
        return;
      }

      if (row.type === 'break') {
        rowsHtml += `
          <tr class="pa-step-row pa-break-row" data-pa-uid="${escapeHtml(row.uid)}">
            <td class="pa-col-time">
              <div class="pa-time-range">${escapeHtml(formatClock(row.startMin))}–${escapeHtml(formatClock(row.endMin))}</div>
              <label class="pa-time-edit" aria-label="${escapeHtml(t.col_time || 'Time')} — ${escapeHtml(row.title)}">
                <input type="number" class="pa-step-min-input" data-item-uid="${escapeHtml(row.uid)}" data-step-key="break" min="0" max="600" step="1" value="${row.duration}">
                <span>m</span>
              </label>
              <span class="pa-time-dur-print">(${escapeHtml(formatDuration(row.duration, row.duration, t))})</span>
            </td>
            <td class="pa-col-activity-desc">
              <div class="pa-step-title-line">
                <span class="pa-break-badge">☕</span>
                <strong>${escapeHtml(row.title)}</strong>
              </div>
            </td>
            <td class="pa-col-notes">
              ${row.notes ? `<p>${escapeHtml(row.notes)}</p>` : '<span class="pa-empty-cell">—</span>'}
            </td>
          </tr>
        `;
        return;
      }

      if (row.type === 'custom') {
        rowsHtml += `
          <tr class="pa-step-row pa-custom-row" data-pa-uid="${escapeHtml(row.uid)}">
            <td class="pa-col-time">
              <div class="pa-time-range">${escapeHtml(formatClock(row.startMin))}–${escapeHtml(formatClock(row.endMin))}</div>
              <label class="pa-time-edit" aria-label="${escapeHtml(t.col_time || 'Time')} — ${escapeHtml(row.title)}">
                <input type="number" class="pa-step-min-input" data-item-uid="${escapeHtml(row.uid)}" data-step-key="custom" min="0" max="600" step="1" value="${row.duration}">
                <span>m</span>
              </label>
              <span class="pa-time-dur-print">(${escapeHtml(formatDuration(row.duration, row.duration, t))})</span>
            </td>
            <td class="pa-col-activity-desc">
              <div class="pa-step-title-line">
                <span class="pa-custom-badge">📌</span>
                <strong>${escapeHtml(row.title)}</strong>
              </div>
              ${row.description ? `<div class="pa-step-desc-body"><p>${escapeHtml(row.description)}</p></div>` : ''}
            </td>
            <td class="pa-col-notes">
              ${row.notes ? `<p>${escapeHtml(row.notes)}</p>` : '<span class="pa-empty-cell">—</span>'}
            </td>
          </tr>
        `;
        return;
      }

      if (row.type === 'content') {
        const cItem = row.content;
        const icon = cItem.has_canvas ? '🖼️' : (cItem.has_slides ? '📽️' : (cItem.has_cards ? '🎴' : '📄'));
        const itemHref = sanitizeUrl(cItem.permalink);
        const linkTag = itemHref
          ? `<a href="${escapeHtml(itemHref)}" class="pa-item-tag" target="_blank" rel="noopener">${icon} ${escapeHtml(cItem.title)}</a>`
          : `<span class="pa-item-tag">${icon} ${escapeHtml(cItem.title)}</span>`;
        rowsHtml += `
          <tr class="pa-step-row" data-pa-uid="${escapeHtml(row.uid)}">
            <td class="pa-col-time">
              <div class="pa-time-range">${escapeHtml(formatClock(row.startMin))}–${escapeHtml(formatClock(row.endMin))}</div>
              <label class="pa-time-edit" aria-label="${escapeHtml(t.col_time || 'Time')} — ${escapeHtml(cItem.title)}">
                <input type="number" class="pa-step-min-input" data-item-uid="${escapeHtml(row.uid)}" data-step-key="content" min="0" max="600" step="1" value="${row.duration}">
                <span>m</span>
              </label>
              <span class="pa-time-dur-print">(${escapeHtml(formatDuration(row.duration, row.duration, t))})</span>
            </td>
            <td class="pa-col-activity-desc">
              <div class="pa-step-title-line">
                <strong>${escapeHtml(cItem.title)}</strong>
              </div>
              ${cItem.description ? `<div class="pa-step-desc-body"><p>${escapeHtml(cItem.description)}</p></div>` : ''}
              <div class="pa-resources-block"><div class="pa-resources-subhead">${escapeHtml(t.resources_label || 'Resources')}</div><div class="pa-item-tags">${linkTag}</div></div>
            </td>
            <td class="pa-col-notes">${cItem.facilitator_overview_html || '<span class="pa-empty-cell">—</span>'}</td>
          </tr>
        `;
        if (state.showBreakdown) {
          rowsHtml += renderContentBreakdownRows({ ...cItem, enabledElements: row.enabledElements }, cItem.title, expandedResources, t);
        }
        return;
      }

      if (row.type === 'step') {
        const e = row.entry;
        const choiceBadge = row.isChoice
          ? `<span class="pa-option-pill">${escapeHtml(t.option || 'Option')} ${escapeHtml(row.optionLetter)}</span>`
          : '';
        const itemTags = (row.contentItems || []).map((cItem) => {
          if (!cItem || cItem.missing) return '';
          const icon = cItem.has_canvas ? '🖼️' : (cItem.has_slides ? '📽️' : (cItem.has_cards ? '🎴' : '📄'));
          const itemHref = sanitizeUrl(cItem.permalink);
          const countInfo = (cItem.is_breakdown_eligible && cItem.elements && cItem.enabledElements && cItem.enabledElements.length < cItem.elements.length)
            ? ` (${cItem.enabledElements.length}/${cItem.elements.length})`
            : '';
          return itemHref
            ? `<a href="${escapeHtml(itemHref)}" class="pa-item-tag" target="_blank" rel="noopener">${icon} ${escapeHtml(cItem.title)}${escapeHtml(countInfo)}</a>`
            : `<span class="pa-item-tag">${icon} ${escapeHtml(cItem.title)}${escapeHtml(countInfo)}</span>`;
        }).filter(Boolean).join('');
        const resourcesBlockHtml = itemTags
          ? `<div class="pa-resources-block"><div class="pa-resources-subhead">${escapeHtml(t.resources_label || 'Resources')}</div><div class="pa-item-tags">${itemTags}</div></div>`
          : '';

        rowsHtml += `
          <tr class="pa-step-row" data-pa-uid="${escapeHtml(row.uid)}" data-pa-step-key="${escapeHtml(row.stepKey)}">
            <td class="pa-col-time">
              <div class="pa-time-range">${escapeHtml(formatClock(row.startMin))}–${escapeHtml(formatClock(row.endMin))}</div>
              <label class="pa-time-edit" aria-label="${escapeHtml(t.col_time || 'Time')} — ${escapeHtml(e.title)}">
                <input type="number" class="pa-step-min-input" data-item-uid="${escapeHtml(row.uid)}" data-step-key="${escapeHtml(row.stepKey)}" min="0" max="600" step="1" value="${row.duration}">
                <span>m</span>
              </label>
              <span class="pa-time-dur-print">(${escapeHtml(formatDuration(row.duration, row.duration, t))})</span>
            </td>
            <td class="pa-col-activity-desc">
              <div class="pa-step-title-line">
                <span class="pa-step-badge">${row.section}</span>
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

        if (state.showBreakdown && row.contentItems && row.contentItems.length > 0) {
          const stepRef = showActivitySubheaders ? `${row.activity.title} (${row.section})` : `${row.section}`;
          row.contentItems.forEach((cItem) => {
            rowsHtml += renderContentBreakdownRows(cItem, stepRef, expandedResources, t);
          });
        }
        return;
      }

      if (row.type === 'activity_fallback') {
        const act = row.activity;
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

        rowsHtml += `
          <tr class="pa-step-row" data-pa-uid="${escapeHtml(row.uid)}" data-pa-step-key="0">
            <td class="pa-col-time">
              <div class="pa-time-range">${escapeHtml(formatClock(row.startMin))}–${escapeHtml(formatClock(row.endMin))}</div>
              <label class="pa-time-edit" aria-label="${escapeHtml(t.col_time || 'Time')}">
                <input type="number" class="pa-step-min-input" data-item-uid="${escapeHtml(row.uid)}" data-step-key="0" min="0" max="600" step="1" value="${row.duration}">
                <span>m</span>
              </label>
              <span class="pa-time-dur-print">(${escapeHtml(formatDuration(row.duration, row.duration, t))})</span>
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
    });

    // Materials & Print Checklist
    const wsHtml = timeline.worksheets.length > 0 ? `
      <div class="pa-checklist-col">
        <h4>📄 ${escapeHtml(t.worksheets_heading || 'Printable Worksheets')}</h4>
        <ul>${timeline.worksheets.map(w => `<li><a href="${escapeHtml(sanitizeUrl(w.print_worksheet_url))}" target="_blank" rel="noopener">${escapeHtml(w.title)}</a> <span class="pa-check-ctx">(${escapeHtml(w.contexts.join(', '))})</span></li>`).join('')}</ul>
      </div>
    ` : '';
    const cardsHtml = timeline.cards.length > 0 ? `
      <div class="pa-checklist-col">
        <h4>🎴 ${escapeHtml(t.cards_heading || 'Printable Card Sets')}</h4>
        <ul>${timeline.cards.map(c => `<li><a href="${escapeHtml(sanitizeUrl(c.print_cards_url))}" target="_blank" rel="noopener">${escapeHtml(c.title)}</a> <span class="pa-check-ctx">(${escapeHtml(c.contexts.join(', '))})</span></li>`).join('')}</ul>
      </div>
    ` : '';
    const filesHtml = timeline.files.length > 0 ? `
      <div class="pa-checklist-col">
        <h4>📁 ${escapeHtml(t.files_heading || 'Attached Activity Files')}</h4>
        <ul>${timeline.files.map(f => `<li><a href="${escapeHtml(sanitizeUrl(f.url))}" target="_blank" rel="noopener">${escapeHtml(f.title)}</a> <span class="pa-check-ctx">(${escapeHtml(f.activityTitle)})</span></li>`).join('')}</ul>
      </div>
    ` : '';

    const checklistSection = (wsHtml || cardsHtml || filesHtml) ? `
      <section class="pa-checklist-section">
        <h3>🖨️ ${escapeHtml(t.agenda_materials_checklist || 'Session Materials & Print Checklist')}</h3>
        <div class="pa-checklist-grid">${wsHtml}${cardsHtml}${filesHtml}</div>
      </section>
    ` : '';

    return `
      <header class="pa-doc-header">
        <div class="pa-doc-header-top">
          <span class="collection-badge">${escapeHtml(t.agenda_doc_badge || "Facilitator's Agenda")}</span>
          <span id="pa-header-timing" class="element-pill pa-header-timing-pill">⏱️ ${escapeHtml(startClock)}–${escapeHtml(endClock)} (${escapeHtml(totalDurLabel)})</span>
          ${timeline.activityCount > 0 ? `<span class="element-pill">🧩 ${timeline.activityCount} ${escapeHtml(timeline.activityCount === 1 ? (t.activity || 'activity') : (t.activities || 'activities'))}</span>` : ''}
          ${timeline.totalEnabledSlides > 0 ? `<span class="element-pill">📽️ ${timeline.totalEnabledSlides} ${escapeHtml(t.slides || 'Slides')}</span>` : ''}
        </div>
        <h2 class="pa-doc-title">${escapeHtml(state.title || 'Workshop Agenda')}</h2>
        ${singleActivityMetaHtml}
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
            ${rowsHtml || `<tr><td colspan="3" class="pa-empty-cell">No agenda items yet.</td></tr>`}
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
      ${checklistSection}
    `;
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return expandState(parsed);
    } catch (e) {
      return null;
    }
  }

  function saveDraft(state) {
    try {
      const compact = compactState(state);
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(compact));
    } catch (e) {}
  }

  function clearDraft() {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch (e) {}
  }

  function getDraftItemCount() {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return 0;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed && parsed.it) ? parsed.it.length : 0;
    } catch (e) {
      return 0;
    }
  }

  const api = {
    DRAFT_STORAGE_KEY,
    LETTERS,
    FIXED_STAGES,
    nextUid,
    escapeHtml,
    sanitizeUrl,
    parseStartTime,
    formatClock,
    formatHoursMinutes,
    formatDuration,
    formatTotalDuration,
    allocateRoundedDurations,
    normalizeStageKey,
    inferActivityStage,
    orderItemsByStage,
    getDefaultStepDuration,
    getDefaultActivityDuration,
    getDefaultChoiceIndex,
    fetchCatalog,
    encodeAgenda,
    decodeAgenda,
    buildEncodedTargetUrl,
    readEncodedParamFromLocation,
    createEmptyAgenda,
    buildAgendaFromModule,
    buildAgendaFromActivity,
    buildAgendaFromContent,
    getActiveEntryForSection,
    getStepDuration,
    computeTimeline,
    renderFacilitatorAgendaHtml,
    loadDraft,
    saveDraft,
    clearDraft,
    getDraftItemCount,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CTAgendaCore = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
