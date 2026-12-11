/* MaRiO project page: the four augmentation stages, live, on the paper-figure example and two more scenes. */
(function () {
  'use strict';

  // order = image names as the benchmark question numbers the agents (Agent 1, 2, 3)
  var EXAMPLES = [
    { key: '0gmcmzJa_7QjAnhCq_mC2db8u6', order: ['0gmcmzJa', 'mC2db8u6', '7QjAnhCq'], label: 'Paper figure', src: 'RealEstate10K', real: true,
      q: { id: 1653, text: 'Using all three viewpoints, which agent would need to turn right and then move straight forward to reach Agent 3’s position?',
           choices: ['Agent 1', 'Agent 2', 'Both agents', 'No agent can reach Agent 3 using that action'], answer: 'Agent 1' } },
    { key: 'BfL9uFZC_P0Dal6KI_RwkA7Us9', order: ['BfL9uFZC', 'P0Dal6KI', 'RwkA7Us9'], label: 'Simulated living room', src: 'Simulator', real: false,
      q: { id: 441, text: 'Which agent is closer to the window?',
           choices: ['Both agents equally', 'Agent 2', 'Agent 1', 'Agent 3'], answer: 'Agent 1' } },
    { key: 'gxlirpD0_qFo1tLDM', order: ['gxlirpD0', 'qFo1tLDM'], label: 'Real living room, two agents', src: 'RealEstate10K', real: true,
      q: { id: 1488, text: 'If agent 2 is tasked with changing its orientation to face the large painting on the floor and against a wall - what steps should it follow?',
           choices: ['No change necessary', 'Turn around', 'Turn Left', 'Turn Right'], answer: 'Turn around' } }
  ];
  var LETTERS = ['A', 'B', 'C', 'D'];
  var TITLES = ['Agent views', 'Point cloud', 'Interpolated frames', 'Novel views'];
  var TEXT = [
    'Two or three agents photograph the same room from their own positions. Nothing else is known: no poses, no intrinsics, no depth. Click a view to stand where that agent stood.',
    'DUSt3R turns the views into one shared point cloud. The cameras drawn here were recovered from it, one per agent; drag to look around the room.',
    'A camera path is laid between consecutive agents, 25 frames per pair, and the point cloud is rendered along it. Holes and stretched points are where no agent saw the surface.',
    'ViewCrafter fills in the rendered frames, giving clean novel views between the agents. Twelve frames, spread evenly over the video, go to the model as extra context.'
  ];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function build(host, scenes) {
    var list = EXAMPLES.filter(function (e) { return scenes[e.key]; });
    host.innerHTML = '';
    var pick = el('div', 'aug-pick'); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'Example scene');
    var steps = el('div', 'aug-steps'); steps.setAttribute('role', 'tablist'); steps.setAttribute('aria-label', 'Augmentation stage');
    var grid = el('div', 'aug-grid'), left = el('div', 'aug-3d'), right = el('div', 'aug-side');
    var qbox = el('div', 'aug-q');
    host.appendChild(pick); host.appendChild(steps); grid.appendChild(left); grid.appendChild(right); host.appendChild(grid); host.appendChild(qbox);
    var viewer = window.MarioViewer.create(left);
    var video = el('video'); video.muted = true; video.loop = true; video.playsInline = true; video.controls = true; video.preload = 'none';
    var st = { ex: null, meta: null, o: null, stage: 0 };

    function question(ex) {
      qbox.innerHTML = '';
      qbox.appendChild(el('p', 'aug-q-head', 'A benchmark question on this scene (#' + ex.q.id + ')'));
      qbox.appendChild(el('p', 'q-text', ex.q.text));
      var opts = el('div', 'opts'), done = false, note = el('span', 'answer-note pick-note', 'Pick an option; the 3D view is not part of the model’s input.');
      var bs = ex.q.choices.map(function (c, i) {
        var b = el('button', 'opt'); b.type = 'button';
        b.appendChild(el('span', 'letter', LETTERS[i] + ')')); b.appendChild(el('span', null, c));
        b.addEventListener('click', function () {
          if (done) return; done = true; qbox.classList.add('revealed');
          bs.forEach(function (x, j) { x.classList.add(ex.q.choices[j] === ex.q.answer ? 'is-answer' : 'is-wrong'); });
          b.classList.add('is-picked');
          var a = LETTERS[ex.q.choices.indexOf(ex.q.answer)];
          note.innerHTML = c === ex.q.answer ? 'Right: <b>' + a + '</b>.' : 'The answer is <b>' + a + '</b>.';
        });
        opts.appendChild(b); return b;
      });
      qbox.classList.remove('revealed');
      qbox.appendChild(opts);
      var row = el('div', 'reveal-row'); row.appendChild(note); qbox.appendChild(row);
    }

    function stage(i) {
      st.stage = i;
      var meta = st.meta, o = st.o, ex = st.ex;
      Array.prototype.forEach.call(steps.children, function (b, j) { b.setAttribute('aria-selected', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
      right.innerHTML = '';
      right.appendChild(el('p', 'aug-text', TEXT[i]));
      video.pause(); viewer.follow(null);
      if (i === 0) {
        var g = el('div', 'aug-views' + (ex.order.length === 2 ? ' two' : ''));
        ex.order.forEach(function (name, a) {
          var k = meta.order.indexOf(name);
          var b = el('button', 'aug-view'); b.type = 'button'; b.style.setProperty('--c', o.colors[k]);
          var im = el('img'); im.src = o.base + '/agent_' + k + '.jpg'; im.alt = 'Agent ' + (a + 1) + "'s view"; im.width = 512; im.height = 288;
          b.appendChild(im); b.appendChild(el('span', null, 'Agent ' + (a + 1)));
          b.addEventListener('click', function () { viewer.goAgent(k); });
          g.appendChild(b);
        });
        right.appendChild(g);
      } else if (i === 1) {
        viewer.overview();
        right.appendChild(el('p', 'aug-small', meta.n.toLocaleString() + ' points shown. Camera fit error under ' +
          Math.max.apply(null, meta.cams.map(function (c) { return c.err_px; })).toFixed(1) + ' px.'));
      } else {
        var mode = i === 2 ? 'render' : 'diffusion';
        video.src = o.base + '/' + mode + '.mp4';
        var fig = el('figure', 'scene-video'); fig.appendChild(video);
        fig.appendChild(el('figcaption', null, (i === 2 ? 'Point-cloud render along the path. ' : 'ViewCrafter output. ') +
          'The 3D view flies the same path: ' + meta.order.map(function (_, k) { return o.labels[k]; }).join(' → ') + '.'));
        right.appendChild(fig);
        video.currentTime = 0; video.play().catch(function () {});
        viewer.follow(video, mode);
        if (i === 3) {
          var strip = el('div', 'aug-strip');
          // absolute: a relative url() inside a custom property resolves against the stylesheet
          strip.style.setProperty('--s', "url('" + new URL(o.base + '/strip.jpg', document.baseURI).href + "')");
          meta.frames.forEach(function (f, j) {
            var b = el('button', 'fr'); b.type = 'button'; b.style.backgroundPosition = (j * 100 / 11).toFixed(4) + '% 0';
            b.setAttribute('aria-label', 'Frame ' + f); b.appendChild(el('span', null, String(f)));
            b.addEventListener('click', function () { video.pause(); video.currentTime = (f + 0.5) / 8; viewer.follow(video, mode); });
            strip.appendChild(b);
          });
          right.appendChild(el('p', 'aug-small', 'The 12 frames the model receives (click one to go there):'));
          right.appendChild(strip);
        }
      }
    }

    function choose(n) {
      var ex = list[n]; st.ex = ex; st.meta = scenes[ex.key];
      st.o = window.MarioScene.options(ex.key, st.meta, ex.order);
      Array.prototype.forEach.call(pick.children, function (b, j) { b.setAttribute('aria-pressed', String(j === n)); });
      var ld = viewer.load(st.meta, st.o);
      if (ld && ld.then) ld.then(function () { if (st.ex === ex && st.stage === 0) viewer.goAgent(st.meta.order.indexOf(ex.order[0])); });
      question(ex);
      stage(st.stage);
    }

    list.forEach(function (ex, n) {
      var b = el('button', 'aug-ex'); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      b.appendChild(el('b', null, ex.label));
      b.appendChild(el('span', 'chip src' + (ex.real ? ' real' : ''), ex.src + ' · ' + ex.order.length + ' agents'));
      b.addEventListener('click', function () { choose(n); });
      pick.appendChild(b);
    });
    TITLES.forEach(function (t, i) {
      var b = el('button', 'aug-step'); b.type = 'button'; b.setAttribute('role', 'tab');
      b.appendChild(el('span', 'n', String(i + 1))); b.appendChild(el('span', null, t));
      b.addEventListener('click', function () { stage(i); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          var j = (i + (e.key === 'ArrowRight' ? 1 : 3)) % 4; steps.children[j].focus(); stage(j);
        }
      });
      steps.appendChild(b);
    });
    choose(0);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var host = document.getElementById('aug-live'); if (!host) return;
    fetch('static/data/scenes.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (s) { if (window.MarioScene && s[EXAMPLES[0].key]) build(host, s); else throw new Error('missing'); })
      .catch(function () { host.innerHTML = '<p class="loading">The live version could not load; the paper figure is below.</p>'; });
  });
})();
