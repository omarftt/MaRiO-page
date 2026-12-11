/* MaRiO project page: interactive versions of Table 1, Table 2 and the augmentation table.
   Numbers come from static/data/results.json, parsed from the paper's LaTeX source. */
(function () {
  'use strict';

  var COLS = [
    { k: 'overall', label: 'Overall', long: 'Overall' },
    { k: 'avg', label: 'Avg.', long: 'Average of the five tasks' },
    { k: 'ego', label: 'Ego.', long: 'Egocentric Motion', comp: true },
    { k: 'nav', label: 'Nav.', long: 'Navigation', comp: true },
    { k: 'dist', label: 'Dist.', long: 'Distance Awareness' },
    { k: 'occ', label: 'Occ.', long: 'Occlusion' },
    { k: 'rel', label: 'Rel.', long: 'Relative Position' }
  ];
  var TASKS = ['ego', 'nav', 'dist', 'occ', 'rel'];
  var GROUPS = [
    { k: 'Proprietary Models', label: 'Proprietary' },
    { k: 'Open-Source Spatial Models', label: 'Open-source spatial' },
    { k: 'Open-Source General Models', label: 'Open-source general' }
  ];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function seg(options, value, onChange, label) {
    var s = el('span', 'seg'); s.setAttribute('role', 'group'); if (label) s.setAttribute('aria-label', label);
    options.forEach(function (o) {
      var b = el('button', null, o.label); b.type = 'button'; b.dataset.v = o.k; if (o.long) b.title = o.long;
      b.addEventListener('click', function () { onChange(o.k); set(o.k); });
      s.appendChild(b);
    });
    function set(v) {
      Array.prototype.forEach.call(s.children, function (b) {
        var on = b.dataset.v === v; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on));
      });
    }
    set(value); return s;
  }

  /* ------------------------------------------------------------ Table 2 */
  function mainResults(host, data) {
    var models = data.main.filter(function (m) { return m.group !== 'Reference'; });
    var human = data.main.filter(function (m) { return /Human/.test(m.model); })[0];
    var chance = data.main.filter(function (m) { return /Random/.test(m.model); })[0];
    var st = { metric: 'overall', group: 'all', view: 'chart', pinned: 'Gemini-2.5-Pro', sort: { k: null, dir: -1 } };

    host.innerHTML = '';
    var bar = el('div', 'r-bar');
    bar.appendChild(seg([{ k: 'chart', label: 'Chart' }, { k: 'table', label: 'Table' }], st.view, function (v) { st.view = v; draw(); }, 'View'));
    var metricSeg = seg(COLS.map(function (c) { return { k: c.k, label: c.label, long: c.long }; }), st.metric, function (v) { st.metric = v; draw(); }, 'Score');
    bar.appendChild(metricSeg);
    bar.appendChild(seg([{ k: 'all', label: 'All' }].concat(GROUPS), st.group, function (v) { st.group = v; draw(); }, 'Model type'));
    host.appendChild(bar);
    var body = el('div', 'r-body'); host.appendChild(body);
    var side = el('div', 'r-profile');

    function shown() { return models.filter(function (m) { return st.group === 'all' || m.group === st.group; }); }

    function profile(m) {
      side.innerHTML = '';
      side.appendChild(el('h4', null, m.model));
      side.appendChild(el('p', 'r-sub', GROUPS.filter(function (g) { return g.k === m.group; })[0].label + ' · ' + m.overall.toFixed(1) + ' overall'));
      TASKS.forEach(function (k) {
        var c = COLS.filter(function (x) { return x.k === k; })[0];
        var row = el('div', 'pf-row');
        row.appendChild(el('span', 'pf-name', c.long));
        var track = el('span', 'pf-track');
        var b = el('span', 'pf-bar' + (c.comp ? ' comp' : '')); b.style.width = m[k] + '%'; track.appendChild(b);
        var h = el('span', 'pf-mark human'); h.style.left = human[k] + '%'; h.title = 'Human ' + human[k]; track.appendChild(h);
        var r = el('span', 'pf-mark chance'); r.style.left = chance[k] + '%'; r.title = 'Chance ' + chance[k]; track.appendChild(r);
        row.appendChild(track);
        row.appendChild(el('span', 'pf-val', m[k].toFixed(1)));
        side.appendChild(row);
      });
      var lg = el('p', 'r-legend');
      lg.innerHTML = '<span class="lg human"></span>Human <span class="lg chance"></span>Chance <span class="lg comp"></span>Compositional task';
      side.appendChild(lg);
    }

    function chart() {
      var k = st.metric, rows = shown().slice().sort(function (a, b) { return b[k] - a[k]; });
      var wrap = el('div', 'r-chart');
      var list = el('div', 'bars');
      var scale = function (v) { return v + '%'; };
      var refs = el('div', 'bar-refs');
      [{ v: human[k], c: 'human', t: 'Human ' + human[k].toFixed(1) }, { v: chance[k], c: 'chance', t: 'Chance ' + chance[k].toFixed(1) }].forEach(function (r) {
        var line = el('span', 'bar-ref ' + r.c); line.style.left = scale(r.v);
        line.appendChild(el('span', 'ref-label', r.t)); refs.appendChild(line);
      });
      rows.forEach(function (m) {
        var b = el('button', 'bar-row'); b.type = 'button';
        b.setAttribute('aria-pressed', String(m.model === st.pinned));
        b.appendChild(el('span', 'bar-name', m.model));
        var track = el('span', 'bar-track');
        var fill = el('span', 'bar-fill g' + GROUPS.map(function (g) { return g.k; }).indexOf(m.group)); fill.style.width = scale(m[k]);
        track.appendChild(fill); b.appendChild(track);
        b.appendChild(el('span', 'bar-val', m[k].toFixed(1)));
        b.addEventListener('click', function () { st.pinned = m.model; draw(); });
        b.addEventListener('mouseenter', function () { profile(m); });
        b.addEventListener('focus', function () { profile(m); });
        list.appendChild(b);
      });
      list.addEventListener('mouseleave', function () { var p = models.filter(function (x) { return x.model === st.pinned; })[0]; if (p) profile(p); });
      var plot = el('div', 'bar-plot'); plot.appendChild(refs); plot.appendChild(list);
      wrap.appendChild(plot);
      var key = el('p', 'r-legend');
      key.innerHTML = '<span class="lg g0"></span>Proprietary <span class="lg g1"></span>Open-source spatial <span class="lg g2"></span>Open-source general · axis 0 to 100';
      wrap.appendChild(key);
      return wrap;
    }

    function table() {
      var wrap = el('div', 'table-scroll'); wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'Results table, scroll sideways to see all columns');
      var t = el('table', 'rtable'), thead = el('thead'), tr = el('tr');
      var order = ['ego', 'nav', 'dist', 'occ', 'rel', 'overall', 'avg'];
      var th0 = el('th', 'name', 'Model'); tr.appendChild(th0);
      order.forEach(function (k) {
        var c = COLS.filter(function (x) { return x.k === k; })[0];
        var th = el('th', c.comp ? 'comp' : null); var b = el('button', 'sort', c.label); b.type = 'button'; b.title = 'Sort by ' + c.long;
        if (st.sort.k === k) { th.setAttribute('aria-sort', st.sort.dir < 0 ? 'descending' : 'ascending'); b.textContent += st.sort.dir < 0 ? ' ↓' : ' ↑'; }
        b.addEventListener('click', function () { st.sort = { k: k, dir: st.sort.k === k ? -st.sort.dir : -1 }; draw(); });
        th.appendChild(b); tr.appendChild(th);
      });
      thead.appendChild(tr); t.appendChild(thead);
      var tb = el('tbody');
      function addRow(m, cls) {
        var r = el('tr', cls); r.appendChild(el('td', 'name', m.model));
        order.forEach(function (k) {
          var td = el('td', null, m[k].toFixed(1));
          // highlights exactly as marked in the paper's table (not recomputed)
          var mk = (m.marks && m.marks[k]) || '';
          if (mk.indexOf('b') >= 0) td.classList.add('best'); else if (mk.indexOf('s') >= 0) td.classList.add('second');
          if (mk.indexOf('B') >= 0) td.classList.add('top1'); if (mk.indexOf('U') >= 0) td.classList.add('top2');
          r.appendChild(td);
        });
        if (m.model === st.pinned) r.classList.add('pinned');
        r.addEventListener('click', function () { if (m.group) { st.pinned = m.model; profile(m); markPinned(); } });
        tb.appendChild(r);
      }
      addRow(human, 'ref'); addRow(chance, 'ref');
      var gs = st.group === 'all' ? GROUPS : GROUPS.filter(function (g) { return g.k === st.group; });
      gs.forEach(function (g) {
        var gr = el('tr', 'grp'); var td = el('td', null, g.k); td.colSpan = 8; gr.appendChild(td); tb.appendChild(gr);
        var ms = models.filter(function (m) { return m.group === g.k; });
        if (st.sort.k) ms = ms.slice().sort(function (a, b) { return st.sort.dir * (a[st.sort.k] - b[st.sort.k]); });
        ms.forEach(function (m) { addRow(m); });
      });
      t.appendChild(tb); wrap.appendChild(t);
      function markPinned() { Array.prototype.forEach.call(tb.children, function (r) { r.classList.toggle('pinned', r.firstChild.textContent === st.pinned); }); }
      return wrap;
    }

    function draw() {
      body.innerHTML = '';
      metricSeg.style.display = st.view === 'chart' ? '' : 'none';
      var main = st.view === 'chart' ? chart() : table();
      var grid = el('div', 'r-grid'); grid.appendChild(main); grid.appendChild(side); body.appendChild(grid);
      var p = models.filter(function (x) { return x.model === st.pinned; })[0]; if (p) profile(p);
    }
    draw();
  }

  /* ------------------------------------------------ augmentation table */
  function augResults(host, data) {
    var st = { model: 'Qwen2.5-VL-7B', view: 'chart' };
    host.innerHTML = '';
    var bar = el('div', 'r-bar');
    bar.appendChild(seg([{ k: 'chart', label: 'Chart' }, { k: 'table', label: 'Table' }], st.view, function (v) { st.view = v; draw(); }, 'View'));
    var mseg = seg(data.augmentation.map(function (a) { return { k: a.model, label: a.model }; }), st.model, function (v) { st.model = v; draw(); }, 'Model');
    bar.appendChild(mseg);
    host.appendChild(bar);
    var body = el('div', 'r-body'); host.appendChild(body);
    var order = ['ego', 'nav', 'dist', 'occ', 'rel', 'overall', 'avg'];
    var name = function (k) { return COLS.filter(function (c) { return c.k === k; })[0].long; };

    function chart() {
      var a = data.augmentation.filter(function (x) { return x.model === st.model; })[0];
      var wrap = el('div', 'aug-chart');
      order.forEach(function (k) {
        var row = el('div', 'aug-row' + (k === 'overall' ? ' sep' : ''));
        row.appendChild(el('span', 'aug-name', name(k)));
        var tracks = el('span', 'aug-tracks');
        [['base', 'Without'], ['syn', 'With synthetic views']].forEach(function (p) {
          var t = el('span', 'aug-track'); var f = el('span', 'aug-fill ' + p[0]); f.style.width = a[p[0]][k] + '%';
          f.title = p[1] + ': ' + a[p[0]][k].toFixed(1); t.appendChild(f);
          t.appendChild(el('span', 'aug-num', a[p[0]][k].toFixed(1))); tracks.appendChild(t);
        });
        row.appendChild(tracks);
        var d = a.delta[k];
        row.appendChild(el('span', 'aug-delta ' + (d > 0 ? 'up' : d < 0 ? 'down' : 'flat'), (d > 0 ? '+' : '') + d.toFixed(1)));
        wrap.appendChild(row);
      });
      var lg = el('p', 'r-legend');
      lg.innerHTML = '<span class="lg base"></span>Without <span class="lg syn"></span>With synthetic views · change in points on the right';
      wrap.appendChild(lg);
      return wrap;
    }
    function table() {
      var wrap = el('div', 'table-scroll'); wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'Augmentation table, scroll sideways to see all columns');
      var t = el('table', 'rtable aug'); var h = el('tr'); h.appendChild(el('th', 'name', 'Model'));
      order.forEach(function (k) { h.appendChild(el('th', null, COLS.filter(function (c) { return c.k === k; })[0].label)); });
      var thead = el('thead'); thead.appendChild(h); t.appendChild(thead);
      var tb = el('tbody'), lastGroup = null;
      var bestGain = Math.max.apply(null, data.augmentation.map(function (a) { return a.delta.overall; }));
      data.augmentation.forEach(function (a) {
        if (a.group !== lastGroup) { var g = el('tr', 'grp'); var c = el('td', null, a.group); c.colSpan = 8; g.appendChild(c); tb.appendChild(g); lastGroup = a.group; }
        var r1 = el('tr'); r1.appendChild(el('td', 'name', a.model)); order.forEach(function (k) { r1.appendChild(el('td', null, a.base[k].toFixed(1))); });
        var r2 = el('tr', 'syn'); r2.appendChild(el('td', 'name', '+ Syn. View'));
        order.forEach(function (k) { var td = el('td', a.delta[k] > 0 ? 'improved' : null, a.syn[k].toFixed(1)); r2.appendChild(td); });
        var r3 = el('tr', 'delta'); r3.appendChild(el('td', 'name', ''));
        order.forEach(function (k) {
          var d = a.delta[k], td = el('td', d > 0 ? 'up' : d < 0 ? 'down' : 'flat', (d > 0 ? '+' : '') + d.toFixed(1));
          if (k === 'overall' && d === bestGain) td.classList.add('bestgain');
          r3.appendChild(td);
        });
        [r1, r2, r3].forEach(function (r) { if (a.model === st.model) r.classList.add('pinned'); tb.appendChild(r); });
      });
      t.appendChild(tb); wrap.appendChild(t); return wrap;
    }
    function draw() { body.innerHTML = ''; body.appendChild(st.view === 'chart' ? chart() : table()); }
    draw();
  }

  /* ------------------------------------------- Table 1 filter chips */
  function comparison() {
    var t = document.querySelector('.ctable'); if (!t) return;
    var chips = document.querySelector('.cfilter'); if (!chips) return;
    var want = {};
    Array.prototype.forEach.call(chips.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () {
        var k = b.dataset.col, on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(on)); if (on) want[k] = 1; else delete want[k];
        Array.prototype.forEach.call(t.tBodies[0].rows, function (r) {
          var ok = Object.keys(want).every(function (c) { return r.cells[+c].classList.contains('yes'); });
          r.classList.toggle('dim', !ok);
        });
        Array.prototype.forEach.call(t.querySelectorAll('[data-c]'), function (c) { c.classList.toggle('hl', !!want[c.dataset.c]); });
      });
    });
  }

  /* ---------------------------------------- figure lightbox (analysis) */
  function lightbox() {
    var dlg = document.getElementById('lightbox'); if (!dlg || !dlg.showModal) return;
    var img = dlg.querySelector('img'), cap = dlg.querySelector('p');
    Array.prototype.forEach.call(document.querySelectorAll('#analysis .aitem picture'), function (p) {
      var b = el('button', 'zoom'); b.type = 'button'; b.setAttribute('aria-label', 'Enlarge figure');
      p.parentNode.insertBefore(b, p); b.appendChild(p);
      b.addEventListener('click', function () {
        var i = p.querySelector('img'); img.src = i.currentSrc || i.src; img.alt = i.alt;
        var c = b.closest('.aitem').querySelector('.acap'); cap.innerHTML = c ? c.innerHTML : '';
        dlg.showModal();
      });
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('.lb-close')) dlg.close(); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    comparison(); lightbox();
    fetch('static/data/results.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      var a = document.getElementById('results-widget'); if (a) mainResults(a, d);
      var b = document.getElementById('aug-widget'); if (b) augResults(b, d);
    }).catch(function () {
      Array.prototype.forEach.call(document.querySelectorAll('.r-fallback'), function (f) { f.hidden = false; });
    });
  });
})();
