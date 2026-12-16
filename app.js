(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var params = new URLSearchParams(location.search);
  // Deal comes from the path (/43820286731) or, for old links, from ?deal=. The token comes from ?t= the first
  // time a link from Slack is opened and is then remembered in this browser, so /<deal_id> works on its own afterwards.
  var pathDeal = (location.pathname.match(/^\/(\d+)\/?$/) || [])[1] || '';
  var DEAL = (pathDeal || params.get('deal') || '').replace(/[^0-9]/g, '');
  var tokenKey = 'ds-intake-token-' + DEAL;
  var TOKEN = (params.get('t') || '').replace(/[^a-z0-9]/gi, '');
  if (DEAL && !TOKEN) { try { TOKEN = localStorage.getItem(tokenKey) || ''; } catch (e) { TOKEN = ''; } }
  var needsLink = !!DEAL && !TOKEN;
  var isDemo = !DEAL;
  var VIEWS = { discovery: 'discovery', intake: 'app', pricing: 'pricing', proposal: 'proposal', redlines: 'redlines' };
  var START_VIEW = VIEWS[location.hash.slice(1)] && location.hash.slice(1) !== 'intake' ? location.hash.slice(1) : 'intake';
  var S = { dossier: {}, values: {}, origin: {}, confirmed: {}, notes: {}, dirty: false, savedAt: null, savedBy: '' };
  var FIELDS = {}, ITEM_OF = {}, QUOTE_IDS = [];
  SPEC.sections.forEach(function (sec) { sec.items.forEach(function (it) { if (it.quote) QUOTE_IDS.push(it.id); it.fields.forEach(function (f) { FIELDS[f.key] = f; ITEM_OF[f.key] = it.id; }); }); });
  SPEC.kickoff.fields.forEach(function (f) { FIELDS[f.key] = f; ITEM_OF[f.key] = 'kickoff'; });
  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  // Keep the step bar pinned under the header: measure both so sticky side panels sit below them.
  function measureBars() { var top = document.querySelector('.top'), nav = document.querySelector('.views'); if (!top || !nav) return; var th = getComputedStyle(top).position === 'sticky' ? top.offsetHeight : 0, nh = nav.offsetHeight; document.documentElement.style.setProperty('--top-h', th + 'px'); document.documentElement.style.setProperty('--stick', (th + nh) + 'px'); }
  measureBars(); window.addEventListener('resize', measureBars); if (window.ResizeObserver) new ResizeObserver(measureBars).observe(document.querySelector('.top'));
  var ME = null; try { ME = JSON.parse(store.get('ds-intake-user') || 'null'); } catch (e) { ME = null; }
  $('who').value = (ME && ME.name) || store.get('ds-intake-who') || '';
  if (ME && !isDemo) { var back = document.createElement('a'); back.href = '/'; back.className = 'back-link'; back.textContent = ME.role === 'admin' ? '← All deals' : '← My deals'; var logo = document.querySelector('.top .logo'); logo.parentNode.insertBefore(back, logo); }
  $('who').addEventListener('input', function () { store.set('ds-intake-who', $('who').value); if (window.DSCalc && VIEWS.pricing && !$(VIEWS.pricing).hidden) { try { DSCalc.render(); } catch (e) { } } });

  function toast(msg) { var t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('on'); }, msg.length > 90 ? 6000 : 2600); }
  function banner(kind, html) { $('banner').innerHTML = html ? '<div class="' + kind + '">' + html + '</div>' : ''; }
  function api(action, extra) {
    return fetch('/api/intake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ action: action, deal: DEAL, t: TOKEN }, extra || {})) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'Bad response' }; }).then(function (j) { j._status = r.status; return j; }); });
  }
  function hasVal(v) { return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length); }
  function itemAnswered(it) { return it.fields.some(function (f) { return hasVal(S.values[f.key]) && S.values[f.key] !== 'Unknown'; }); }
  // Unusual setup: filled by the AI from calls and emails (unusual rules, integrations, student populations), no rep action,
  // so Partner Success does not re-ask at kickoff. Read-only here; it also goes into the HubSpot recap and the Partner Success handoff.
  // Custom prompt and red lines (Nov 23 2026): the same box as the Proposal tab's card, here on the intake so the rep can
  // write proposal instructions or paste the school's red lines while working the checklist. Same saved text, same actions.
  // Red lines moved out of the intake checklist (Dec 16 2026, Jay's feedback): they come back after the quote, so they live on
  // their own step (5. Red lines). Custom proposal instructions stay on the Proposal tab.
  function customBoxHtml() { return ''; }
  function fillCustomBox(withText) {
    var box = document.getElementById('cx-intake'); if (!box || !window.DSProposal || !DSProposal.custom) return;
    var c = DSProposal.custom() || {}, busy = DSProposal.customBusy ? DSProposal.customBusy() : '';
    if (withText) box.querySelectorAll('[data-cxi]').forEach(function (t) { if (document.activeElement !== t) t.value = c[t.getAttribute('data-cxi')] || ''; });
    box.querySelectorAll('[data-cxrun]').forEach(function (b) { var m = b.getAttribute('data-cxrun'); b.disabled = !!busy; b.innerHTML = busy === m ? (m === 'apply' ? 'Applying the changes…' : 'Reviewing the red lines…') : (m === 'apply' ? '&#10022; Apply to the proposal' : '&#10022; Review red lines for Woody and Drew'); });
    var res = document.getElementById('cx-intake-res'); if (res) res.innerHTML = DSProposal.customResultsHtml ? DSProposal.customResultsHtml() : '';
  }
  function odditiesHtml() {
    var od = (S.dossier.oddities || []);
    var body = od.length ? '<ul class="odd-list">' + od.map(function (o) {
      var ev = (o.evidence || []).map(function (e) { var s = srcByRef(e.ref); return '<div class="odd-ev"><span class="ref">' + esc(e.ref) + '</span> ' + (s && s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title || e.ref) + '</a>' : esc((s && s.title) || '')) + (e.quote ? ': &ldquo;' + esc(e.quote) + '&rdquo;' : '') + '</div>'; }).join('');
      return '<li><span class="odd-topic">' + esc(o.topic || 'Other') + '</span> ' + esc(o.detail || '') + ev + '</li>';
    }).join('') + '</ul>' : '<p class="hint" style="margin:0">Nothing unusual found in the calls and emails yet. This fills itself when the page is built or refreshed from new calls.</p>';
    return '<div class="sec-h" id="sec-oddities"><h2>Unusual setup (filled by the AI)</h2><span class="rule"></span></div>' +
      '<div class="card odd-card"><div class="card-b"><p class="hint" style="margin:0 0 8px">Anything the school said about unusual rules, integrations or student populations, pulled from the calls and emails. Nothing to fill in here; it goes to Partner Success with the handoff.</p>' + body + '</div></div>';
  }
  function srcByRef(ref) { return (S.dossier.sources || []).filter(function (s) { return s.ref === ref; })[0] || null; }

  function saveDraft() { if (!isDemo) store.set('ds-intake-draft-' + DEAL, JSON.stringify({ ts: Date.now(), values: S.values, origin: S.origin, confirmed: S.confirmed, notes: S.notes, pricing: DSCalc.state(), proposal: DSProposal.state() })); }
  // Step status on the section tabs and one "Next step" button, so the rep always knows where they are and what is left.
  function goTo(v, target) {
    showView(v);
    if (!target) return;
    setTimeout(function () { var el = $(target); if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 1600); }, 60);
  }
  function badge(view, txt, cls) {
    var b = document.querySelector('.views [data-view="' + view + '"]'); if (!b) return;
    var s = b.querySelector('.vst'); if (!txt) { if (s) s.remove(); return; }
    if (!s) { s = document.createElement('span'); b.appendChild(s); }
    s.className = 'vst ' + (cls || ''); s.textContent = txt;
  }
  function updateSteps() {
    if (!S.dossier || !window.DSCalc || !window.DSProposal) return;
    var a = assessIntake(S.values, null, S.confirmed), P = DSCalc.state(), g = DSCalc.gate ? DSCalc.gate() : null, ps = DSProposal.status ? DSProposal.status() : {};
    var approved = !!(P && P.status === 'approved');
    var got = 5 - (a.quoteMissing || []).length;
    badge('intake', a.quoteReady ? 'QUOTE ✓' : got + '/5 QUOTE', a.quoteReady ? 'ok' : 'warn');
    badge('pricing', approved ? 'Approved ✓' : 'Draft', approved ? 'ok' : 'warn');
    var rl = DSProposal.redlineStatus ? DSProposal.redlineStatus() : {};
    badge('redlines', rl.applied ? 'Applied ✓' : rl.reviewed ? 'Reviewed' : rl.pasted ? 'Pasted' : '', rl.applied ? 'ok' : rl.pasted ? 'warn' : '');
    badge('proposal', !ps.generated ? '' : ps.stale ? 'Out of date' : ps.attached ? 'In HubSpot ✓' : ps.reviewed ? 'Reviewed' : 'Generated', ps.stale ? 'warn' : ps.attached ? 'ok' : '');
    var n;
    if (!approved) {
      var block = g && !g.ok ? (g.checks || []).filter(function (c) { return !c.ok && !c.optional; }) : [];
      n = block.length ? { t: 'Next: ' + block[0].text, v: 'pricing', to: 'p-approve' } : { t: 'Next: approve the pricing', v: 'pricing', to: 'p-approve' };
    } else if (!ps.generated || ps.stale) n = { t: ps.stale ? 'Next: regenerate the proposal' : 'Next: generate the proposal', v: 'proposal', to: 'pr-gen' };
    else if (!ps.reviewed) n = { t: 'Next: proof the proposal', v: 'proposal', to: 'pr-review' };
    else if (!ps.attached) n = { t: 'Next: attach the PDF to HubSpot', v: 'proposal', to: 'pr-review' };
    else n = { t: 'Ready to send ✓', v: 'proposal', to: 'pr-print', done: true };
    var nb = $('next-step');
    if (!nb) { nb = document.createElement('button'); nb.type = 'button'; nb.id = 'next-step'; document.querySelector('.views-in').appendChild(nb); nb.addEventListener('click', function () { goTo(nb.getAttribute('data-v'), nb.getAttribute('data-to')); }); }
    nb.className = 'next-step' + (n.done ? ' done' : ''); nb.textContent = n.t; nb.setAttribute('data-v', n.v); nb.setAttribute('data-to', n.to);
  }
  var stepT = null;
  function stepsSoon() { clearTimeout(stepT); stepT = setTimeout(updateSteps, 120); }
  document.addEventListener('input', stepsSoon, true);
  document.addEventListener('click', stepsSoon, true);

  function showView(v) {
    if (!VIEWS[v]) v = 'intake';
    Object.keys(VIEWS).forEach(function (k) { $(VIEWS[k]).hidden = k !== v; });
    document.querySelectorAll('[data-view]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === v); });
    if (v === 'pricing') DSCalc.render();
    if (v === 'proposal') DSProposal.render();
    if (v === 'intake') fillCustomBox(true);
    if (v === 'discovery') DSDiscovery.render();
    if (v === 'redlines' && DSProposal.renderRedlines) DSProposal.renderRedlines();
    try { history.replaceState(null, '', location.pathname + location.search + (v === 'intake' ? '' : '#' + v)); } catch (e) { }
    stepsSoon();
  }
  document.querySelectorAll('[data-view]').forEach(function (b) { b.addEventListener('click', function () { showView(b.getAttribute('data-view')); window.scrollTo({ top: 0 }); }); });
  var HOST = {
    customChanged: function () { fillCustomBox(false); renderSide(); },
    values: function () { return S.values; }, dossier: function () { return S.dossier; }, discovery: function () { return S.discovery; }, assess: function () { return assessIntake(S.values, null, S.confirmed); },
    dirty: function () { S.dirty = true; setSaveState(); saveDraft(); }, save: function () { save(); },
    toast: function (m) { toast(m); },
    go: function (v, target) { goTo(v, target); },
    draftHeard: function () {
      if (isDemo) return Promise.resolve({ ok: false, error: 'Demo page: the AI draft runs only on real deals.' });
      return api('heard', {});
    },
    revise: function (p) {
      if (isDemo) return Promise.resolve({ ok: false, error: 'Demo page: instructions and redlines run only on real deals.' });
      return api('revise', p);
    },
    askReview: function (p) {
      if (isDemo) return Promise.resolve({ ok: false, error: 'Demo page: review requests go out only on real deals.' });
      return api('review', { ref: p.ref, by: p.by, institution: (S.dossier.institution || {}).name || '', dealName: (S.dossier.deal || {}).name || '' });
    },
    // Proposal PDF: printed on the server with the same print styles, then uploaded to HubSpot Files and attached to the deal.
    attachPdf: function (p) {
      if (isDemo) return Promise.resolve({ ok: false, demo: true, error: 'Demo page: the PDF is attached to HubSpot only on real deals.' });
      return fetch('/api/proposal-pdf', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ deal: DEAL, t: TOKEN }, p)) })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'Unexpected response (' + r.status + ').' }; }); })
        .catch(function () { return { ok: false, error: 'Network error while creating the PDF.' }; });
    },
    // Download (Dec 16 2026): the same server-side print as the HubSpot copy, returned as a file and named for the school.
    downloadPdf: function (p) {
      if (isDemo) return Promise.resolve({ demo: true });
      return fetch('/api/proposal-pdf', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ deal: DEAL, t: TOKEN, download: true }, p)) })
        .then(function (r) { if (r.ok && /pdf/.test(r.headers.get('content-type') || '')) return r.blob().then(function (b) { return { blob: b }; }); return r.json().catch(function () { return { error: 'Unexpected response (' + r.status + ').' }; }); })
        .catch(function () { return { error: 'Network error while creating the PDF.' }; });
    },
    who: function () { return $('who').value.trim(); },
    // Deal owner (signed in with their personal link) or an admin: the intake questions do not block pricing approval.
    isOwner: function () {
      var dl = (S.dossier || {}).deal || {}; var oe = String(dl.ownerEmail || '').toLowerCase(), on = String(dl.ownerName || '').trim().toLowerCase();
      if (ME) { if (ME.role === 'admin') return true; if (oe && String(ME.email || '').toLowerCase() === oe) return true; if (on && String(ME.name || '').trim().toLowerCase() === on) return true; }
      // Opened from the Slack or HubSpot link (no personal sign-in): the name box matches the deal owner (full name or first name).
      var w = $('who').value.trim().toLowerCase(); if (!w || !on) return false;
      return w === on || w === on.split(/\s+/)[0];
    }, needWho: function () { $('who').focus(); toast('Add your name first, so the team knows who approved it.'); },
    showView: function (v) { showView(v); window.scrollTo({ top: 0 }); },
    goItem: function (id) { showView('intake'); var el = document.getElementById(id); if (el) setTimeout(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50); }
  };
  DSCalc.mount(HOST); DSProposal.mount(HOST); DSDiscovery.mount(HOST);

  function load(data, demo) {
    S.dossier = data.dossier || {};
    var saved = data.answers || {};
    var dfields = S.dossier.fields || {};
    S.values = {}; S.origin = {};
    Object.keys(dfields).forEach(function (k) { if (FIELDS[k]) { S.values[k] = dfields[k].value; S.origin[k] = 'ai'; } });
    if (saved.values) Object.keys(saved.values).forEach(function (k) { if (FIELDS[k]) { S.values[k] = saved.values[k]; S.origin[k] = (saved.origin && saved.origin[k]) || 'rep'; } });
    S.confirmed = saved.confirmed || {}; S.notes = saved.notes || {}; S.pricing = saved.pricing || null; S.proposal = saved.proposal || null; S.discovery = data.discovery || null;
    S.savedAt = data.saved_at || saved.savedAt || null; S.savedBy = data.saved_by || '';
    var draft = !demo && store.get('ds-intake-draft-' + DEAL);
    if (draft) { try { var d = JSON.parse(draft); if (d && d.ts && (!S.savedAt || d.ts > Date.parse(S.savedAt))) { S.values = d.values || S.values; S.origin = d.origin || S.origin; S.confirmed = d.confirmed || S.confirmed; S.notes = d.notes || S.notes; if (d.pricing) S.pricing = d.pricing; if (d.proposal) S.proposal = d.proposal; S.dirty = true; } } catch (e) { } }
    // "Custom items" replaced "everything is live today": old answers (saved or from the AI) keep their meaning in the new wording.
    var GA_MAP = { 'Confirmed': 'No custom items', 'Roadmap items present': 'Yes, on the roadmap' }; if (GA_MAP[S.values.all_ga]) S.values.all_ga = GA_MAP[S.values.all_ga];
    // Item 7 is now "do they plan to integrate"; deals answered before keep their answer through the write-back details.
    if (!S.values.integrate) { var WB = ['wb_leads', 'wb_transcripts_in', 'wb_coursework', 'wb_rules'], wbv = WB.map(function (k) { return S.values[k]; }).filter(function (x) { return x && x !== 'Unknown'; });
      if (wbv.some(function (x) { return x === 'Wanted' || x === 'Required for go-live'; })) { S.values.integrate = 'Yes, planning to integrate'; S.origin.integrate = S.origin.wb_coursework || S.origin.wb_leads || 'ai'; }
      else if (wbv.length >= 2 && wbv.every(function (x) { return x === 'Not needed'; })) { S.values.integrate = 'Not going to integrate'; S.origin.integrate = S.origin.wb_coursework || 'ai'; } }
    renderHeader(demo); renderApp(); DSCalc.load(S.pricing); DSProposal.load(S.proposal); fillCustomBox(true); renderSide(); setSaveState(); showView(START_VIEW);
  }

  function renderHeader(demo) {
    var d = S.dossier.deal || {}, inst = S.dossier.institution || {};
    $('d-title').textContent = (inst.name || d.name || 'Sales intake');
    var meta = [];
    var pills = (demo ? '<span class="pill demo">Demo data</span> ' : '') + (d.stageLabel ? '<span class="pill">' + esc(d.stageLabel) + '</span>' : '');
    if (d.name && d.name !== inst.name) meta.push(esc(d.name));
    if (d.ownerName || d.ownerEmail) meta.push('Owner: ' + esc(d.ownerName || d.ownerEmail));
    if (inst.fte) meta.push('FTE ' + esc(inst.fte));
    if (S.dossier.builtAt) meta.push('Sources read ' + new Date(S.dossier.builtAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }));
    if (d.url) meta.push('<a href="' + esc(d.url) + '" target="_blank" rel="noopener" style="color:#7DD3FC">Open in HubSpot</a>');
    $('d-meta').innerHTML = pills + ' ' + meta.join(' · ');
    $('b-refresh').disabled = demo; $('b-save').disabled = false;
  }

  function fieldHtml(f) {
    if (f.key === 'crm_other' && S.values.crm_name !== 'Other' && !S.values.crm_other) return '';
    var v = S.values[f.key], origin = S.origin[f.key], ai = (S.dossier.fields || {})[f.key];
    var tag = '';
    if (origin === 'ai' && ai) tag = '<button type="button" class="ai ' + (ai.confidence === 'low' ? 'low' : '') + '" data-ev="' + f.key + '" title="Prefilled from the sources. Click for the evidence.">AI · ' + esc(ai.confidence) + (ai.evidence && ai.evidence[0] ? ' · ' + esc(ai.evidence[0].ref) : '') + '</button>';
    else if (origin === 'rep') tag = '<span class="rep">Rep</span>';
    var ctl = '';
    if (f.type === 'choice' || f.type === 'multi') {
      ctl = '<div class="chips" role="group" aria-label="' + esc(f.label) + '">' + f.options.map(function (o) {
        var on = f.type === 'multi' ? (Array.isArray(v) && v.indexOf(o) >= 0) : v === o;
        return '<button type="button" class="chip' + (on ? ' on' : '') + (o === 'Unknown' ? ' unk' : '') + '" aria-pressed="' + on + '" data-k="' + f.key + '" data-o="' + esc(o) + '">' + esc(o) + '</button>';
      }).join('') + '</div>';
    } else if (f.type === 'date') {
      ctl = '<input class="t" type="date" data-k="' + f.key + '" value="' + esc(v || '') + '" style="max-width:200px">';
      // Item 13 (Nov 18 2026): the rep can record that no date was confirmed yet. Kept as its own flag so the date stays a date;
      // it does not count as answered for QUOTE.
      if (f.key === 'live_date') { var tbd = S.values.live_date_tbd === 'No date confirmed yet'; ctl = '<div class="chips" style="align-items:center">' + ctl + '<button type="button" class="chip unk' + (tbd ? ' on' : '') + '" aria-pressed="' + tbd + '" data-tbd="live_date">No date confirmed yet</button></div>'; }
    } else {
      ctl = '<input class="t" type="text" data-k="' + f.key + '" value="' + esc(v || '') + '">';
    }
    var ev = '';
    if (ai && ai.evidence && ai.evidence.length) ev = '<div class="ev" id="ev-' + f.key + '">' + (origin !== 'ai' ? '<span class="src">AI suggested: ' + esc(Array.isArray(ai.value) ? ai.value.join(', ') : ai.value) + '</span>' : '') + ai.evidence.map(function (e) { var s = srcByRef(e.ref) || {}; return '<div><q>' + esc(e.quote) + '</q><span class="src">' + esc(e.ref) + ' · ' + esc(s.title || '') + (s.date ? ' · ' + esc(s.date) : '') + (s.url ? ' · <a href="' + esc(s.url) + '" target="_blank" rel="noopener">open</a>' : '') + '</span></div>'; }).join('') + '</div>';
    return '<div class="f"><div class="f-l">' + esc(f.label) + tag + '</div>' + ctl + ev + '</div>';
  }

  function renderApp() {
    var html = '<aside class="left" id="left"></aside><main id="main">';
    SPEC.sections.forEach(function (sec) {
      html += '<div class="sec-h" id="sec-' + sec.id + '"><h2>' + esc(sec.title) + '</h2><span class="rule"></span></div>';
      sec.items.forEach(function (it) {
        var done = !!S.confirmed[it.id];
        html += '<section class="card item' + (it.quote ? ' quote' : '') + (done ? ' done' : '') + '" id="' + it.id + '">' +
          '<div class="item-h"><div class="num">' + it.n + '</div><h3>' + esc(it.title) + (it.quote ? '<span class="badge quote">Quote</span>' : '') + '</h3>' +
          '<label class="confirm' + (done ? ' on' : '') + '"><input type="checkbox" data-confirm="' + it.id + '"' + (done ? ' checked' : '') + '> Confirmed with the school</label></div>' +
          (it.hint || it.say ? '<details class="guide"><summary>How to ask it</summary>' + (it.hint ? '<p class="hint">' + esc(it.hint) + '</p>' : '') + (it.say ? '<div class="say">' + esc(it.say) + '</div>' : '') + '</details>' : '') +
          '<div class="fields">' + it.fields.map(fieldHtml).join('') + '</div>' +
          '<details class="notes"' + (S.notes[it.id] ? ' open' : '') + '><summary>Notes</summary><textarea class="t" data-note="' + it.id + '" placeholder="What they said, in their words">' + esc(S.notes[it.id] || '') + '</textarea></details>' +
          '</section>';
      });
    });
    html += odditiesHtml();
    html += customBoxHtml();
    html += '<div class="sec-h" id="sec-kickoff"><h2>' + esc(SPEC.kickoff.title) + '</h2><span class="rule"></span></div>';
    html += DSDrawer.html('in-kickoff', 'Kickoff extras for Partner Success', SPEC.kickoff.fields.filter(function (f) { return hasVal(S.values[f.key]); }).length + ' of ' + SPEC.kickoff.fields.length + ' filled', '<p class="hint" style="margin:0">' + esc(SPEC.kickoff.note) + '</p><div class="kick-grid">' + SPEC.kickoff.fields.map(fieldHtml).join('') + '</div>');
    html += DSDrawer.html('in-sayonce', 'Things to say once, in writing', '4 lines', '<ul class="say-once">' +
      ['We are domestic: international transcripts and WES or ECE evaluations are not something we evaluate.', 'Prior learning, portfolio, and industry certifications (ServSafe, NCLEX) are not an intake source.', 'Historical catalog lookup and public equivalency search, the two things schools use TES and Transferology for, are not things we replace.', 'Reverse transfer, Parchment and Clearinghouse connectors, EDI/PESC, a native mobile app, and single-tenant hosting: not offered.'].map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>');
    html += '</main><aside class="right" id="right"></aside>';
    var app = $('app'); app.className = 'wrap'; app.innerHTML = html;
  }

  function renderSide() {
    var a = assessIntake(S.values, null, S.confirmed);
    var names = { q1: 'Populations and rules', q5: 'SIS, hosting, replacement', q7: 'Do they plan to integrate', q8: 'Integration gates go-live', q13: 'What live means, and the date' };
    var nums = { q1: 1, q5: 5, q7: 7, q8: 8, q13: 13 };
    var answered = SPEC.sections.reduce(function (n, s) { return n + s.items.filter(itemAnswered).length; }, 0);
    var confirmedN = Object.keys(S.confirmed).filter(function (k) { return S.confirmed[k]; }).length;
    var left = '<div class="card gate ' + (a.quoteReady ? 'ready' : 'hold') + '"><div class="gate-top"><div class="big">' + (5 - a.quoteMissing.length) + '/5</div><div><div class="lbl">' + (a.quoteReady ? 'Ready to quote' : 'Not ready to quote') + '</div><div class="sub">QUOTE items answered</div></div></div>' +
      '<ul class="qlist">' + Object.keys(names).map(function (k) { return '<li data-go="' + k + '"><span class="qdot ' + (a.quote[k] ? 'ok' : 'no') + '">' + (a.quote[k] ? '&#10003;' : nums[k]) + '</span>' + esc(names[k]) + '</li>'; }).join('') + '</ul>' +
      (a.quoteReady ? '' : '<div class="script">If they ask for a quote first: "Hold on one second. For me to scope this properly, I have to ask you a few questions. Give me the basics and I’ll get you a quote."</div>') + '</div>';
    var nSpec = a.flags.filter(function (f) { return f.level === 'specialist'; }).length;
    left += DSDrawer.html('in-flags', 'Specialist on the next call?', a.flags.length ? (nSpec ? '<span class="warn-tag">' + nSpec + ' specialist</span> ' : '') + (a.flags.length - nSpec ? (a.flags.length - nSpec) + ' to watch' : '') : 'Routine', (a.flags.length ? '<ul class="flags">' + a.flags.map(function (f) { return '<li class="' + f.level + '"><span class="tag">' + (f.level === 'specialist' ? 'Bring a specialist' : 'Watch out') + ' · item ' + f.item + '</span>' + esc(f.text) + '</li>'; }).join('') + '</ul>' : '<p class="empty">Routine so far. Familiar stacks (Colleague on-prem + Slate, Banner + Slate with files in, J1 + standard Salesforce, PeopleSoft + Slate with files in) need no specialist.</p>'));
    left += '<div class="card"><div class="card-h">Progress</div><div class="card-b"><div style="display:flex;justify-content:space-between;font-size:12.5px"><span>' + answered + ' of ' + SPEC.sections.reduce(function (n, s) { return n + s.items.length; }, 0) + ' have an answer</span><span>' + confirmedN + ' confirmed</span></div><div class="progress"><i style="width:' + Math.round(answered / 18 * 100) + '%"></i></div><ul class="nav">' +
      SPEC.sections.map(function (s) { var n = s.items.filter(itemAnswered).length; return '<li><a href="#sec-' + s.id + '">' + esc(s.title) + '<b>' + n + '/' + s.items.length + '</b></a></li>'; }).join('') + '<li><a href="#sec-oddities">Unusual setup<b>' + (S.dossier.oddities || []).length + '</b></a></li>' + '<li><a href="#sec-kickoff">Nice to haves<b>PS</b></a></li></ul></div></div>';
    $('left').innerHTML = left;

    var d = S.dossier, c = d.counts || {};
    var right = '';
    if (d.summary) right += DSDrawer.html('in-summary', 'What we know', 'AI summary', '<p class="summary">' + esc(d.summary) + '</p>');
    if ((d.openQuestions || []).length) right += DSDrawer.html('in-ask', 'Ask next', d.openQuestions.length + ' question' + (d.openQuestions.length > 1 ? 's' : ''), '<ul class="ul">' + d.openQuestions.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>');
    if ((d.risks || []).length) right += DSDrawer.html('in-risks', 'Risks the sources show', d.risks.length + ' risk' + (d.risks.length > 1 ? 's' : ''), '<ul class="ul">' + d.risks.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>');
    if ((d.contacts || []).length) right += DSDrawer.html('in-contacts', 'Contacts on the deal', String(d.contacts.length), '<ul class="contacts">' + d.contacts.map(function (p) { return '<li><b>' + esc(p.name || p.email) + '</b>' + (p.title ? ', ' + esc(p.title) : '') + '</li>'; }).join('') + '</ul>');
    right += DSDrawer.html('in-sources', 'Sources read', (d.sources || []).length + ' sources' + (d.aiOk === false ? ' · <span class="warn-tag">AI pending</span>' : ''), '<div class="counts">' +
      [['transcripts', 'call transcripts'], ['emails', 'emails'], ['meetings', 'meetings'], ['notes', 'notes'], ['calls', 'calls'], ['zoom', 'Zoom recordings'], ['starbridge', 'Starbridge']].map(function (p) { return '<span>' + (c[p[0]] || 0) + ' ' + p[1] + '</span>'; }).join('') + '</div>' +
      '<ul class="src-list" style="margin-top:10px">' + (d.sources || []).map(function (s) { return '<li><span class="ref">' + esc(s.ref) + '</span><span>' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>' : esc(s.title)) + (s.date ? '<span class="d"> · ' + esc(s.date) + '</span>' : '') + '</span></li>'; }).join('') + '</ul>' +
      (d.aiOk === false ? '<p class="empty" style="margin-top:8px">The AI extraction failed on the last build. Fields show what the rep entered.</p>' : ''));
    $('right').innerHTML = right;
    DSCalc.render(); DSDiscovery.render(); DSProposal.render(); if (DSProposal.renderRedlines) DSProposal.renderRedlines();
  }

  function setSaveState() {
    stepsSoon();
    var el = $('save-state');
    if (S.dirty) { el.textContent = 'Unsaved changes'; el.className = 'save-state dirty'; }
    else if (S.savedAt) { el.textContent = 'Saved ' + new Date(S.savedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + (S.savedBy ? ' by ' + S.savedBy : ''); el.className = 'save-state'; }
    else { el.textContent = isDemo ? 'Demo: saves stay in this browser' : 'Not saved yet'; el.className = 'save-state'; }
  }
  function touch(itemId) {
    S.dirty = true; setSaveState();
    if (!isDemo) saveDraft();
    if (itemId && itemId !== 'kickoff') { var sec = document.getElementById(itemId); if (sec) { var it = null; SPEC.sections.forEach(function (s) { s.items.forEach(function (x) { if (x.id === itemId) it = x; }); }); if (it) sec.querySelector('.fields').innerHTML = it.fields.map(fieldHtml).join(''); } }
    renderSide();
  }

  document.addEventListener('click', function (e) {
    var cxr = e.target.closest && e.target.closest('[data-cxrun]'); if (cxr) { DSProposal.runCustom(cxr.getAttribute('data-cxrun')); return; }
    var cxg = e.target.closest && e.target.closest('[data-cxgo]'); if (cxg) { showView('proposal'); window.scrollTo(0, 0); return; }
    var tbdChip = e.target.closest('[data-tbd]');
    if (tbdChip) {
      var tk = tbdChip.getAttribute('data-tbd'), on2 = S.values[tk + '_tbd'] === 'No date confirmed yet';
      S.values[tk + '_tbd'] = on2 ? '' : 'No date confirmed yet'; S.origin[tk + '_tbd'] = 'rep';
      if (!on2) { S.values[tk] = ''; S.origin[tk] = 'rep'; }
      touch(ITEM_OF[tk]); return;
    }
    var chip = e.target.closest('.chip');
    if (chip) {
      var k = chip.getAttribute('data-k'), o = chip.getAttribute('data-o'), f = FIELDS[k];
      if (f.type === 'multi') { var arr = Array.isArray(S.values[k]) ? S.values[k].slice() : []; var i = arr.indexOf(o); if (i >= 0) arr.splice(i, 1); else arr.push(o); S.values[k] = arr; }
      else S.values[k] = S.values[k] === o ? '' : o;
      S.origin[k] = 'rep';
      if (k === 'crm_name' && S.values.crm_name !== 'Other' && S.values.crm_other) { S.values.crm_other = ''; S.origin.crm_other = 'rep'; }
      if (ITEM_OF[k] === 'kickoff') { chip.parentNode.parentNode.outerHTML = fieldHtml(f); touch(null); } else touch(ITEM_OF[k]);
      return;
    }
    var ai = e.target.closest('[data-ev]');
    if (ai) { var ev = document.getElementById('ev-' + ai.getAttribute('data-ev')); if (ev) ev.classList.toggle('open'); return; }
    var go = e.target.closest('[data-go]');
    if (go) { var tgt = document.getElementById(go.getAttribute('data-go')); if (tgt) tgt.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  document.addEventListener('input', function (e) {
    if (e.target.matches && e.target.matches('[data-cxi]')) { DSProposal.setCustom(e.target.getAttribute('data-cxi'), e.target.value); touch(null); return; }
    var t = e.target;
    if (t.matches('input.t[data-k="live_date"]') && t.value && S.values.live_date_tbd) { S.values.live_date_tbd = ''; S.origin.live_date_tbd = 'rep'; var tc = document.querySelector('[data-tbd="live_date"]'); if (tc) { tc.classList.remove('on'); tc.setAttribute('aria-pressed', 'false'); } }
    if (t.matches('input.t[data-k]')) { S.values[t.getAttribute('data-k')] = t.value; S.origin[t.getAttribute('data-k')] = 'rep'; S.dirty = true; setSaveState(); renderSide(); if (!isDemo) saveDraft(); }
    if (t.matches('[data-note]')) { S.notes[t.getAttribute('data-note')] = t.value; S.dirty = true; setSaveState(); }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.matches('[data-confirm]')) { var id = t.getAttribute('data-confirm'); S.confirmed[id] = t.checked; var sec = document.getElementById(id); sec.classList.toggle('done', t.checked); t.parentNode.classList.toggle('on', t.checked); S.dirty = true; setSaveState(); renderSide(); }
  });

  function answersPayload() { return { values: S.values, origin: S.origin, confirmed: S.confirmed, notes: S.notes, pricing: DSCalc.state(), proposal: DSProposal.state(), savedAt: new Date().toISOString(), specVersion: SPEC.version }; }
  function save() {
    var a = assessIntake(S.values, null, S.confirmed), who = $('who').value.trim();
    if (!who) { $('who').focus(); toast('Add your name first, so the team knows who saved it.'); return; }
    if (isDemo) { store.set('ds-intake-demo', JSON.stringify(answersPayload())); S.dirty = false; S.savedAt = new Date().toISOString(); S.savedBy = who; setSaveState(); toast('Demo saved in this browser only.'); return; }
    $('b-save').disabled = true; $('b-save').textContent = 'Saving…';
    var answeredN = SPEC.sections.reduce(function (n, s) { return n + s.items.filter(itemAnswered).length; }, 0);
    api('save', { answers: answersPayload(), savedBy: who, quoteReady: a.quoteReady, specialistNeeded: a.specialistNeeded, quoteMissing: a.quoteMissing, flags: a.flags, itemsAnswered: answeredN, recap: recapText(), pricing: DSCalc.summary(), proposal: DSProposal.summary() })
      .then(function (r) {
        if (r.ok) { S.dirty = false; S.savedAt = r.saved_at || new Date().toISOString(); S.savedBy = who; store.set('ds-intake-draft-' + DEAL, ''); var ps = DSCalc.summary(); toast(r.hubspot === 'ok' ? 'Saved and sent to HubSpot (note, deal card' + (r.company_updated ? ', company card' : '') + (r.line_items ? ', ' + r.line_items + ' line item' + (r.line_items > 1 ? 's' : '') : '') + ')' + (ps && ps.primary ? '. Pricing synced: ' + ps.primary + ' (' + ps.status + ')' : '') + '.' : 'Saved here, but HubSpot did not accept the update. Daniel has been notified.'); }
        else toast(r.error || 'Save failed.');
      }).catch(function () { toast('Save failed: network error.'); })
      .then(function () { $('b-save').disabled = false; $('b-save').textContent = 'Save'; setSaveState(); });
  }
  $('b-save').addEventListener('click', save);
  document.addEventListener('keydown', function (e) { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); } });
  window.addEventListener('beforeunload', function (e) { if (S.dirty && !isDemo) { e.preventDefault(); e.returnValue = ''; } });

  $('b-refresh').addEventListener('click', function () {
    $('b-refresh').disabled = true;
    api('build').then(function (r) { toast(r.ok ? 'Refresh started. New calls and transcripts take about 5 minutes to show up: reload the page then. Your answers are kept.' : (r.error || 'Refresh failed.')); }).catch(function () { toast('Refresh failed.'); }).then(function () { setTimeout(function () { $('b-refresh').disabled = false; }, 4000); });
  });

  function recapText() {
    var a = assessIntake(S.values, null, S.confirmed), d = S.dossier, lines = [];
    lines.push('Sales intake: ' + ((d.institution || {}).name || '') + (d.deal && d.deal.stageLabel ? ' (' + d.deal.stageLabel + ')' : ''));
    lines.push(a.quoteReady ? 'Ready to quote: all five QUOTE items answered.' : 'Not ready to quote. Missing: ' + a.quoteMissing.map(function (q) { return 'item ' + q.slice(1); }).join(', ') + '.');
    lines.push('');
    SPEC.sections.forEach(function (sec) { sec.items.forEach(function (it) {
      var parts = it.fields.filter(function (f) { return hasVal(S.values[f.key]); }).map(function (f) { var v = S.values[f.key]; return f.label + ': ' + (Array.isArray(v) ? v.join(', ') : v); });
      if (it.id === 'q13' && S.values.live_date_tbd && !hasVal(S.values.live_date)) parts.push('The date that matters: No date confirmed yet');
      if (parts.length || S.notes[it.id]) lines.push(it.n + '. ' + it.title + (S.confirmed[it.id] ? ' [confirmed]' : '') + '\n   ' + parts.join('; ') + (S.notes[it.id] ? '\n   Notes: ' + S.notes[it.id] : ''));
    }); });
    var odd = (S.dossier.oddities || []).map(function (o) { return '   ' + (o.topic || 'Other') + ': ' + (o.detail || ''); });
    if (odd.length) { lines.push(''); lines.push('Unusual setup (from calls and emails):'); lines = lines.concat(odd); }
    var nice = SPEC.kickoff.fields.filter(function (f) { return hasVal(S.values[f.key]); }).map(function (f) { var v = S.values[f.key]; return '   ' + f.label + ': ' + (Array.isArray(v) ? v.join(', ') : v); });
    if (nice.length) { lines.push(''); lines.push('Nice to haves:'); lines = lines.concat(nice); }
    if (a.flags.length) { lines.push(''); lines.push('Flags:'); a.flags.forEach(function (f) { lines.push('- ' + (f.level === 'specialist' ? '[specialist] ' : '') + f.text); }); }
    lines = lines.concat(DSCalc.recapLines());
    return lines.join('\n');
  }
  $('b-copy').addEventListener('click', function () {
    var text = recapText();
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('Recap copied. Paste it into HubSpot or Slack.'); }).catch(function () { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Recap copied.'); } catch (e) { toast('Copy failed.'); } ta.remove(); });
  });

  // Pop-out editor (Dec 16 2026, Jay's feedback): long AI drafts are hard to edit in a small box. Any textarea inside a label
  // with a [data-popout] button opens in a large window; Save writes the text back into the box and fires its input event,
  // so the owning module saves it exactly as if it had been typed there.
  function popOut(ta, title) {
    var bg = document.createElement('div'); bg.className = 'pop-bg';
    bg.innerHTML = '<div class="pop" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="pop-h"><b>' + esc(title) + '</b><span class="hint" style="margin:0">Esc to cancel · Ctrl or Cmd + Enter to save</span></div>' +
      '<textarea class="t pop-t" spellcheck="true"></textarea><div class="pop-f"><button type="button" class="btn" data-pop="cancel">Cancel</button><button type="button" class="btn primary" data-pop="save">Save and close</button></div></div>';
    var pt = bg.querySelector('.pop-t'); pt.value = ta.value; if (ta.placeholder) pt.placeholder = ta.placeholder;
    var close = function (keep) {
      if (keep && pt.value !== ta.value) { ta.value = pt.value; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.dispatchEvent(new Event('change', { bubbles: true })); }
      document.removeEventListener('keydown', onKey, true); bg.remove(); document.body.classList.remove('pop-open'); try { ta.focus({ preventScroll: true }); } catch (e) { }
    };
    var onKey = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.stopPropagation(); close(true); } };
    bg.addEventListener('click', function (e) { var b = e.target.closest('[data-pop]'); if (b) close(b.getAttribute('data-pop') === 'save'); else if (e.target === bg) close(pt.value === ta.value ? false : window.confirm('Keep your changes?')); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(bg); document.body.classList.add('pop-open'); pt.focus(); pt.setSelectionRange(0, 0); pt.scrollTop = 0;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-popout]'); if (!b) return;
    e.preventDefault();
    var lab = b.closest('label'), ta = lab && lab.querySelector('textarea'); if (!ta) return;
    var title = b.getAttribute('data-popout') || (lab.firstChild && lab.firstChild.nodeType === 3 ? lab.firstChild.textContent.trim() : 'Edit');
    popOut(ta, title);
  });
  window.DSPopOut = popOut;

  if (isDemo) {
    banner('info', '<b>Demo.</b> This is fictional data showing what a rep sees. Real intakes open from the Slack message with a link that carries the deal and a private token.');
    var demoSaved = null; try { demoSaved = JSON.parse(store.get('ds-intake-demo') || 'null'); } catch (e) { }
    load({ dossier: DEMO, answers: demoSaved || {} }, true);
  } else {
    var KEY = store.get('ds-intake-key') || '';
    // Signed-in team members can open any deal page: a link without a token (or with an old one) is resolved with
    // their personal access key. Everyone else still needs the full link from HubSpot or Slack.
    var withKey = function () {
      return fetch('/api/intake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'token', k: KEY, deal: DEAL }) })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'Bad response' }; }); })
        .then(function (r) { if (r.ok && r.t) { TOKEN = String(r.t); return api('get'); } return r; });
    };
    var fail = function (r) {
      try { localStorage.removeItem(tokenKey); } catch (e) { }
      $('d-title').textContent = 'Sales intake'; $('b-save').disabled = true; $('b-refresh').disabled = true;
      $('app').innerHTML = '<div class="loading">' + (KEY ? esc(r.error || 'Could not load this intake.') : 'This link is missing its private key. Open your personal access link once on this browser and every deal link works, or open the deal from the Sales Intake field in HubSpot or the Slack message.') + '</div>';
      if (r.inactive) banner('info', 'The n8n workflow <b>Sales Intake API</b> is not active yet.');
    };
    var first = needsLink ? (KEY ? withKey() : Promise.resolve({ ok: false })) : api('get').then(function (r) { return (!r.ok && KEY && !r.inactive) ? withKey() : r; });
    first.then(function (r) {
      if (!r.ok) { fail(r); return; }
      try { localStorage.setItem(tokenKey, TOKEN); } catch (e) { }
      var shareUrl = '/' + DEAL + '?t=' + TOKEN + (START_VIEW !== 'intake' ? '#' + START_VIEW : ''); if (location.pathname + location.search + location.hash !== shareUrl) { try { history.replaceState(null, '', shareUrl); } catch (e) { } }
      load(r, false);
    }).catch(function () { $('app').innerHTML = '<div class="loading">Network error. Try again.</div>'; });
  }
})();
