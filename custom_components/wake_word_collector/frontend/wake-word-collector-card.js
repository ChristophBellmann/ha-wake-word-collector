/* Wake Word Collector: listen to, accept, reject and trim collected recordings.
   Served by the integration and loaded into every dashboard (type: custom:wake-word-collector-card).
   Texts in English and German, chosen by the user's Home Assistant language. */
(() => {
const I18N = {
  en: {
    analyze: 'Analyze recordings', analysis_stt: 'Independent STT: {text}', analysis_empty: 'No words recognized — unclear audio',
    analysis_model: 'Model: {x} %', analysis_teacher: 'Teacher: {x} %', analysis_hint: 'Review suggestion — listen before confirming.',
    analysis_applied: 'Automatically accepted as a negative — correct it here if needed.',
    analysis_negative: 'Negative candidate', analysis_positive: 'Possible wake word', analysis_unclear: 'Unclear audio', analysis_error: 'Analysis failed',
    extract_words: 'Extract wake words', auto_extract: 'Automatically extract new microphone recordings',
    extraction_pending: 'Waiting for extraction', extraction_running: 'Recognizing and cutting wake words …',
    extraction_done: '{n} clips extracted — original kept', extraction_no_matches: 'No wake words recognized. Original kept; you can edit or retry.',
    extraction_interrupted: 'Extraction interrupted; retry', extracted_clip: 'Extracted clip — listen and accept',
    title: 'Wake word recordings', loading: 'Loading recordings …', none: 'Wake Word Collector is not set up.',
    empty: 'No recordings in this view.', all: 'All', review: 'To check', candidates: 'Usable',
    usable: '{n} usable', to_check: '{n} to check', total: '{n} in total',
    cat_candidates: 'usable', cat_needs_review: 'to check', cat_rejected_transcript: 'to check',
    cat_rejected_quality: 'quality warning / rejected', rejected: 'Quality / rejected',
    too_quiet: 'Too quiet', clipping: 'Clipping', dc_offset: 'DC offset',
    cat_triggers: 'activation', cat_negatives: 'not the wake word', cat_control: 'command',
    negatives: 'Not the wake word', triggers: 'Activations', triggers_count: '{n} activations to judge',
    negative: 'Not the wake word', false_alarm: 'False alarm', was_wake_word: 'Was the wake word',
    play: 'Play', accept: 'Accept', reject: 'Reject', edit: 'Edit', close: 'Close', more: 'Show more',
    confirm_reject: 'Reject this recording? It is kept and can be restored from the storage folder.',
    keep: 'Keep selection', remove: 'Delete selection', extract: 'Save selection as new recording',
    play_selection: 'Play selection', start: 'Start', end: 'End', selection: 'Selection {from}–{to} s ({len} s)',
    stop: 'Stop', quiet_view: 'Quiet recording: waveform shown {x}× larger',
    min_length: 'At least 0.5 s must remain.', done: 'Done.', heard: 'Heard: “{text}”', refresh: 'Refresh',
  },
  de: {
    analyze: 'Aufnahmen prüfen', analysis_stt: 'Unabhängige STT: {text}', analysis_empty: 'Keine Wörter erkannt — Audio unklar',
    analysis_model: 'Modell: {x} %', analysis_teacher: 'Teacher: {x} %', analysis_hint: 'Prüfvorschlag — vor dem Bestätigen anhören.',
    analysis_applied: 'Automatisch als Negativbeispiel übernommen — hier bei Bedarf korrigieren.',
    analysis_negative: 'Negativkandidat', analysis_positive: 'Mögliches Aktivierungswort', analysis_unclear: 'Audio unklar', analysis_error: 'Prüfung fehlgeschlagen',
    extract_words: 'Aktivierungswörter ausschneiden', auto_extract: 'Neue Mikrofonaufnahmen automatisch schneiden',
    extraction_pending: 'Wartet auf den Schnitt', extraction_running: 'Aktivierungswörter werden erkannt und geschnitten …',
    extraction_done: '{n} Clips ausgeschnitten — Original behalten', extraction_no_matches: 'Kein Aktivierungswort erkannt. Original behalten; Bearbeiten oder erneut versuchen.',
    extraction_interrupted: 'Schnitt unterbrochen; erneut versuchen', extracted_clip: 'Ausschnitt — anhören und freigeben',
    title: 'Wakeword-Aufnahmen', loading: 'Aufnahmen werden geladen …', none: 'Wake Word Collector ist nicht eingerichtet.',
    empty: 'Keine Aufnahmen in dieser Ansicht.', all: 'Alle', review: 'Zu prüfen', candidates: 'Verwendbar',
    usable: '{n} verwendbar', to_check: '{n} zu prüfen', total: '{n} insgesamt',
    cat_candidates: 'verwendbar', cat_needs_review: 'zu prüfen', cat_rejected_transcript: 'zu prüfen',
    cat_rejected_quality: 'Qualitätswarnung / verworfen', rejected: 'Qualität / verworfen',
    too_quiet: 'Zu leise', clipping: 'Übersteuert', dc_offset: 'Gleichspannungsanteil',
    cat_triggers: 'Auslösung', cat_negatives: 'kein Aktivierungswort', cat_control: 'Befehl',
    negatives: 'Kein Aktivierungswort', triggers: 'Auslösungen', triggers_count: '{n} Auslösungen zu bewerten',
    negative: 'Kein Aktivierungswort', false_alarm: 'Fehlalarm', was_wake_word: 'War das Aktivierungswort',
    play: 'Abspielen', accept: 'Annehmen', reject: 'Verwerfen', edit: 'Bearbeiten', close: 'Schließen', more: 'Mehr anzeigen',
    confirm_reject: 'Diese Aufnahme verwerfen? Sie bleibt erhalten und lässt sich im Speicherordner wiederherstellen.',
    keep: 'Auswahl behalten', remove: 'Auswahl löschen', extract: 'Auswahl als neue Aufnahme speichern',
    play_selection: 'Auswahl abspielen', start: 'Anfang', end: 'Ende', selection: 'Auswahl {from}–{to} s ({len} s)',
    stop: 'Stopp', quiet_view: 'Leise Aufnahme: Wellenform {x}-fach vergrößert dargestellt',
    min_length: 'Es müssen mindestens 0,5 s übrig bleiben.', done: 'Erledigt.', heard: 'Erkannt: „{text}“', refresh: 'Aktualisieren',
  },
};
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
function tr(lang, key, vars = {}) {
  const text = I18N[lang]?.[key] ?? I18N.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => vars[name] ?? '');
}

class WakeWordCollectorCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: 'open'});
    this.collectors = null;
    this.filter = 'all';
    this.limit = 30;
    this.message = '';
    this.busy = false;
    this.editing = null; // {key, item, peaks, duration, scale, start, end}
    this.waves = {}; // key -> {peaks, duration, scale}, decoded once per recording
    this.playing = null; // {key, audio}
    this.shown = null; // key of the recording whose waveform is open for playback
    this.frame = null;
    this.audioUrls = {};
    this.refreshTimer = null;
    this.audio = null;
  }
  setConfig(config) { this.config = config || {}; }
  static getStubConfig() { return {}; }
  getCardSize() { return 8; }
  locale() { return this._hass?.locale?.language || this._hass?.language || 'en'; }
  lang() { return String(this.locale()).toLowerCase().startsWith('de') ? 'de' : 'en'; }
  t(key, vars) { return tr(this.lang(), key, vars); }
  num(value, digits = 1) { return Number(value).toLocaleString(this.locale(), {minimumFractionDigits: digits, maximumFractionDigits: digits}); }
  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    const sensors = Object.entries(hass.states || {}).filter(([id, state]) =>
      this.config?.recordings_entity ? id === this.config.recordings_entity :
        id.startsWith('sensor.') && state.attributes?.candidates_by_device !== undefined);
    const analyses = Object.entries(hass.states || {}).filter(([id, state]) =>
      id.startsWith('sensor.') && state.attributes?.review?.created_at).map(([id, state]) => [id, state.attributes.review.created_at]);
    const fingerprint = JSON.stringify([sensors.map(([id, state]) => [id, state.state, state.attributes]), analyses]);
    const changed = fingerprint !== this.fingerprint;
    this.fingerprint = fingerprint;
    if (first) this.load();
    else if (changed) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = setTimeout(() => { if (!this.busy && !this.editing && !this.playing) this.load(); }, 300);
    }
  }
  async load() {
    try {
      const msg = {type: 'wake_word_collector/list'};
      if (this.config?.entry_id) msg.entry_id = this.config.entry_id;
      const result = await this._hass.callWS(msg);
      this.collectors = result.collectors;
    } catch (error) {
      this.collectors = [];
      this.message = error.message || String(error);
    }
    this.render();
  }
  collector() { return this.collectors?.[0]; }
  key(item) { return `${item.category}/${item.device}/${item.filename}`; }
  items() {
    const items = this.collector()?.items || [];
    const groups = {
      // Same as the '{n} to check' count; activations have their own view.
      review: ['needs_review', 'rejected_transcript'],
      candidates: ['candidates'],
      rejected: ['rejected_quality'],
      triggers: ['triggers'],
      negatives: ['negatives', 'control'],
    };
    return groups[this.filter] ? items.filter(i => groups[this.filter].includes(i.category)) : items;
  }
  async signed(item) {
    const key = this.key(item);
    const cached = this.audioUrls[key];
    if (cached && cached.expires > Date.now()) return cached.url;
    const result = await this._hass.callWS({type: 'auth/sign_path', path: item.audio_path, expires: 600});
    this.audioUrls[key] = {url: result.path, expires: Date.now() + 500000};
    return result.path;
  }
  async wave(item) {
    const key = this.key(item);
    if (this.waves[key]) return this.waves[key];
    const response = await fetch(await this.signed(item));
    const buffer = await response.arrayBuffer();
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const decoded = await context.decodeAudioData(buffer);
    context.close?.();
    const peaks = this.peaks(decoded.getChannelData(0));
    // Quiet recordings would look like a flat line: scale the drawing, not the audio.
    const loudest = Math.max(...peaks, 1e-6);
    const scale = Math.min(50, Math.max(1, 0.9 / loudest));
    this.waves[key] = {peaks, duration: decoded.duration, scale};
    return this.waves[key];
  }
  async play(item) {
    const key = this.key(item);
    if (this.playing?.key === key) { this.stopPlayback(); return; }
    try {
      this.stopPlayback(false);
      const audio = new Audio(await this.signed(item));
      this.shown = key;
      this.wave(item).then(() => { if (this.shown === key) this.render(); }).catch(() => {});
      await this.startPlayback(key, audio);
    } catch (error) {
      this.message = error.message || String(error);
      this.render();
    }
  }
  async startPlayback(key, audio, end = null) {
    this.audio = audio;
    this.playing = {key, audio, end};
    audio.addEventListener('ended', () => { if (this.playing?.audio === audio) this.stopPlayback(); });
    this.render();
    try {
      await audio.play();
    } catch (error) {
      this.stopPlayback(false);
      throw error;
    }
    const tick = () => {
      if (this.playing?.audio !== audio) return;
      if (end !== null && audio.currentTime >= end) { this.stopPlayback(); return; }
      this.movePlayhead();
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }
  stopPlayback(render = true) {
    cancelAnimationFrame(this.frame);
    this.audio?.pause();
    this.audio = null;
    this.playing = null;
    if (render) this.render();
  }
  movePlayhead() {
    const p = this.playing;
    if (!p) return;
    const row = [...this.shadowRoot.querySelectorAll('.item')].find(r => r.dataset.key === p.key);
    const line = row?.querySelector('.playhead');
    const duration = this.editing?.key === p.key ? this.editing.duration : this.waves[p.key]?.duration;
    if (!line || !duration) return;
    const x = (Math.min(p.audio.currentTime, duration) / duration * 600).toFixed(1);
    line.setAttribute('x1', x);
    line.setAttribute('x2', x);
  }
  disconnectedCallback() {
    clearTimeout(this.refreshTimer);
    this.stopPlayback(false);
  }
  async service(name, data) {
    this.busy = true;
    this.render();
    try {
      const call = {...data};
      if (this.collector()?.entry_id) call.config_entry_id = this.collector().entry_id;
      await this._hass.callService('wake_word_collector', name, call);
      this.message = this.t('done');
      return true;
    } catch (error) {
      this.message = error.message || String(error);
      return false;
    } finally {
      this.busy = false;
      await this.load();
    }
  }
  async review(item, decision) {
    if (decision === 'reject' && !confirm(this.t('confirm_reject'))) return;
    await this.service('review', {category: item.category, device: item.device, filename: item.filename, decision});
  }
  peaks(data, bars = 300) {
    const size = Math.max(1, Math.floor(data.length / bars));
    return Array.from({length: bars}, (_, i) => {
      let peak = 0;
      for (let j = i * size; j < Math.min(data.length, (i + 1) * size); j++) peak = Math.max(peak, Math.abs(data[j]));
      return peak;
    });
  }
  async edit(item) {
    const key = this.key(item);
    if (this.editing?.key === key) { this.editing = null; this.render(); return; }
    const wave = await this.wave(item);
    this.editing = {key, item, ...wave, start: 0, end: wave.duration};
    this.render();
  }
  async playSelection() {
    const e = this.editing;
    if (!e) return;
    const audio = new Audio(await this.signed(e.item));
    audio.currentTime = e.start;
    this.stopPlayback(false);
    await this.startPlayback(e.key, audio, e.end);
  }
  async trim(mode) {
    const e = this.editing;
    if (!e) return;
    const selected = e.end - e.start, rest = e.duration - selected;
    if ((mode === 'keep' && selected < 0.5) || (mode === 'remove' && rest < 0.5) || (mode === 'extract' && (selected < 0.5 || rest < 0.5))) {
      this.message = this.t('min_length');
      this.render();
      return;
    }
    const item = e.item;
    const ok = await this.service('trim', {category: item.category, device: item.device, filename: item.filename,
      start_ms: Math.round(e.start * 1000), end_ms: Math.round(e.end * 1000), mode});
    if (ok) {
      delete this.audioUrls[e.key];
      delete this.waves[e.key];
      this.editing = null;
      this.render();
    }
  }
  waveform(key, e = this.editing) {
    const width = 600, height = 90, scale = e.scale || 1;
    const start = e.start ?? 0, end = e.end ?? e.duration;
    const bars = e.peaks.map((peak, i) => {
      const x = i * width / e.peaks.length, h = Math.max(1, Math.min(1, peak * scale) * height);
      const t = i / e.peaks.length * e.duration, inside = t >= start && t <= end;
      return `<rect x="${x.toFixed(1)}" y="${((height - h) / 2).toFixed(1)}" width="${(width / e.peaks.length * 0.8).toFixed(2)}" height="${h.toFixed(1)}" fill="${inside ? 'var(--primary-color)' : 'var(--disabled-text-color, #aaa)'}"/>`;
    }).join('');
    const p = this.playing?.key === key ? this.playing : null;
    const x = p ? (Math.min(p.audio.currentTime, e.duration) / e.duration * width).toFixed(1) : 0;
    const head = p ? `<line class="playhead" x1="${x}" x2="${x}" y1="0" y2="${height}" stroke="var(--accent-color, #ff9800)" stroke-width="3" vector-effect="non-scaling-stroke"/>` : '';
    const quiet = scale >= 2 ? `<div class="muted">${escapeHtml(this.t('quiet_view', {x: Math.round(scale)}))}</div>` : '';
    return `<svg class="wave" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${bars}${head}</svg>${quiet}`;
  }
  selectionText() {
    const e = this.editing;
    return this.t('selection', {from: this.num(e.start, 2), to: this.num(e.end, 2), len: this.num(e.end - e.start, 2)});
  }
  editor() {
    const e = this.editing, d = e.duration, disabled = this.busy ? 'disabled' : '';
    return `<div class="editor">${this.waveform(e.key)}
      <label>${escapeHtml(this.t('start'))}<input type="range" data-edge="start" min="0" max="${d}" step="0.01" value="${e.start}"></label>
      <label>${escapeHtml(this.t('end'))}<input type="range" data-edge="end" min="0" max="${d}" step="0.01" value="${e.end}"></label>
      <div class="muted" data-selection>${escapeHtml(this.selectionText())}</div>
      <div class="actions"><button data-action="play-selection">${escapeHtml(this.t(this.playing?.key === e.key ? 'stop' : 'play_selection'))}</button>
      <button data-trim="keep" ${disabled}>${escapeHtml(this.t('keep'))}</button>
      <button data-trim="remove" ${disabled}>${escapeHtml(this.t('remove'))}</button>
      <button data-trim="extract" ${disabled}>${escapeHtml(this.t('extract'))}</button></div></div>`;
  }
  row(item) {
    const key = this.key(item), editing = this.editing?.key === key, disabled = this.busy ? 'disabled' : '';
    const playing = this.playing?.key === key, wave = !editing && this.shown === key && this.waves[key];
    const when = new Date(item.created_at).toLocaleString(this.locale());
    const length = item.duration_ms != null ? ` · ${this.num(item.duration_ms / 1000)} s` : '';
    return `<div class="item ${item.category === 'candidates' ? '' : 'check'} ${playing ? 'playing' : ''}" data-key="${escapeHtml(key)}">
      <div class="head"><strong>${escapeHtml(when)}</strong><span class="badge">${escapeHtml(this.t('cat_' + item.category))}</span></div>
      <div class="muted">${escapeHtml((this.config?.device_names?.[item.device] || item.device) + length)}</div>
      ${item.transcript ? `<div class="transcript">${escapeHtml(this.t('heard', {text: item.transcript}))}</div>` : ''}
      ${this.analysis(item)}
      ${(item.quality_reasons || []).length ? `<div class="notice">${escapeHtml(item.quality_reasons.map(reason => this.t(reason)).join(' · '))}</div>` : ''}
      ${item.extracted_from ? `<div class="muted">${escapeHtml(this.t('extracted_clip'))}</div>` : ''}
      ${item.extraction_state && item.extraction_state !== 'error' ? `<div class="notice">${escapeHtml(this.t('extraction_' + item.extraction_state, {n: item.extraction_count || 0}))}</div>` : ''}
      ${item.extraction_error ? `<div class="notice" role="alert">${escapeHtml(item.extraction_error)}</div>` : ''}
      ${item.note ? `<div class="muted">${escapeHtml(item.note)}</div>` : ''}
      ${wave ? `<div class="editor">${this.waveform(key, wave)}</div>` : ''}
      <div class="actions"><button data-action="play" aria-pressed="${playing}">${escapeHtml(this.t(playing ? 'stop' : 'play'))}</button>
      ${item.category !== 'candidates' ? `<button data-action="accept" ${disabled}>${escapeHtml(this.t(item.category === 'triggers' ? 'was_wake_word' : 'accept'))}</button>` : ''}
      ${item.category !== 'negatives' ? `<button data-action="negative" ${disabled}>${escapeHtml(this.t(item.category === 'triggers' ? 'false_alarm' : 'negative'))}</button>` : ''}
      ${item.category !== 'rejected_quality' ? `<button data-action="reject" class="danger" ${disabled}>${escapeHtml(this.t('reject'))}</button>` : ''}
      ${this.collector()?.has_trainer && item.kind === 'manual' ? `<button data-action="extract" ${disabled} ${['pending', 'running'].includes(item.extraction_state) ? 'disabled' : ''}>${escapeHtml(this.t('extract_words'))}</button>` : ''}
      <button data-action="edit">${escapeHtml(this.t(editing ? 'close' : 'edit'))}</button></div>
      ${editing ? this.editor() : ''}</div>`;
  }
  analysis(item) {
    const result = item.analysis;
    if (!result) return '';
    const meanings = {negative_candidate: 'analysis_negative', wake_word_candidate: 'analysis_positive',
      unclear_audio: 'analysis_unclear', processing_error: 'analysis_error'};
    const hints = (result.findings || []).map(key => this.t(meanings[key] || key));
    for (const score of result.scores || []) hints.push(this.t('analysis_model', {x: this.num(score.peak * 100)}));
    for (const score of result.teachers || []) hints.push(this.t('analysis_teacher', {x: this.num(score.peak * 100)}));
    const text = result.transcript ? this.t('analysis_stt', {text: result.transcript}) : this.t('analysis_empty');
    return `<div class="notice analysis"><div>${escapeHtml(text)}</div><div>${escapeHtml(hints.join(' · '))}</div>
      <div class="muted">${escapeHtml(item.category === 'negatives' && result.application?.state === 'applied' ? this.t('analysis_applied') : result.application?.error || result.error || this.t('analysis_hint'))}</div></div>`;
  }
  render() {
    const style = `<style>
      ha-card{display:block;padding:16px}h2{margin:0 0 4px;font-size:20px}.muted{color:var(--secondary-text-color);font-size:13px}
      .toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}
      button,select{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:10px;padding:8px 10px;min-height:40px;cursor:pointer}
      button:disabled{opacity:.5}button.danger{color:var(--error-color)}
      .item{border:1px solid var(--divider-color);border-radius:12px;padding:10px 12px;margin:8px 0}.item.check{border-left:4px solid var(--warning-color,#e6a100)}
      .item.playing{border-color:var(--accent-color,#ff9800);box-shadow:0 0 0 1px var(--accent-color,#ff9800)}
      .item.playing [data-action="play"],.item.playing [data-action="play-selection"]{background:var(--accent-color,#ff9800);color:var(--text-primary-color,#fff)}
      .head{display:flex;justify-content:space-between;gap:8px;align-items:center}.badge{font-size:12px;padding:2px 8px;border-radius:10px;background:var(--secondary-background-color)}
      .transcript{margin:4px 0;font-size:14px}.actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
      .editor{margin-top:10px}.wave{width:100%;height:90px;display:block;background:var(--secondary-background-color);border-radius:8px}
      label{display:block;font-size:13px;margin-top:6px}input[type=range]{width:100%}.notice{padding:8px 10px;border-left:3px solid var(--primary-color);margin:8px 0;font-size:13px}
    </style>`;
    if (this.collectors === null) { this.shadowRoot.innerHTML = `${style}<ha-card><p>${escapeHtml(this.t('loading'))}</p></ha-card>`; return; }
    const collector = this.collector();
    if (!collector) { this.shadowRoot.innerHTML = `${style}<ha-card><p>${escapeHtml(this.message || this.t('none'))}</p></ha-card>`; return; }
    const stats = collector.stats || {}, items = this.items();
    const parts = [this.t('usable', {n: stats.candidates ?? 0}), this.t('to_check', {n: stats.needs_review ?? 0})];
    if (stats.triggers) parts.push(this.t('triggers_count', {n: stats.triggers}));
    parts.push(this.t('total', {n: stats.total ?? 0}));
    const summary = parts.join(' · ');
    this.shadowRoot.innerHTML = `${style}<ha-card>
      <h2>${escapeHtml(this.config?.title || `${this.t('title')}: ${collector.title}`)}</h2>
      <div class="muted">${escapeHtml(summary)}</div>
      <div class="toolbar"><select data-filter>${['all', 'review', 'candidates', 'triggers', 'negatives', 'rejected'].map(f => `<option value="${f}" ${f === this.filter ? 'selected' : ''}>${escapeHtml(this.t(f))}</option>`).join('')}</select>
      <button data-action="refresh">${escapeHtml(this.t('refresh'))}</button>
      ${collector.review_profiles?.length ? `<button data-action="analyze" ${this.busy ? 'disabled' : ''}>${escapeHtml(this.t('analyze'))}</button>` : ''}</div>
      ${collector.has_trainer ? `<label><input type="checkbox" data-auto-extract ${collector.auto_extract !== false ? 'checked' : ''} ${this.busy ? 'disabled' : ''}> ${escapeHtml(this.t('auto_extract'))}</label>` : ''}
      ${this.message ? `<div class="notice" role="status">${escapeHtml(this.message)}</div>` : ''}
      ${items.length ? items.slice(0, this.limit).map(item => this.row(item)).join('') : `<p class="muted">${escapeHtml(this.t('empty'))}</p>`}
      ${items.length > this.limit ? `<button data-action="more">${escapeHtml(this.t('more'))}</button>` : ''}
    </ha-card>`;
    this.bind(items);
  }
  bind(items) {
    const root = this.shadowRoot, byKey = new Map(items.map(item => [this.key(item), item]));
    root.querySelector('[data-filter]').onchange = event => { this.filter = event.target.value; this.limit = 30; this.render(); };
    root.querySelector('[data-action="refresh"]').onclick = () => this.load();
    const analyze = root.querySelector('[data-action="analyze"]');
    if (analyze) analyze.onclick = () => {
      const profiles = this.collector().review_profiles;
      return this.service('start_training', {profile: profiles.includes('review') ? 'review' : profiles[0]});
    };
    root.querySelector('[data-auto-extract]')?.addEventListener('change', event => this.service('auto_extract', {enabled: event.target.checked}));
    const more = root.querySelector('[data-action="more"]');
    if (more) more.onclick = () => { this.limit += 30; this.render(); };
    root.querySelectorAll('.item').forEach(row => {
      const item = byKey.get(row.dataset.key);
      if (!item) return;
      row.querySelector('[data-action="play"]').onclick = () => this.play(item);
      row.querySelector('[data-action="accept"]')?.addEventListener('click', () => this.review(item, 'accept'));
      row.querySelector('[data-action="negative"]')?.addEventListener('click', () => this.review(item, 'negative'));
      row.querySelector('[data-action="reject"]')?.addEventListener('click', () => this.review(item, 'reject'));
      row.querySelector('[data-action="extract"]')?.addEventListener('click', () => this.service('extract', {category: item.category, device: item.device, filename: item.filename}));
      row.querySelector('[data-action="edit"]').onclick = () => this.edit(item).catch(error => { this.message = error.message || String(error); this.render(); });
      row.querySelector('[data-action="play-selection"]')?.addEventListener('click', () => {
        if (this.playing?.key === this.editing?.key) { this.stopPlayback(); return; }
        this.playSelection().catch(error => { this.message = error.message || String(error); this.render(); });
      });
      row.querySelectorAll('[data-trim]').forEach(button => { button.onclick = () => this.trim(button.dataset.trim); });
      row.querySelectorAll('[data-edge]').forEach(input => {
        input.oninput = () => {
          const e = this.editing, value = Number(input.value);
          if (input.dataset.edge === 'start') e.start = Math.min(value, e.end - 0.05); else e.end = Math.max(value, e.start + 0.05);
          row.querySelector('.editor .wave').outerHTML = this.waveform(e.key).replace(/<div class="muted">.*<\/div>$/, '');
          row.querySelector('[data-selection]').textContent = this.selectionText();
        };
      });
    });
  }
}

if (!customElements.get('wake-word-collector-card')) customElements.define('wake-word-collector-card', WakeWordCollectorCard);
window.customCards = window.customCards || [];
if (!window.customCards.some(card => card.type === 'wake-word-collector-card')) {
  window.customCards.push({type: 'wake-word-collector-card', name: 'Wake Word Collector', description: 'Listen to, accept, reject and trim wake word recordings.'});
}
})();
