/* Proposal tab: builds the client proposal (degreesight-proposal layout) from the approved pricing, the intake and the
   deal. Every option from the calculator prints, the starred one is marked primary. The MSA (April 2026) is appended
   verbatim; edits are allowed but flag the proposal for legal review. Generating needs approved pricing. */
window.DSProposal = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var money2 = function (n) { return '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var money = function (n) { return '$' + Math.round(Number(n) || 0).toLocaleString('en-US'); };
  var fmtD = function (iso) { return iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; };

  var DESC = {
    'Installation': 'One-time implementation and onboarding: policy review workshop, {SIS} equivalency import, sandbox validation, {CRM} integration, single sign-on, and training.',
    'Inbound': 'A {SCHOOL}-branded transcript evaluation engine to help you recruit and enroll more students with prior credit (transfer, AP, CLEP, IB, dual enrollment), including transcript OCR, instant unofficial credit evaluation, and lead delivery into {CRM}.',
    'Insight': 'A {SCHOOL}-branded "what-if" audit engine that helps prospective students determine how their credits fit a given program of study at your institution.',
    'Planner': 'Degree planning for admitted and enrolled students, built on the same equivalency and audit data.',
    'Consultative Services': 'Transfer policy and workflow consulting delivered by the Partner Success team, scoped in the kickoff workshop.',
    'Custom': 'Custom line as agreed with {SCHOOL}.',
    'Custom development': 'Custom development as scoped in the Solutions Engineering review: a rough order of magnitude until the stories and prototype are defined.'
  };
  var NAME = { 'Installation': 'One-Time Implementation', 'Inbound': 'DegreeSight "Inbound" - Annual License', 'Insight': 'DegreeSight "Insight" - Annual License', 'Planner': 'DegreeSight "Planner" - Annual License', 'Consultative Services': 'Consultative Services', 'Custom development': 'Custom Development (scoped by Solutions Engineering)' };

  var host = null, X = null, mounted = false;
  var LOGO_URL = 'https://2675906.fs1.hubspotusercontent-na1.net/hubfs/2675906/Ed%20Awards/DegreeSight.png';
  var LOGO = '<img class="logo-img" src="' + LOGO_URL + '" alt="DegreeSight" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="logo-txt" hidden>Degree<span>Sight</span></span>';

  /* ---------- inline editing on the document (Dec 16 2026, Jay and Cody) ----------
     "What we heard" and the executive summary can be edited right on the proposal, with bold, italics, highlight and colour.
     The formatted version is kept in X.rich[section]; the plain text in X.text stays in step for the side boxes, the AI and
     the redline tools. Editing the side box (or an AI redraft) replaces the formatted version with the new plain text. */
  var RICH = ['challenge', 'goals', 'trends', 'summary'], LISTS = { challenge: 1, goals: 1, trends: 1 };
  var inlineOn = false;
  var KEEP = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1, MARK: 1, SPAN: 1, BR: 1, P: 1, LI: 1, DIV: 1, FONT: 1 };
  function clean(html) {
    var tpl = document.createElement('template'); tpl.innerHTML = String(html || '');
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 3) return;
        if (c.nodeType !== 1) { c.parentNode.removeChild(c); return; }
        if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|IMG|SVG|VIDEO|AUDIO|FORM|INPUT|BUTTON|TEXTAREA|SELECT)$/i.test(c.tagName)) { c.parentNode.removeChild(c); return; }
        walk(c);
        var tag = c.tagName.toUpperCase();
        if (!KEEP[tag]) { while (c.firstChild) c.parentNode.insertBefore(c.firstChild, c); c.parentNode.removeChild(c); return; }
        var col = (c.style && c.style.color) || (tag === 'FONT' ? c.getAttribute('color') : '') || '', bg = (c.style && c.style.backgroundColor) || '';
        var bold = c.style && /^(bold|[6-9]00)$/.test(c.style.fontWeight || ''), ital = c.style && c.style.fontStyle === 'italic', und = c.style && /underline/.test(c.style.textDecoration || c.style.textDecorationLine || '');
        Array.prototype.slice.call(c.attributes).forEach(function (a) { c.removeAttribute(a.name); });
        var st = [];
        if (/^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+)$/i.test(col)) st.push('color:' + col);
        if (/^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+)$/i.test(bg) && !/^(transparent|rgba\(0,\s*0,\s*0,\s*0\))$/i.test(bg)) st.push('background-color:' + bg);
        if (bold) st.push('font-weight:700'); if (ital) st.push('font-style:italic'); if (und) st.push('text-decoration:underline');
        if (tag === 'FONT') { var sp = document.createElement('span'); while (c.firstChild) sp.appendChild(c.firstChild); c.parentNode.replaceChild(sp, c); c = sp; }
        if (st.length) c.setAttribute('style', st.join(';'));
      });
    })(tpl.content);
    var box = document.createElement('div'); box.appendChild(tpl.content); return box.innerHTML;
  }
  function richOf(k) { return X && X.rich && X.rich[k] ? X.rich[k] : ''; }
  function dropRich(k) { if (X && X.rich) delete X.rich[k]; }
  function plainFrom(k, el) {
    if (LISTS[k]) { var li = Array.prototype.slice.call(el.querySelectorAll('li')).map(function (x) { return x.textContent.replace(/\s+/g, ' ').trim(); }).filter(Boolean); return li.length ? li.join('\n') : (el.innerText || '').trim(); }
    var ps = Array.prototype.slice.call(el.querySelectorAll('p, div')).filter(function (x) { return !x.querySelector('p, div'); }).map(function (x) { return x.textContent.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    return ps.length ? ps.join('\n\n') : (el.innerText || '').trim();
  }
  function listHtml(k, text) { var r = richOf(k); if (r && /<li[\s>]/i.test(r)) return r; return lines(text).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join(''); }
  function syncRich(el) {
    var k = el.getAttribute('data-rich'); if (!k) return;
    X.rich = X.rich || {}; X.rich[k] = clean(el.innerHTML); X.text[k] = plainFrom(k, el); X.edited[k] = true;
    var ta = document.querySelector('#proposal [data-pt="' + k + '"]'); if (ta && document.activeElement !== ta) ta.value = X.text[k];
    if (host) host.dirty();
  }
  function wireRich() {
    document.querySelectorAll('#proposal-doc [data-rich]').forEach(function (el) {
      el.setAttribute('contenteditable', inlineOn ? 'true' : 'false'); el.classList.toggle('rich-on', inlineOn);
      if (!el._wired) { el._wired = true; el.addEventListener('input', function () { syncRich(el); }); el.addEventListener('blur', function () { syncRich(el); }); }
    });
  }
  function refreshDoc() { var dd = $('proposal-doc'); if (!dd) return; dd.innerHTML = doc(); wireMsa((PD() || {}).inst || ''); wireRich(); }
  function edBar() {
    var b = function (cmd, label, title, val, cls) { return '<button type="button" class="ed-b' + (cls ? ' ' + cls : '') + '" data-ed="' + cmd + '"' + (val ? ' data-val="' + val + '"' : '') + ' title="' + title + '">' + label + '</button>'; };
    return '<div class="ed-bar no-print' + (inlineOn ? ' on' : '') + '" id="ed-bar"><button type="button" class="btn' + (inlineOn ? ' primary' : '') + '" id="pr-inline">' + (inlineOn ? '&#10003; Done editing' : '&#9998; Edit text on the page') + '</button>' +
      (inlineOn ? '<span class="ed-tools">' + b('bold', '<b>B</b>', 'Bold (Ctrl or Cmd + B)') + b('italic', '<i>I</i>', 'Italic (Ctrl or Cmd + I)') + b('underline', '<u>U</u>', 'Underline (Ctrl or Cmd + U)') +
        '<span class="ed-sep"></span>' + b('hiliteColor', '<span class="sw" style="background:#FFF176"></span>Highlight', 'Highlight', '#FFF176') + b('hiliteColor', '<span class="sw" style="background:#B2F5EA"></span>', 'Highlight (mint)', '#B2F5EA') +
        '<span class="ed-sep"></span>' + b('foreColor', '<span class="sw t" style="color:#0F3B91">A</span>', 'Navy text', '#0F3B91') + b('foreColor', '<span class="sw t" style="color:#B91C1C">A</span>', 'Red text', '#B91C1C') + b('foreColor', '<span class="sw t" style="color:#047857">A</span>', 'Green text', '#047857') +
        '<span class="ed-sep"></span>' + b('removeFormat', 'Clear', 'Clear formatting on the selection') + '</span><span class="ed-hint">Click into What we heard or the Executive summary and type. Select words to format them. Pricing comes from the calculator.</span>' : '<span class="ed-hint">Edit What we heard and the summary right here, with bold, highlight and colour.</span>') + '</div>';
  }


  function V() { return host ? host.values() : {}; }
  function D() { return host ? host.dossier() : {}; }
  function PD() { return window.DSCalc ? DSCalc.proposalData() : null; }
  function lines(t) { return String(t || '').split('\n').map(function (s) { return s.replace(/^\s*[-*•]\s*/, '').trim(); }).filter(Boolean); }
  function sisName() { var v = V(); return v.sis_name && v.sis_name !== 'Unknown' ? v.sis_name : 'your SIS'; }
  function crmName() { var v = V(); if (v.crm_name === 'Other' && v.crm_other) return v.crm_other; return v.crm_name && ['Unknown', 'None'].indexOf(v.crm_name) < 0 ? v.crm_name : 'your CRM'; }

  function paras(s) { return String(s || '').split(/\n\s*\n/).map(function (x) { return x.trim(); }).filter(Boolean); }
  var TRENDS = 'First-time, first-year pipelines are softening nationally; institutions are diversifying enrollment with transfer, online, graduate, and adult learners.\n80% of U.S. colleges cannot tell a student how their credits will transfer before the point of application, yet more than 50% of students will not consider applying without that answer.';
  function defaults() {
    var v = V(), d = D(), pd = PD() || {}, abbr = pd.abbr || ((d.institution || {}).name) || 'your institution', inst = pd.inst || (d.institution || {}).name || '';
    var ch = [];
    if (v.incumbent) ch.push('Current process at ' + abbr + ': ' + v.incumbent.replace(/\.$/, '') + '.');
    if (Array.isArray(v.rules_source) && v.rules_source.length) ch.push('Equivalency rules live in ' + v.rules_source.join(', ').toLowerCase() + ', so every evaluation depends on a few people.');
    ch.push('Prospective transfer students cannot see how their credits apply before they apply, and many never start an application.');
    if (ch.length < 3) ch.push('Transfer credit evaluation is manual and slow, and applicants drop off while they wait.');
    var go = ['Give prospective transfer students a self-service answer to "how will my credits transfer" before they apply.'];
    if (v.live_date || v.live_driver) go.push('Be live for students' + (v.live_date ? ' by ' + fmtD(v.live_date + 'T12:00:00') : '') + (v.live_driver ? ' (' + v.live_driver.replace(/\.$/, '') + ')' : '') + '.');
    go.push('Grow transfer enrollment while keeping faculty governance over equivalency decisions.');
    var signer = v.signer || '';
    var c = (d.contacts || [])[0] || {};
    return {
      challenge: ch.join('\n'), goals: go.join('\n'),
      trends: TRENDS,
      summary: inst + ' wants to grow its transfer student population and give prospective students a fast, responsive answer about their credits. DegreeSight helps institutions convert more of their prospects while reducing the time spent between the Enrollment and Registrar offices.',
      contact: signer || [c.name, c.title].filter(Boolean).join(', ') + (c.email ? ' (' + c.email + ')' : ''),
      address: (d.institution || {}).domain ? (d.institution || {}).domain : ''
    };
  }

  // More than one person on the proposal (e.g. the signer and the primary end user). The first contact stays in "Buyer contact";
  // each extra one has a role label and prints under it in the Buyer panel.
  var ROLES = ['Signer', 'Primary end user', 'Billing', 'Technical contact', 'Other'];
  function contactLine(c) { return [c.name_title, c.email].map(function (x) { return String(x || '').trim(); }).filter(Boolean).join(' (') + (String(c.email || '').trim() && String(c.name_title || '').trim() ? ')' : ''); }
  function extraContactsHtml() {
    return (X.contacts || []).filter(function (c) { return contactLine(c); }).map(function (c) {
      var role = c.role === 'Other' ? (String(c.roleOther || '').trim() || 'Contact') : (c.role || 'Contact');
      return '<div class="xc-line"><span class="ml">' + esc(role) + '</span> ' + esc(contactLine(c)) + '</div>';
    }).join('');
  }
  function contactsEditor() {
    var dc = (D().contacts || []), used = {};
    (X.contacts || []).forEach(function (c) { if (c.email) used[String(c.email).toLowerCase()] = true; });
    var taken = [String(X.text.contact || '')].concat((X.contacts || []).map(function (c) { return String(c.name_title || '') + ' ' + String(c.email || ''); })).join(' | ').toLowerCase();
    var avail = dc.filter(function (c) { var em = String(c.email || '').toLowerCase(), nm = String(c.name || '').trim().toLowerCase(); return !(em && (used[em] || taken.indexOf(em) >= 0)) && !(nm && taken.indexOf(nm) >= 0); });
    var rows = (X.contacts || []).map(function (c, i) {
      return '<div class="xcontact"><div class="xc-h"><select class="t" data-pc="' + i + '.role">' + ROLES.map(function (r) { return '<option' + (c.role === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select>' +
        '<button type="button" class="linkbtn" data-rmcontact="' + i + '" title="Remove this contact">Remove</button></div>' +
        (c.role === 'Other' ? '<label>Label<input class="t" data-pc="' + i + '.roleOther" value="' + esc(c.roleOther || '') + '" placeholder="e.g. Project lead"></label>' : '') +
        '<label>Name and title<input class="t" data-pc="' + i + '.name_title" value="' + esc(c.name_title || '') + '"></label>' +
        '<label>Email<input class="t" data-pc="' + i + '.email" value="' + esc(c.email || '') + '"></label></div>';
    }).join('');
    return rows +
      (avail.length ? '<label>Add from the deal\'s HubSpot contacts<select class="t" id="pr-pickcontact"><option value="">Choose a contact…</option>' + avail.map(function (c) { var k = dc.indexOf(c); return '<option value="' + k + '">' + esc([c.name, c.title].filter(Boolean).join(', ')) + '</option>'; }).join('') + '</select></label>' : '') +
      '<button class="btn" type="button" id="pr-addcontact" style="justify-content:center">+ Add another contact</button>';
  }

  function fresh() { return { v: 1, text: defaults(), ref: '', issuedAt: '', expiresAt: '', generatedBy: '', pricingApprovedAt: '', msaEdited: null, edited: {} }; }

  function msaVerbatim(inst) {
    return MSA_HTML.replace('_____________ ("Client")', esc(inst) + ' ("Client")')
      .replace(/effective as of date of execution/, 'effective as of ' + esc((PD() || {}).effText || 'date of execution'))
      .replace(/<h1 data-part="(\w+)">/g, '<h1 id="msa-part-$1" data-part="$1">');
  }
  function msaModified(inst) { return X.msaEdited != null && stripBilling(X.msaEdited) !== msaVerbatim(inst); }
  // Billing Contacts (proposal skill v2.3): yellow-highlighted block at the end of MSA Section 3 so Accounting can set up invoicing.
  // Only what the rep confirmed is filled in; anything else prints as a blank line for the client to complete at signing.
  function stripBilling(s) { return String(s || '').replace(/<div class="billing"[^>]*>[\s\S]*?<\/div><!--\/billing-->/g, ''); }
  function billingBlock() {
    var b = X.billing || {}, BL = '_______________________________________________';
    var val = function (c, k) { var v = String(((b[c] || {})[k]) || '').trim(); return v ? esc(v) : BL; };
    var hl = function (t) { return '<span class="hl">' + t + '</span>'; };
    var out = '<div class="billing" contenteditable="false"><p>' + hl('<strong>Billing Contacts.</strong> Client designates the following billing contact and alternate billing contact to receive invoices and billing correspondence under this Agreement. Client may update either contact at any time by written notice to Company, including by email.') + '</p>';
    [['primary', 'Billing Contact'], ['alternate', 'Alternate Billing Contact']].forEach(function (p) {
      out += '<p class="bt">' + hl('<strong>' + p[1] + '</strong>') + '</p><p class="bl">' + hl('Name and Title: ' + val(p[0], 'name_title')) + '</p><p class="bl">' + hl('Email: ' + val(p[0], 'email')) + '</p><p class="bl">' + hl('Phone: ' + val(p[0], 'phone')) + '</p>';
    });
    return out + '</div><!--/billing-->';
  }
  function msaWithBilling(html) {
    var s = stripBilling(html), a = 'compounded monthly.</p>', i = s.indexOf(a);
    return i < 0 ? s + billingBlock() : s.slice(0, i + a.length) + billingBlock() + s.slice(i + a.length);
  }

  function gate() {
    var pd = PD();
    if (!pd) return { ok: false, why: 'Pricing has not loaded.' };
    if (pd.status !== 'approved') return { ok: false, why: 'Approve the pricing first (Pricing calculator tab). The proposal prints every option and needs a number that passed the quote gate.' };
    return { ok: true };
  }
  function stale() { var pd = PD(); return !!(X.ref && pd && (pd.status !== 'approved' || pd.approvedAt !== X.pricingApprovedAt)); }

  function nextRef(abbr) {
    var d = new Date(), mmyy = ('0' + (d.getMonth() + 1)).slice(-2) + String(d.getFullYear()).slice(-2);
    var base = 'DS-' + String(abbr || 'SCHOOL').toUpperCase().replace(/[^A-Z0-9]/g, '') + '-' + mmyy;
    var seq = 1;
    if (X.ref && X.ref.indexOf(base) === 0) seq = (parseInt(X.ref.slice(base.length), 10) || 0) + 1;
    return base + ('00' + seq).slice(-3);
  }

  function doc() {
    var pd = PD() || { opts: [], flags: {} }, d = D(), deal = d.deal || {}, t = X.text;
    var inst = pd.inst || (d.institution || {}).name || 'Your institution', abbr = pd.abbr || inst;
    var rep = deal.ownerName || (host ? host.who() : '') || 'DegreeSight', repMail = deal.ownerEmail || '';
    var ref = X.ref || 'DRAFT', issue = X.issuedAt ? fmtD(X.issuedAt) : fmtD(new Date().toISOString()), exp = X.expiresAt ? fmtD(X.expiresAt) : fmtD(new Date(Date.now() + 90 * 86400000).toISOString());
    var f = pd.flags || {};
    var sub = function (s) { return esc(s).replace(/\{SCHOOL\}/g, esc(abbr)).replace(/\{SIS\}/g, esc(sisName())).replace(/\{CRM\}/g, esc(crmName())); };
    var h = '';
    h += '<div class="cover"><div class="logo">' + LOGO + '</div><div class="tagline">Credit Transparency</div><div class="headline">Guarantee transfer <em>success.</em></div><div class="for"><span class="for-l">Prepared for</span><span class="for-n">' + esc(inst) + '</span></div><div class="wavec"></div></div>';
    h += '<div class="cover-foot"><span>Prepared by <b>' + esc(rep) + '</b>, DegreeSight</span><span>' + esc(ref) + ' · ' + esc(issue) + '</span></div><div class="body">';
    h += '<div><div class="eb">What We Heard</div><h3>Listening first: your challenge in your words</h3>' +
      '<h4>Challenge</h4><ul class="d" data-rich="challenge">' + listHtml('challenge', t.challenge) + '</ul>' +
      '<h4>Goals / Objectives</h4><ul class="d" data-rich="goals">' + listHtml('goals', t.goals) + '</ul>' +
      '<h4>National trends</h4><ul class="d" data-rich="trends">' + listHtml('trends', t.trends || TRENDS) + '</ul></div>';
    h += '<div><div class="eb">The Impact</div><h3>Credit transparency drives enrollment</h3><div class="pills"><span class="pill">2x More Transfer Leads</span><span class="pill">3x Faster Processing</span><span class="pill">25% Higher Yield</span></div><p>DegreeSight is a Transfer Credit Workflow Engine: a cloud-based enrollment, degree audit, and student success platform designed to help higher education institutions grow enrollment and evaluate and manage transfer credits efficiently.</p></div>';
    // Implementation SLAs (proposal skill v2.3, Drew Melendres, Oct 14 2026): Inbound 60 days from the Engagement Start Date, Insight 120 days from contract signature.
    var hasInsight = (pd.opts || []).some(function (o) { return (o.rows || []).some(function (r) { return r.key === 'Insight'; }); });
    h += '<div><div class="eb">Implementation</div><h3>We do the heavy lifting.</h3><p>Inbound and the equivalency management system typically launch within 60 days of the prescribed Engagement Start Date, depending on your team availability and data readiness.</p>' +
      (hasInsight ? '<p>Insight is generally live within 120 days of contract signature, depending on your team availability and data readiness.</p>' : '<p><b>Scope note.</b> This engagement is scoped to Inbound. Insight is not included in the current agreement. It can be added later under a separate schedule.</p>') +
      '<p class="rmnote">Timelines are typical and adjust to each institution&#39;s data readiness and team availability. Custom development needs may further extend timelines depending on scope.</p>' +
      (pd.scope === 'custom' ? '<p><b>Scope note.</b> Custom development is scoped by our Solutions Engineering team and priced as a rough order of magnitude until the stories and prototype are defined.</p>' : '') + '</div>';
    h += '<div><div class="eb">Executive Summary</div><h3>Growing transfer at ' + esc(inst) + '</h3><div data-rich="summary">' + (richOf('summary') ? richOf('summary') : paras(t.summary).length > 1 ? paras(t.summary).map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') : '<p>' + esc(t.summary) + '</p><p>DegreeSight will empower ' + esc(inst) + ' with a ' + esc(abbr) + '-branded transcript evaluation engine integrated with ' + esc(sisName()) + (crmName() !== 'your CRM' ? ' and ' + esc(crmName()) : '') + ', so students receive an instant unofficial evaluation and your team receives the lead.</p>') + '</div></div>';
    h += '<div class="quote"><div><div class="eb">The Investment</div><h3>Quote</h3><div class="cards"><div class="card"><div class="ml">Quote ref.</div><div class="mv">' + esc(ref) + '</div></div><div class="card"><div class="ml">Issue date</div><div class="mv">' + esc(issue) + '</div></div><div class="card"><div class="ml">Expires</div><div class="mv">' + esc(exp) + '</div></div><div class="card"><div class="ml">Currency</div><div class="mv">USD</div></div></div>' +
      '<div class="cards two" style="margin-top:8px"><div class="card"><div class="ml">Seller</div><div class="pn">DegreeSight</div>1401 Lavaca St, Unit 41477<br>Austin, TX 78701, US<div class="ml" style="margin-top:6px">Contact</div>' + esc(rep) + (repMail ? ' (' + esc(repMail) + ')' : '') + '</div>' +
      '<div class="card"><div class="ml">Buyer</div><div class="pn">' + esc(inst) + '</div>' + lines(t.address).map(esc).join('<br>') + '<div class="ml" style="margin-top:6px">Contact</div>' + esc(t.contact || '') + extraContactsHtml() + '</div></div></div>';
    var showDisc = !!f.disc, cols = showDisc ? 4 : 2;
    pd.opts.forEach(function (o, oi) {
      // The first option closes the .quote block (it stays on the quote page with its totals); each later option is its own unbreakable block.
      h += '<div class="' + (oi ? 'quote-opt' : '') + '"><div class="option-head"><h3 style="margin:0">' + esc(o.name) + '</h3>' + (o.primary && pd.opts.length > 1 ? '<span class="primary">Primary option</span>' : '') + '</div>' +
        '<div class="cards three" style="margin:10px 0"><div class="card"><div class="ml">Effective date</div><div class="mv">' + esc(pd.effText === 'date of execution' ? 'Date of execution' : pd.effText) + '</div></div><div class="card"><div class="ml">Term length</div><div class="mv">' + o.years + ' year' + (o.years > 1 ? 's' : '') + '</div></div>' +
        (o.term > 12 ? '<div class="card"><div class="ml">Multi-year</div><span class="mybadge"><span class="coin">$</span>Multi-year pricing, locked for the term</span></div>' : '<div class="card"><div class="ml">Protected pricing</div><div class="mv">' + (o.prot ? 'Yes' : 'No') + '</div></div>') + '</div>';
      h += '<table class="prod"><colgroup>' + (showDisc ? '<col style="width:46%"><col style="width:18%"><col style="width:18%"><col style="width:18%">' : '<col style="width:72%"><col style="width:28%">') + '</colgroup><thead><tr><th>Products and Pricing</th>' + (showDisc ? '<th class="n">Market rate</th><th class="n">Your savings</th><th class="n">Your rate</th>' : '<th class="n">Price</th>') + '</tr></thead>';
      var lastGrp = null, rows = o.rows;
      // By default the school sees one implementation fee; the breakdown stays internal unless the rep itemizes it.
      var one = rows.filter(function (r) { return r.oneTime; });
      if (!f.itemize && one.length > 1) {
        var q = 0, rt = 0, list = 0, reasons = [];
        one.forEach(function (r) { q += r.q; rt += r.rt; list += r.conc >= 100 ? r.rt : (r.conc ? r.q / (1 - r.conc / 100) : r.q); if (r.reason && reasons.indexOf(r.reason) < 0) reasons.push(r.reason); });
        var conc = list > 0 && list - q > 0.5 ? Math.round((1 - q / list) * 10000) / 100 : 0;
        rows = rows.filter(function (r) { return !r.oneTime; }).concat([{ key: 'Installation', label: 'One-Time Implementation', rt: rt, q: q, conc: conc, reason: reasons.join('; '), hl: one.some(function (r) { return r.hl; }), oneTime: true }]);
      }
      rows.forEach(function (r) {
        var grp = r.oneTime ? 'Implementation and development (one-time)' : 'Products (annual licenses)';
        if (grp !== lastGrp && rows.some(function (x) { return !!x.oneTime !== !!r.oneTime; })) h += '<tbody><tr class="grp"><td colspan="' + cols + '">' + grp + '</td></tr></tbody>';
        lastGrp = grp;
        var name = r.key === 'Custom' ? (o.customName || 'Custom') : (NAME[r.key] || r.label), per = r.oneTime ? '' : ' / year';
        // Highlighted discount (Dec 16 2026): the rep ticks "Highlight on the proposal" in the calculator; it prints as a badge.
        var hlb = r.hl && r.conc ? '<div class="hl-badge"><span class="mybadge"><span class="coin">%</span>' + esc(r.conc + '% off' + (r.reason ? ': ' + r.reason : '')) + '</span></div>' : '';
        // v2.3 one-page quote: the price cell carries only "N% off"; the reason goes on the billing line so the row stays short.
        // With the discount columns shown, "Your savings" already carries it, so the percentage moves to the billing line too.
        var tag = r.conc && !showDisc ? ' <span class="conc">' + r.conc + '% off</span>' : '';
        var why = r.conc ? ' · Concession: ' + (showDisc ? r.conc + '% off' + (r.reason ? ', ' : '') : '') + esc(r.reason || '') : '';
        if (r.conc && !showDisc && !r.reason) why = '';
        h += '<tbody><tr><td class="nm">' + esc(name) + hlb + '</td>' + (showDisc ? '<td class="n">' + money2(r.rt) + per + '</td><td class="n">' + (r.rt - r.q > 0.5 ? money2(r.rt - r.q) + per : '&mdash;') + '</td><td class="n">' + money2(r.q) + per + tag + '</td>' : '<td class="n">' + money2(r.q) + per + tag + '</td>') + '</tr>' +
          '<tr class="desc"><td colspan="' + cols + '">' + sub(DESC[r.key] || '') + '</td></tr><tr class="bill"><td colspan="' + cols + '">Billing summary: ' + (r.oneTime ? 'Starts on effective date' : 'Starts on effective date, billed annually for ' + o.years + ' year' + (o.years > 1 ? 's' : '') + (o.varies ? '; the price changes by year (see the schedule below)' : '')) + why + '</td></tr></tbody>';
      });
      h += '</table><div class="stats"><div class="stat"><div class="n">' + money(o.annual + o.oneTime) + '</div><div class="l">Year one total</div></div>' +
        (o.years > 1 && o.varies ? '<div class="stat"><div class="n">' + money(o.byYear[1]) + '</div><div class="l">Year two' + (o.years > 2 ? ' (schedule below)' : '') + '</div></div>' : o.years > 1 ? '<div class="stat"><div class="n">' + money(o.annual) + '</div><div class="l">Per year, years two' + (o.years > 2 ? ' to ' + o.years : '') + '</div></div>' : '<div class="stat"><div class="n">' + money(o.annual) + '</div><div class="l">Annual license total</div></div>') +
        (f.tcv ? '<div class="stat"><div class="n">' + money(o.tcv) + '</div><div class="l">' + o.years + '-year total cost of ownership</div></div>' : '<div class="stat"><div class="n">Net 30</div><div class="l">Payment terms</div></div>') + '</div>';
      if (o.varies && o.byYear && o.byYear.length > 1) h += '<table class="prod yrsched"><thead><tr><th>Annual investment by year</th><th class="r">Licenses</th><th class="r">One-time</th><th class="r">Total</th></tr></thead><tbody>' + o.byYear.map(function (v, k) { return '<tr><td>Year ' + (k + 1) + '</td><td class="r">' + money(v) + '</td><td class="r">' + (k ? '' : money(o.oneTime)) + '</td><td class="r">' + money(v + (k ? 0 : o.oneTime)) + '</td></tr>'; }).join('') + '</tbody></table>';
      if (showDisc && o.retailAnnual - o.annual > 0.5) h += '<p style="margin-top:8px"><b>Total savings:</b> ' + money2((o.retailAnnual - o.annual) * o.years) + ' over the term.</p>';
      h += '</div>';
      if (!oi) h += '</div>';
    });
    if (pd.note) h += '<div><div class="eb">Pricing note</div><p>' + esc(pd.note) + '</p></div>';
    h += '<div><div class="eb">Terms</div>';
    if (f.lock) h += '<h4>Lifetime Pricing Guarantee</h4><p>Client is guaranteed the quoted price for the entire life of the partnership so long as there is no break in service. This contract does NOT auto-renew after the initial term, and it is incumbent upon client and DegreeSight to agree to any future terms.</p>';
    if (f.roi) h += '<h4>Performance Out and Guaranteed ROI</h4><p>After a full academic year of utilizing DegreeSight, if the net tuition revenue generated as a direct outcome of these solutions does not at least equal the annual contract price, the client is entitled to terminate the agreement without penalty. Both parties agree to meet in October of each calendar year to review the ROI.</p>';
    h += '<h4>Payments</h4><p>Invoices are due within 30 days of notice. Client will incur a one percent (1%) increase in invoice for every 30 days beyond the first 60 days.</p><div>' + ['ACH (direct debit)'].concat(f.check ? ['Check'] : []).map(function (p) { return '<span class="chipp">' + esc(p) + '</span>'; }).join('') + '</div></div>';
    if (f.msa) {
      h += '<div id="msa-sec"><div class="eb">The Agreement</div><h3>Master Services Agreement</h3>' +
        '<div class="msa-bar no-print"><button type="button" class="btn" id="msa-edit">Edit agreement text</button><button type="button" class="btn" id="msa-reset">Reset to verbatim (' + esc(MSA_VERSION) + ')</button><span id="msa-status">' + (msaModified(inst) ? '<span class="mod">Modified from the ' + esc(MSA_VERSION) + ' text. Legal review required before sending.</span>' : '<span class="ok">Verbatim ' + esc(MSA_VERSION) + ' text, only the client name, effective date and billing contacts filled in.</span>') + '</span></div>' +
        '<div class="msa-toc no-print"><a href="#msa-part-msa">Master Services Agreement</a><a href="#msa-part-dpe">Data Processing Exhibit</a><a href="#msa-part-ferpa">FERPA Addendum</a></div>' +
        '<div class="legal" id="msa-body">' + msaWithBilling(X.msaEdited != null ? X.msaEdited : msaVerbatim(inst)) + '</div></div>';
    }
    h += '<div><div class="eb">Signature</div><h3>Acceptance</h3><p>By signing below, the undersigned acknowledges that they have read and agree to the pricing and terms in this document and the appended agreement, and represents that they are duly authorized to execute it on behalf of ' + esc(inst) + '.</p><div class="sig"><div class="sigline">Signature</div><div class="sigline">Printed name</div><div class="sigline">Title</div><div class="sigline">Date</div></div></div>';
    h += '<div class="foot"><span><b>' + esc(rep) + '</b> · DegreeSight' + (repMail ? ' · ' + esc(repMail) : '') + '</span><span>' + esc(ref) + ' · valid through ' + esc(exp) + '</span></div></div>';
    return h;
  }

  function render() {
    if (!mounted || !X) return;
    var box = $('proposal'); if (!box || box.hidden) return;
    var g = gate(), pd = PD() || {}, inst = pd.inst || (D().institution || {}).name || '';
    var st = X.ref ? (stale() ? 'stale' : 'ok') : 'none';
    var side = '<aside class="left prop-side no-print">' + checklist(st) +
      '<div class="card gate ' + (st === 'ok' ? 'ready' : 'hold') + '"><div class="gate-top"><div><div class="lbl">' + (st === 'ok' ? 'Proposal ' + esc(X.ref) : st === 'stale' ? 'Pricing changed since ' + esc(X.ref) : g.ok ? 'Ready to generate' : 'Draft preview') + '</div><div class="sub">' +
      (st !== 'none' ? 'Generated ' + fmtD(X.issuedAt) + ' by ' + esc(X.generatedBy) + ' · valid through ' + fmtD(X.expiresAt) : esc(g.ok ? 'Pricing approved by ' + pd.approvedBy : g.why)) + '</div></div></div>' +
      '<div class="card-b" style="display:grid;gap:8px"><button class="btn primary" type="button" id="pr-gen"' + (g.ok ? '' : ' disabled') + ' style="justify-content:center">' + (X.ref ? 'Regenerate (new ref) and save' : 'Generate proposal and save') + '</button>' +
      '<button class="btn" type="button" id="pr-download" style="justify-content:center"' + (downloading ? ' disabled' : '') + '>' + (downloading ? 'Creating the PDF…' : '&#8681; Download PDF') + '</button>' +
      '<button class="btn" type="button" id="pr-print" style="justify-content:center">Print</button>' +
      '<p class="hint" style="margin:0">Download saves the PDF to your computer (your Downloads folder), named <b>' + esc(pdfName()) + '.pdf</b>. The HubSpot copy is attached for you when you mark the proposal reviewed below.</p>' +
      (X.ref && msaModified(inst) ? '<p class="hint" style="margin:0;color:var(--amber)">The MSA text was edited: legal review before sending.</p>' : '') +
      '<p class="hint" style="margin:0">Generating stamps the quote ref, issue date and a 90-day expiry, saves it, and writes the ref and dates to the deal and company card. All ' + (pd.opts || []).length + ' options print; the starred one is primary.</p></div></div>' +
      reviewCard(st) +
      '<div class="card" id="pr-heard"><div class="card-h">What we heard</div><div class="card-b prop-edit">' +
      '<button class="btn primary" type="button" id="pr-ai" style="justify-content:center"' + (drafting ? ' disabled' : '') + '>' + (drafting ? 'Drafting from the calls, emails and notes…' : '&#10022; Draft with AI') + '</button>' +
      '<p class="hint" style="margin:0">Writes the challenges, goals, national trends and a two-paragraph summary from this deal\'s calls, emails, notes and the Discovery brief. It only uses what the school said. Edit it here (Expand opens a large editor) or right on the proposal with <b>Edit text on the page</b>.</p>' +
      '<label>Challenge (one bullet per line)<textarea class="t big" data-pt="challenge">' + esc(X.text.challenge) + '</textarea><button type="button" class="popout" data-popout="Challenge (one bullet per line)" title="Open in a large window">&#10530; Expand</button></label>' +
      '<label>Goals / objectives (one per line)<textarea class="t big" data-pt="goals">' + esc(X.text.goals) + '</textarea><button type="button" class="popout" data-popout="Goals / objectives (one per line)" title="Open in a large window">&#10530; Expand</button></label>' +
      '<label>National trends (one per line)<textarea class="t" data-pt="trends">' + esc(X.text.trends || TRENDS) + '</textarea><button type="button" class="popout" data-popout="National trends (one per line)" title="Open in a large window">&#10530; Expand</button></label>' +
      '<label>Executive summary (a blank line between paragraphs)<textarea class="t big" data-pt="summary">' + esc(X.text.summary) + '</textarea><button type="button" class="popout" data-popout="Executive summary (a blank line between paragraphs)" title="Open in a large window">&#10530; Expand</button></label>' +
      '<label>Buyer contact<input class="t" data-pt="contact" value="' + esc(X.text.contact) + '"></label>' +
      contactsEditor() +
      '<label>Buyer address (one line per row)<textarea class="t" data-pt="address" style="min-height:60px">' + esc(X.text.address) + '</textarea></label>' +
      '<button class="btn" type="button" id="pr-reset" style="justify-content:center">Refill from the intake</button>' +
      '<p class="hint" style="margin:0">Prefilled from the intake (items 9, 11, 13, 14) and the deal contacts. Edit the words before it goes out; they are saved with the intake.</p></div></div>' +
      customCard() +
      '<div class="card" id="pr-billing"><div class="card-h">Billing contacts</div><div class="card-b prop-edit">' +
      [['primary', 'Billing contact'], ['alternate', 'Alternate billing contact']].map(function (p) {
        var b = (X.billing || {})[p[0]] || {};
        return '<div class="lbl" style="margin-top:2px">' + p[1] + '</div>' +
          '<label>Name and title<input class="t" data-pb="' + p[0] + '.name_title" value="' + esc(b.name_title || '') + '"></label>' +
          '<label>Email<input class="t" data-pb="' + p[0] + '.email" value="' + esc(b.email || '') + '"></label>' +
          '<label>Phone<input class="t" data-pb="' + p[0] + '.phone" value="' + esc(b.phone || '') + '"></label>';
      }).join('') +
      '<p class="hint" style="margin:0">Goes in the MSA (end of Section 3, highlighted) so Accounting can set up invoicing. Fill only what the school confirmed (bursar, AP, business office); anything blank prints as a fill-in line for them to complete at signing.</p></div></div>' +
      '<p class="hint no-print">Pricing, terms and the effective date come from the Pricing calculator tab.</p></aside>';
    box.innerHTML = '<div class="calc-wrap prop-wrap">' + side + '<main class="calc-main">' + edBar() + '<div class="doc' + (X.ref && !stale() ? '' : ' draft') + (inlineOn ? ' inline-on' : '') + '" id="proposal-doc">' + doc() + '</div></main></div>';
    wireMsa(inst); wireRich();
  }

  function wireMsa(inst) {
    var body = $('msa-body'), edit = $('msa-edit'), reset = $('msa-reset');
    if (!body) return;
    edit.addEventListener('click', function () {
      var on = body.getAttribute('contenteditable') === 'true';
      body.setAttribute('contenteditable', on ? 'false' : 'true'); edit.classList.toggle('on', !on); edit.textContent = on ? 'Edit agreement text' : 'Done editing';
      if (on) render(); else body.focus();
    });
    body.addEventListener('input', function () { X.msaEdited = stripBilling(body.innerHTML); if (host) host.dirty(); });
    reset.addEventListener('click', function () { X.msaEdited = null; if (host) host.dirty(); render(); });
  }

  // ---- Before you send: everything the proposal needs, in order, each one a click away from where it is fixed.
  function filled(k) { return String((X.text || {})[k] || '').trim().length > 0; }
  function reviewed() { return !!(X.review && X.review.ref === X.ref && X.review.at); }
  function attached() { return !!(X.attach && X.attach.ref === X.ref && X.attach.fileId); }
  function checklist(st) {
    var pd = PD() || {}, b = (X.billing || {}).primary || {};
    var items = [
      [pd.status === 'approved', 'Pricing approved', 'go-pricing'],
      [filled('challenge') && filled('goals') && filled('summary'), 'What we heard: challenge, goals and summary', 'go-heard'],
      [filled('contact'), 'Buyer contact', 'go-heard'],
      [!!(b.name_title || b.email) || 'opt', 'Billing contact (or leave blank for the school to fill in)', 'go-billing'],
      [st === 'ok', st === 'stale' ? 'Proposal out of date: regenerate it' : 'Proposal generated', 'go-gen'],
      [st === 'ok' && reviewed(), 'Proofread and marked reviewed', 'go-review'],
      [st === 'ok' && attached(), 'PDF attached to the HubSpot deal', 'go-review']
    ];
    var done = items.filter(function (i) { return i[0] === true; }).length;
    return '<div class="card pr-check"><div class="card-h">Before you send <span class="pr-count">' + done + ' of ' + items.length + '</span></div><div class="card-b"><ul class="qlist">' +
      items.map(function (i) { var ok = i[0] === true, opt = i[0] === 'opt'; return '<li class="' + (ok ? '' : opt ? 'opt' : 'no') + '"><span class="qdot ' + (ok ? 'ok' : opt ? 'opt' : 'no') + '">' + (ok ? '&#10003;' : '!') + '</span><span>' + (ok ? esc(i[1]) : '<a href="#" data-go="' + i[2] + '">' + esc(i[1]) + '</a>') + '</span></li>'; }).join('') +
      '</ul></div></div>';
  }
  // ---- Proof before sending: the rep confirms the facts that most often go wrong, then the PDF goes to HubSpot.
  var RV = [['school', 'School name, contact and address are right'], ['price', 'Prices, discounts and terms match what we agreed'], ['options', 'The right options are in, and the starred one is primary'], ['dates', 'Effective date, issue date and expiry are right'], ['words', 'What we heard and the summary read well for this school'], ['billing', 'Billing contacts are filled in, or left blank on purpose']];
  function reviewCard(st) {
    if (st !== 'ok') return '';
    var r = X.review && X.review.ref === X.ref ? X.review : { checks: {} }, c = r.checks || {};
    if (reviewed()) return '<div class="card" id="pr-review"><div class="card-h">Proof before sending</div><div class="card-b"><p class="hint attach-st ok" style="margin:0">&#10003; Reviewed by ' + esc(r.by || '') + ' ' + fmtD(r.at) + '. Read the PDF once more before it goes to the school.</p>' + attachLine(st) +
      '<button class="btn" type="button" id="pr-unreview" style="justify-content:center;margin-top:8px">Undo reviewed</button></div></div>';
    var all = RV.every(function (x) { return c[x[0]]; });
    return '<div class="card" id="pr-review"><div class="card-h">Proof before sending</div><div class="card-b prop-review">' +
      '<p class="hint" style="margin:0 0 6px">Read the document on the right, top to bottom, then tick each line.</p>' +
      RV.map(function (x) { return '<label class="rv"><input type="checkbox" data-rv="' + x[0] + '"' + (c[x[0]] ? ' checked' : '') + '> ' + esc(x[1]) + '</label>'; }).join('') +
      '<button class="btn primary" type="button" id="pr-reviewed"' + (all ? '' : ' disabled') + ' style="justify-content:center;margin-top:8px">Reviewed: attach the PDF to HubSpot</button>' +
      '<button class="btn" type="button" id="pr-askreview" style="justify-content:center;margin-top:6px">Ask Daniel to review it</button>' +
      (r.asked && r.asked.ref === X.ref ? '<p class="hint" style="margin:6px 0 0">Review requested ' + fmtD(r.asked.at) + '.</p>' : '') +
      '</div></div>';
  }

  // Where the PDF stands in HubSpot for the current proposal ref.
  function attachLine(st) {
    if (st !== 'ok' || !reviewed()) return '';
    var a = X.attach || {};
    if (attaching) return '<p class="hint attach-st" style="margin:0">Creating the PDF and attaching it to the HubSpot deal…</p>';
    if (a.ref === X.ref && a.fileId) return '<p class="hint attach-st ok" style="margin:0">&#10003; PDF attached to the HubSpot deal ' + fmtD(a.at) + (a.by ? ' by ' + esc(a.by) : '') + ' (in a note, and in Files under Sales Intake Proposals).</p><button class="btn" type="button" id="pr-attach" style="justify-content:center">Attach the PDF again</button>';
    return (a.ref === X.ref && a.error ? '<p class="hint attach-st no" style="margin:0">The PDF was not attached: ' + esc(a.error) + '</p>' : '') + '<button class="btn" type="button" id="pr-attach" style="justify-content:center">Attach PDF to the HubSpot deal</button>';
  }
  var attaching = false, drafting = false, downloading = false;

  // File name for the PDF (Dec 16 2026): "Sales Intake DegreeSight" was the browser's default, so reps renamed every file.
  function pdfName() {
    var pd = PD() || {}, inst = pd.inst || (D().institution || {}).name || 'Proposal';
    return ('DegreeSight - ' + inst + ' - ' + (X && X.ref ? X.ref : 'DRAFT')).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function printDoc() {
    var was = document.title; document.title = pdfName();
    document.body.classList.add('print-proposal'); window.print();
    setTimeout(function () { document.body.classList.remove('print-proposal'); document.title = was; }, 500);
  }
  function download() {
    var dd = $('proposal-doc'); if (!dd || downloading) return;
    if (!host || !host.downloadPdf) { printDoc(); return; }
    downloading = true; render();
    var name = pdfName();
    host.downloadPdf({ html: $('proposal-doc').outerHTML, ref: X.ref || 'DRAFT', filename: name }).then(function (r) {
      downloading = false; render();
      if (r && r.blob) {
        var url = URL.createObjectURL(r.blob), a = document.createElement('a'); a.href = url; a.download = name + '.pdf'; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        if (host.toast) host.toast('Saved to your Downloads as "' + name + '.pdf".');
      } else if (r && r.demo) { printDoc(); }
      else if (host.toast) host.toast(((r && r.error) || 'Could not create the PDF.') + ' Use Print and choose "Save as PDF" instead.');
    });
  }

  // Custom instructions and redlines (Nov 18 2026): the rep writes what to change ("remove the FERPA Addendum", "add a line
  // that...") or pastes the school's redlines. The AI returns exact edits by paragraph; they are applied here, listed with
  // the reason, and can be undone. Any MSA change trips the existing "MSA modified: legal review" flag. A second button
  // reviews the redlines for Woody and Drew (accept, push back, hard no) without changing the proposal.
  var revising = '';
  function cx() { X.custom = X.custom || { instructions: '', redlines: '' }; return X.custom; }
  function msaBase(inst) { return X.msaEdited != null ? stripBilling(X.msaEdited) : msaVerbatim(inst); }
  function msaBox(inst) { var t = document.createElement('div'); t.innerHTML = msaBase(inst); return t; }
  function md(text) { return esc(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>'); }
  function appliedHtml(undoId) {
    var ap = cx().applied; if (!ap || !((ap.changes || []).length || (ap.not_done || []).length)) return '';
    return '<div class="lbl" style="margin-top:4px">Applied ' + esc(fmtD(ap.at)) + (ap.by ? ' by ' + esc(ap.by) : '') + (ap.source === 'redlines' ? ' (red lines)' : '') + '</div><ul class="cx-list">' +
      (ap.changes || []).map(function (x) { return '<li><b>' + esc(x.where) + '</b> (' + esc(x.action) + '): ' + esc(x.why) + '</li>'; }).join('') +
      (ap.not_done || []).map(function (x) { return '<li class="cx-no"><b>Not done:</b> ' + esc(x.request) + '. ' + esc(x.reason) + '</li>'; }).join('') + '</ul>' +
      (cx().undo ? '<button class="btn" type="button" id="' + undoId + '" style="justify-content:center">Undo these changes</button>' : '');
  }
  // Proposal tab: custom instructions only. The school's red lines have their own step, 5. Red lines (Dec 16 2026).
  function customCard() {
    var c = cx();
    return '<div class="card" id="pr-custom"><div class="card-h">Custom instructions</div><div class="card-b prop-edit">' +
      '<label>Instructions for this proposal<textarea class="t" data-cx="instructions" placeholder="e.g. Remove the FERPA Addendum. Add a line to Section 3 that invoices go to the bursar.">' + esc(c.instructions || '') + '</textarea><button type="button" class="popout" data-popout="Instructions for this proposal" title="Open in a large window">&#10530; Expand</button></label>' +
      '<button class="btn primary" type="button" id="pr-cx-apply" style="justify-content:center"' + (revising ? ' disabled' : '') + '>' + (revising === 'apply' ? 'Applying the changes…' : '&#10022; Apply with AI') + '</button>' +
      '<p class="hint" style="margin:0">Apply makes only the changes you asked for, in the proposal text and the agreement, and lists each one below. Pricing never changes here (use the Pricing calculator). Any agreement change marks the MSA as modified, so it gets a legal review before sending. Red lines the school sends back go in step <a href="#" data-goview="redlines">5. Red lines</a>.</p>' +
      appliedHtml('pr-cx-undo') + '</div></div>';
  }

  /* ---------- 5. Red lines (Dec 16 2026, Jay and Cody): after the quote goes out ----------
     Paste the school's changes, the AI sorts them (accept, push back, hard no) for Woody and Drew, the rep records their OK,
     then the approved changes are applied to a new version of the proposal to send back clean. */
  function redlinesHtml() {
    var c = cx(), rv = c.review, ap = c.applied, ok = c.approved || {}, has = !!String(c.redlines || '').trim();
    var steps = [
      [has, 'Paste the red lines the school sent'],
      [!!(rv && (rv.items || []).length), 'Review them with AI for Woody and Drew'],
      [!!ok.at, 'Woody and Drew approved the changes'],
      [!!(ap && ap.source === 'redlines'), 'Apply the approved changes to the proposal'],
      [!!(ap && ap.source === 'redlines' && X.ref && X.attach && X.attach.at && X.attach.at > ap.at), 'Regenerate, proof and attach the new version']
    ];
    var side = '<aside class="left no-print"><div class="card pr-check"><div class="card-h">Red lines <span class="pr-count">' + steps.filter(function (x) { return x[0]; }).length + ' of ' + steps.length + '</span></div><div class="card-b"><ul class="qlist">' +
      steps.map(function (x, i) { return '<li class="' + (x[0] ? '' : 'no') + '"><span class="qdot ' + (x[0] ? 'ok' : 'no') + '">' + (x[0] ? '&#10003;' : i + 1) + '</span><span>' + esc(x[1]) + '</span></li>'; }).join('') + '</ul>' +
      '<p class="hint" style="margin:8px 0 0">Red lines come back after the quote, so they are not part of the intake. Woody (with legal) approves; you send the school a clean version.</p></div></div>' +
      (X.ref ? '<div class="card"><div class="card-h">Current proposal</div><div class="card-b"><div class="pk"><b>' + esc(X.ref) + '</b></div><p class="hint" style="margin:0">Generated ' + esc(fmtD(X.issuedAt)) + (X.generatedBy ? ' by ' + esc(X.generatedBy) : '') + '.</p><button class="btn" type="button" data-goview="proposal" style="justify-content:center;width:100%;margin-top:8px">Open the proposal</button></div></div>' : '') + '</aside>';
    var main = '<main class="calc-main"><section class="card" id="rl-paste"><div class="card-h">Red lines the school sent</div><div class="card-b prop-edit">' +
      '<label>Paste them (tracked-change text, a list, or the school&#39;s email)<textarea class="t big" data-cx="redlines" placeholder="e.g. Section 9: change the governing law to Indiana. Section 4: net 45 instead of net 30. Remove the auto-renewal language.">' + esc(c.redlines || '') + '</textarea><button type="button" class="popout" data-popout="Red lines the school sent" title="Open in a large window">&#10530; Expand</button></label>' +
      '<div class="cx-btns"><button class="btn primary" type="button" id="rl-review"' + (revising ? ' disabled' : '') + '>' + (revising === 'redlines' ? 'Reviewing the red lines…' : '&#10022; Review for Woody and Drew') + '</button></div>' +
      '<p class="hint" style="margin:0">The review flags each change as accept, push back or hard no, with a suggested reply. It changes nothing.</p></div></section>';
    if (rv && (rv.items || []).length) {
      var cls = { 'Accept': 'ok', 'Push back': 'warn', 'Hard no': 'no' };
      main += '<section class="card" id="rl-result"><div class="card-h">Review, ' + esc(fmtD(rv.at)) + '</div><div class="card-b prop-edit">' + (rv.summary ? '<p class="hint" style="margin:0">' + esc(rv.summary) + '</p>' : '') +
        (rv.pricing_notes ? '<p class="hint" style="margin:0;color:var(--amber)">Pricing: ' + esc(rv.pricing_notes) + '</p>' : '') +
        '<div class="cx-rev">' + rv.items.map(function (x) { return '<div class="cx-item"><div><span class="cx-v ' + (cls[x.verdict] || 'warn') + '">' + esc(x.verdict) + '</span> <b>' + esc(x.clause) + '</b></div><div>' + esc(x.request) + '</div><div class="cx-why">' + esc(x.why) + '</div><div class="cx-resp">Reply: ' + esc(x.response) + '</div></div>'; }).join('') + '</div>' +
        '<button class="btn" type="button" id="rl-copy" style="justify-content:center">Copy the review for Woody and Drew</button></div></section>' +
        '<section class="card" id="rl-approve"><div class="card-h">Approval and new version</div><div class="card-b prop-edit">' +
        (ok.at ? '<p class="hint attach-st ok" style="margin:0">&#10003; Approved by Woody and Drew, recorded by ' + esc(ok.by || '') + ' ' + esc(fmtD(ok.at)) + '. <button type="button" class="linkbtn" id="rl-unapprove">Undo</button></p>'
          : '<label class="rv"><input type="checkbox" id="rl-approved"> Woody and Drew approved these changes (after you edit the list above to what they agreed)</label>') +
        '<button class="btn primary" type="button" id="rl-apply"' + (revising || !has ? ' disabled' : '') + ' style="justify-content:center">' + (revising === 'apply' ? 'Applying the changes…' : '&#10022; Apply the approved changes to the proposal') + '</button>' +
        '<p class="hint" style="margin:0">Applies the pasted red lines to the proposal text and the agreement and lists every change; trim the pasted text to what was approved first. Any agreement change marks the MSA as modified. Then regenerate the proposal, proof it and attach it to HubSpot, and send the clean version back.</p>' +
        (ap && ap.source === 'redlines' ? appliedHtml('rl-undo') + '<button class="btn" type="button" data-goview="proposal" style="justify-content:center">Proof and regenerate on the Proposal tab</button>' : '') +
        '</div></section>';
    }
    return '<div class="calc-wrap rl-wrap">' + side + main + '</main></div>';
  }
  function renderRedlines() {
    if (!mounted || !X) return;
    var box = $('redlines'); if (!box || box.hidden) return;
    var f = document.activeElement, keep = f && f.matches && f.matches('#redlines [data-cx="redlines"]') ? { s: f.selectionStart, e: f.selectionEnd } : null;
    box.innerHTML = redlinesHtml();
    if (keep) { var ta = box.querySelector('[data-cx="redlines"]'); if (ta) { ta.focus(); ta.setSelectionRange(keep.s, keep.e); } }
  }

  // Shared by the Proposal tab card and the Sales intake tab box (Nov 23 2026).
  // source: 'instructions' (Proposal tab) or 'redlines' (5. Red lines). Apply sends only that text.
  function runCustom(mode, source) {
    if (revising || !host || !host.revise) return Promise.resolve(null);
    var c0 = cx(), inst0 = (PD() || {}).inst || (D().institution || {}).name || '';
    source = source || (mode === 'redlines' ? 'redlines' : 'instructions');
    var sendI = source === 'instructions' ? c0.instructions || '' : '', sendR = source === 'redlines' ? c0.redlines || '' : '';
    if (mode === 'apply' && source === 'instructions' && !String(sendI).trim()) { host.toast('Write an instruction first.'); return Promise.resolve(null); }
    if (mode === 'apply' && source === 'redlines' && !String(sendR).trim()) { host.toast('Paste the red lines first.'); return Promise.resolve(null); }
    if (mode === 'redlines' && !String(c0.redlines || '').trim()) { host.toast('Paste the redlines the school sent first.'); return Promise.resolve(null); }
    var whoR = host.who ? host.who() : '';
    var blocks = Array.prototype.slice.call(msaBox(inst0).children).map(function (el, i) { return { i: i, text: el.textContent }; });
    revising = mode; render(); renderRedlines(); if (host.customChanged) host.customChanged();
    return host.revise({ mode: mode, instructions: sendI, redlines: sendR, blocks: blocks, fields: { challenge: X.text.challenge, goals: X.text.goals, trends: X.text.trends || TRENDS, summary: X.text.summary } }).then(function (r) {
      revising = '';
      if (r && r.ok && mode === 'apply') { var n = applyEdits(r, inst0, whoR, source); host.dirty(); host.toast(n ? n + ' change' + (n > 1 ? 's' : '') + ' applied. Read them in the proposal preview' + ((r.msa_edits || []).length ? '; the agreement now needs a legal review.' : '.') : 'Nothing was changed. See the list for why.'); }
      else if (r && r.ok) { cx().review = { at: r.at || new Date().toISOString(), by: whoR, summary: r.summary, pricing_notes: r.pricing_notes, items: r.items }; host.dirty(); host.toast('Redline review ready.'); }
      else host.toast((r && r.error) || 'That did not work. Try again.');
      render(); renderRedlines(); if (host.customChanged) host.customChanged();
      return r;
    });
  }
  function reviewText() {
    var c = cx(), rv = c.review || {}, inst = (PD() || {}).inst || (D().institution || {}).name || '';
    var out = ['Redline review: ' + inst, rv.summary || ''];
    if (rv.pricing_notes) out.push('Pricing: ' + rv.pricing_notes);
    ['Hard no', 'Push back', 'Accept'].forEach(function (v) {
      var it = (rv.items || []).filter(function (x) { return x.verdict === v; });
      if (it.length) { out.push(''); out.push(v.toUpperCase() + ' (' + it.length + ')'); it.forEach(function (x) { out.push('- ' + x.clause + ': ' + x.request); out.push('  Why: ' + x.why); out.push('  Reply: ' + x.response); }); }
    });
    return out.join('\n');
  }
  function applyEdits(r, inst, who, source) {
    var c = cx(), box = msaBox(inst), kids = Array.prototype.slice.call(box.children), changes = [];
    c.undo = { msaEdited: X.msaEdited, text: JSON.parse(JSON.stringify(X.text)), edited: JSON.parse(JSON.stringify(X.edited || {})), rich: JSON.parse(JSON.stringify(X.rich || {})) };
    var label = function (el) { var t = (el && el.textContent || '').replace(/\s+/g, ' ').trim(); return t.length > 60 ? t.slice(0, 60) + '…' : t; };
    (r.msa_edits || []).slice().sort(function (a, b) { return b.block - a.block; }).forEach(function (e) {
      var el = kids[e.block]; if (!el) return;
      var where = 'Agreement: ' + label(el);
      if (e.action === 'delete') { el.parentNode.removeChild(el); }
      else if (e.action === 'replace') { var n = document.createElement(el.tagName.toLowerCase() === 'h1' || /^h[2-4]$/i.test(el.tagName) ? el.tagName.toLowerCase() : 'p'); Array.prototype.slice.call(el.attributes).forEach(function (a) { n.setAttribute(a.name, a.value); }); n.innerHTML = md(e.text); el.parentNode.replaceChild(n, el); }
      else { var p = document.createElement('p'); p.innerHTML = md(e.text); el.parentNode.insertBefore(p, el.nextSibling); }
      changes.unshift({ where: where, action: e.action === 'insert_after' ? 'added after' : e.action === 'delete' ? 'removed' : 'reworded', why: e.why });
    });
    if ((r.msa_edits || []).length) X.msaEdited = box.innerHTML;
    (r.section_edits || []).forEach(function (e) { X.text[e.section] = e.text; X.edited[e.section] = true; dropRich(e.section); changes.push({ where: { challenge: 'Challenge', goals: 'Goals', trends: 'National trends', summary: 'Executive summary' }[e.section], action: 'rewritten', why: e.why }); });
    c.applied = { at: new Date().toISOString(), by: who, source: source || 'instructions', changes: changes, not_done: r.not_done || [] };
    return changes.length;
  }
  function attach(then) {
    var pd = PD() || {}, dd = $('proposal-doc'); if (!dd || !X.ref || !host || !host.attachPdf) { if (then) then(); return; }
    attaching = true; render();
    var who = host.who ? host.who() : '';
    host.attachPdf({ html: $('proposal-doc').outerHTML, ref: X.ref, filename: 'DegreeSight Proposal ' + (pd.inst || '') + ' ' + X.ref, attachedBy: who }).then(function (r) {
      attaching = false;
      X.attach = r && r.ok ? { ref: X.ref, fileId: r.fileId, noteId: r.noteId, at: r.attachedAt || new Date().toISOString(), by: who } : { ref: X.ref, error: (r && r.error) || 'Unknown error' };
      if (host.toast) host.toast(r && r.ok ? 'Proposal PDF attached to the HubSpot deal.' : 'Proposal saved, but the PDF was not attached: ' + X.attach.error);
      if (host) host.dirty();
      render();
      if (then) then();
    });
  }

  function onInput(e) {
    var t = e.target;
    if (t.id === 'pr-pickcontact') {
      var dc = (D().contacts || [])[parseInt(t.value, 10)]; if (!dc) return;
      X.contacts = X.contacts || []; X.contacts.push({ role: X.contacts.some(function (c) { return c.role === 'Signer'; }) ? 'Primary end user' : 'Signer', name_title: [dc.name, dc.title].filter(Boolean).join(', '), email: dc.email || '' });
      if (host) host.dirty(); render(); return;
    }
    if (t.matches('[data-pc]')) {
      var pc = t.getAttribute('data-pc').split('.'), ci = parseInt(pc[0], 10); X.contacts = X.contacts || []; if (!X.contacts[ci]) return;
      X.contacts[ci][pc[1]] = t.value; if (host) host.dirty();
      if (pc[1] === 'role') { render(); return; }
      refreshDoc(); return;
    }
    if (t.matches('[data-rv]')) { if (!X.review || X.review.ref !== X.ref) X.review = { ref: X.ref, checks: {} }; X.review.checks = X.review.checks || {}; X.review.checks[t.getAttribute('data-rv')] = t.checked; if (host) host.dirty(); var rb = $('pr-reviewed'); if (rb) rb.disabled = !RV.every(function (x) { return X.review.checks[x[0]]; }); return; }
    if (t.matches('[data-pb]')) { var pk = t.getAttribute('data-pb').split('.'); X.billing = X.billing || {}; X.billing[pk[0]] = X.billing[pk[0]] || {}; X.billing[pk[0]][pk[1]] = t.value; if (host) host.dirty(); refreshDoc(); return; }
    if (t.matches('[data-cx]')) { cx()[t.getAttribute('data-cx')] = t.value; if (host) host.dirty(); return; }
    if (t.matches('[data-pt]')) { var ptk = t.getAttribute('data-pt'); X.text[ptk] = t.value; X.edited[ptk] = true; dropRich(ptk); if (host) host.dirty(); refreshDoc(); }
  }
  function onClick(e) {
    var t = e.target;
    if (t.id === 'pr-print') { printDoc(); return; }
    if (t.id === 'pr-download') { download(); return; }
    if (t.id === 'pr-inline') { inlineOn = !inlineOn; render(); if (inlineOn) { var first = document.querySelector('#proposal-doc [data-rich]'); if (first) { first.scrollIntoView({ behavior: 'smooth', block: 'center' }); first.focus(); } } return; }
    var go = t.closest ? t.closest('[data-go]') : null;
    if (go) { e.preventDefault(); var g = go.getAttribute('data-go'); if (g === 'go-pricing') { if (host && host.go) host.go('pricing', 'p-approve'); return; } var target = { 'go-heard': 'pr-heard', 'go-billing': 'pr-billing', 'go-gen': 'pr-gen', 'go-review': 'pr-review' }[g]; var el = target && $(target); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 1600); } return; }
    if (t.id === 'pr-reviewed') { var who = host ? host.who() : ''; if (!who) { if (host) host.needWho(); return; } X.review = Object.assign({}, X.review || {}, { ref: X.ref, by: who, at: new Date().toISOString() }); render(); attach(function () { if (host) host.save(); }); return; }
    if (t.id === 'pr-unreview') { if (X.review) { X.review.at = ''; X.review.by = ''; } if (host) host.dirty(); render(); return; }
    if (t.id === 'pr-askreview') { var who2 = host ? host.who() : ''; if (!who2) { if (host) host.needWho(); return; } if (!host || !host.askReview) return; t.disabled = true; t.textContent = 'Sending…'; host.askReview({ ref: X.ref, by: who2 }).then(function (r) { if (r && r.ok) { X.review = Object.assign({ ref: X.ref, checks: {} }, X.review || {}); X.review.asked = { ref: X.ref, at: new Date().toISOString(), by: who2 }; if (host) { host.dirty(); host.toast('Daniel got a Slack message with the link to this proposal.'); } } else if (host) host.toast((r && r.error) || 'Could not send the review request.'); render(); }); return; }
    if (t.id === 'pr-addcontact') { X.contacts = X.contacts || []; X.contacts.push({ role: X.contacts.some(function (c) { return c.role === 'Signer'; }) ? 'Primary end user' : 'Signer', name_title: '', email: '' }); if (host) host.dirty(); render(); return; }
    if (t.getAttribute && t.getAttribute('data-rmcontact') != null) { X.contacts.splice(parseInt(t.getAttribute('data-rmcontact'), 10), 1); if (host) host.dirty(); render(); return; }
    if (t.id === 'pr-cx-apply') { runCustom('apply', 'instructions'); return; }
    if (t.id === 'rl-review') { runCustom('redlines', 'redlines'); return; }
    if (t.id === 'rl-apply') {
      if (!(cx().approved || {}).at && !window.confirm('Woody and Drew have not approved these changes yet. Apply them to the proposal anyway?')) return;
      runCustom('apply', 'redlines'); return;
    }
    if (t.id === 'rl-approved') { var wa = host ? host.who() : ''; if (!wa) { t.checked = false; if (host) host.needWho(); return; } cx().approved = { by: wa, at: new Date().toISOString() }; if (host) host.dirty(); renderRedlines(); return; }
    if (t.id === 'rl-unapprove') { cx().approved = null; if (host) host.dirty(); renderRedlines(); return; }
    var gv = t.closest ? t.closest('[data-goview]') : null; if (gv) { e.preventDefault(); if (host && host.showView) host.showView(gv.getAttribute('data-goview')); return; }
    if (t.id === 'pr-cx-undo' || t.id === 'rl-undo') { var u = cx().undo; if (!u) return; X.msaEdited = u.msaEdited; X.text = u.text; X.edited = u.edited; X.rich = u.rich || {}; cx().undo = null; cx().applied = null; if (host) { host.dirty(); host.toast('Changes undone.'); } render(); renderRedlines(); return; }
    if (t.id === 'pr-cx-copy' || t.id === 'rl-copy') { var txt = reviewText(); if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { if (host) host.toast('Copied. Paste it to Woody and Drew.'); }, function () { if (host) host.toast('Could not copy; select the text instead.'); }); return; }
    if (t.id === 'pr-ai') {
      if (drafting || !host || !host.draftHeard) return;
      var hasText = ['challenge', 'goals', 'summary'].some(function (k) { return X.edited[k]; });
      if (hasText && !window.confirm('Replace the challenge, goals, trends and summary with an AI draft? Your edits to these fields will be overwritten.')) return;
      drafting = true; render();
      host.draftHeard().then(function (r) {
        drafting = false;
        if (r && r.ok) {
          X.text.challenge = (r.challenge || []).join('\n'); X.text.goals = (r.goals || []).join('\n');
          if ((r.trends || []).length) X.text.trends = r.trends.join('\n');
          X.text.summary = (r.exec_summary || []).join('\n\n');
          ['challenge', 'goals', 'trends', 'summary'].forEach(function (k) { X.edited[k] = true; dropRich(k); });
          X.aiDraftAt = new Date().toISOString();
          if (host) { host.dirty(); host.toast('Draft ready. Read it and edit anything before it goes out.'); }
        } else if (host) host.toast((r && r.error) || 'The AI draft did not work. Try again.');
        render();
      });
      return;
    }
    if (t.id === 'pr-attach') { if (attaching) return; attach(function () { if (host) host.save(); }); return; }
    if (t.id === 'pr-reset') { X.text = defaults(); X.edited = {}; X.rich = {}; if (host) host.dirty(); render(); return; }
    if (t.id === 'pr-gen') {
      if (!gate().ok) return;
      var who = host ? host.who() : '';
      if (!who) { if (host) host.needWho(); return; }
      var pd = PD();
      X.ref = nextRef(pd.abbr || pd.inst); X.issuedAt = new Date().toISOString(); X.expiresAt = new Date(Date.now() + 90 * 86400000).toISOString();
      X.generatedBy = who; X.pricingApprovedAt = pd.approvedAt;
      if (host) { host.dirty(); host.save(); }
      render();
      return;
    }
  }

  return {
    mount: function (h) {
      host = h; mounted = true;
      ['proposal', 'redlines'].forEach(function (id) { var box = $(id); if (!box) return; box.addEventListener('input', onInput); box.addEventListener('click', onClick); });
      // Formatting toolbar: mousedown keeps the selection in the document; the command runs on whatever text is selected.
      $('proposal').addEventListener('mousedown', function (e) {
        var b = e.target.closest && e.target.closest('[data-ed]'); if (!b) return;
        e.preventDefault();
        var sel = window.getSelection(), node = sel && sel.anchorNode, host2 = node && (node.nodeType === 1 ? node : node.parentNode);
        var target = host2 && host2.closest && host2.closest('#proposal-doc [contenteditable="true"]');
        if (!target) { if (host) host.toast('Click into the text on the proposal first, then select the words to format.'); return; }
        try { document.execCommand('styleWithCSS', false, true); } catch (x) { }
        var cmd = b.getAttribute('data-ed'), val = b.getAttribute('data-val');
        if (cmd === 'removeFormat') { document.execCommand('removeFormat', false, null); try { document.execCommand('hiliteColor', false, 'transparent'); } catch (x) { } }
        else document.execCommand(cmd, false, val || null);
        target.dispatchEvent(new Event('input', { bubbles: true }));
      });
    },
    load: function (saved) {
      X = saved && saved.v ? saved : fresh();
      if (!X.edited) X.edited = {};
      var d = defaults(); Object.keys(d).forEach(function (k) { if (!X.edited[k] && !X.ref) X.text[k] = d[k]; });
      render();
    },
    refreshDefaults: function () { if (!X || X.ref) return; var d = defaults(); Object.keys(d).forEach(function (k) { if (!X.edited[k]) X.text[k] = d[k]; }); },
    state: function () { return X; },
    status: function () { if (!X) return {}; var g = !!X.ref; return { generated: g, stale: g && stale(), reviewed: g && !stale() && reviewed(), attached: g && !stale() && attached(), ref: X.ref }; },
    custom: function () { return X ? cx() : { instructions: '', redlines: '' }; },
    setCustom: function (k, v) { if (!X) return; cx()[k] = v; },
    runCustom: function (mode, source) { return X ? runCustom(mode, source) : Promise.resolve(null); },
    customBusy: function () { return revising; },
    renderRedlines: renderRedlines,
    redlineStatus: function () { if (!X) return {}; var c = cx(); return { pasted: !!String(c.redlines || '').trim(), reviewed: !!(c.review && (c.review.items || []).length), approved: !!(c.approved && c.approved.at), applied: !!(c.applied && c.applied.source === 'redlines') }; },
    customResultsHtml: function () { if (!X) return ''; var h = customCard(); var i = h.indexOf('<div class="lbl"'); return i < 0 ? '' : h.slice(i, h.lastIndexOf('</div></div>')).replace(/ id="pr-cx-(undo|copy)"/g, ' data-cxgo="proposal"').replace(/>Undo these changes</, '>Undo on the Proposal tab<').replace(/>Copy the review for Woody and Drew</, '>Copy on the Proposal tab<'); },
    summary: function () { if (!X || !X.ref) return null; var inst = (PD() || {}).inst || ''; return { ref: X.ref, issuedAt: X.issuedAt, expiresAt: X.expiresAt, generatedBy: X.generatedBy, stale: stale(), msaModified: msaModified(inst) }; },
    render: function () { if (X && !X.ref) this.refreshDefaults(); render(); }
  };
})();
