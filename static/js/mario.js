/* MaRiO project page: the example explorer, the teaser quiz, and the 3D scene for each example. */
(function () {
  'use strict';

  var LETTERS = ['A', 'B', 'C', 'D'];
  var TASK_ORDER = [
    'Distance Awareness', 'Occlusion', 'Relative Position',
    'Egocentric Motion', 'Navigation'
  ];
  // agent colours from the paper's figures; slightly lifted for the dark 3D canvas
  var AGENT_3D = ['#4F86C0', '#E39A3B', '#B95252', '#6E9F6A'];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function nCorrect(item) {
    return item.predictions.filter(function (p) { return p.correct; }).length;
  }

  function viewStrip(item) {
    var wrap = el('div', 'views n' + item.agents);
    item.images.forEach(function (im, i) {
      var fig = el('figure', 'view a' + (i + 1));
      var pic = el('picture');
      var src = el('source');
      src.srcset = 'static/images/tasks/' + im.stem + '.webp';
      src.type = 'image/webp';
      var img = el('img');
      img.src = 'static/images/tasks/' + im.stem + '.jpg';
      img.loading = 'lazy';
      img.width = im.w; img.height = im.h;
      img.alt = "Agent " + (i + 1) + "'s view of the scene";
      pic.appendChild(src); pic.appendChild(img);
      fig.appendChild(pic);
      fig.appendChild(el('figcaption', null, 'Agent ' + (i + 1)));
      wrap.appendChild(fig);
    });
    return wrap;
  }

  /* options for MarioViewer.load, with agents named as the question names them */
  function sceneOptions(key, meta, pageOrder) {
    // pageOrder[i] = image name of the page's Agent i+1; meta.order = names in scene (path) order
    var labels = [], short = [], colors = [], textures = [], order = [];
    meta.order.forEach(function (name, k) {
      var a = pageOrder.indexOf(name);
      labels[k] = 'Agent ' + (a + 1); short[k] = 'A' + (a + 1); colors[k] = AGENT_3D[a % AGENT_3D.length];
      textures[k] = 'static/media/' + key + '/agent_' + k + '.jpg';
    });
    pageOrder.forEach(function (name) { order.push(meta.order.indexOf(name)); });
    return { base: 'static/media/' + key, labels: labels, short: short, colors: colors, textures: textures, order: order };
  }
  window.MarioScene = { options: sceneOptions, colors: AGENT_3D };

  /* "Inside this scene": point cloud + ViewCrafter video for the example on screen */
  function sceneBlock(state) {
    var box = el('div', 'scene-box');
    var head = el('div', 'scene-head');
    head.appendChild(el('h3', null, 'Inside this scene'));
    var open = el('button', 'reveal scene-open', 'Open the 3D scene'); open.type = 'button';
    head.appendChild(open);
    box.appendChild(head);
    var note = el('p', 'scene-note',
      'The models never see this. It is the DUSt3R reconstruction our view augmentation builds from the same views, ' +
      'with each agent’s camera recovered and drawn in its colour. The video is the ViewCrafter output that sweeps ' +
      'between the agents; its frames are the extra context used in the augmentation experiment.');
    box.appendChild(note);
    var body = el('div', 'scene-body'); body.hidden = true; box.appendChild(body);
    var left = el('div', 'scene-3d'), right = el('div', 'scene-side');
    body.appendChild(left); body.appendChild(right);
    var viewer = null;
    var fig = el('figure', 'scene-video');
    var video = el('video'); video.muted = true; video.loop = true; video.playsInline = true; video.controls = true; video.preload = 'none';
    fig.appendChild(video);
    var cap = el('figcaption'); fig.appendChild(cap);
    right.appendChild(fig);
    var follow = el('button', 'v3d-btn follow', 'Fly the path in 3D with the video'); follow.type = 'button';
    follow.setAttribute('aria-pressed', 'false');
    right.appendChild(follow);
    var pathNote = el('p', 'scene-path'); right.appendChild(pathNote);

    var current = null;
    function show(item) {
      current = item;
      if (body.hidden) return;
      var m = state.map[String(item.id)], meta = m && state.scenes[m.scene];
      if (!meta) { left.textContent = 'No reconstruction for this example.'; return; }
      var o = sceneOptions(m.scene, meta, m.names);
      if (!viewer) {
        viewer = window.MarioViewer.create(left);
        viewer.onfollow = function (on) { follow.setAttribute('aria-pressed', String(on)); };
      }
      viewer.load(meta, o);
      video.src = o.base + '/diffusion.mp4'; video.play().catch(function () {});
      cap.textContent = 'ViewCrafter in-between views, ' + meta.n_diffusion + ' frames at 8 fps.';
      pathNote.textContent = 'Camera path: ' + meta.order.map(function (_, k) { return o.labels[k]; }).join(' → ') +
        '. The dashed line is a straight-line sketch of ViewCrafter’s smooth path.';
    }
    open.addEventListener('click', function () {
      body.hidden = !body.hidden; state.open3d = !body.hidden;
      open.textContent = body.hidden ? 'Open the 3D scene' : 'Hide the 3D scene';
      if (!body.hidden && current) show(current);
      if (body.hidden) { video.pause(); if (viewer) viewer.follow(null); }
    });
    follow.addEventListener('click', function () {
      if (!viewer) return;
      if (viewer.following()) { viewer.follow(null); return; }
      video.currentTime = 0; video.play().catch(function () {}); viewer.follow(video, 'diffusion');
    });
    if (state.open3d) { body.hidden = false; open.textContent = 'Hide the 3D scene'; }
    return { node: box, show: show };
  }

  function build(host, items, state) {
    host.innerHTML = '';
    var tabsHost = el('div', 'exp-tabs');
    var legend = el('div', 'exp-legend');
    var panel = el('div', 'exp-panel');
    tabsHost.setAttribute('aria-label', 'Choose a reasoning task');
    host.appendChild(tabsHost);
    host.appendChild(legend);
    host.appendChild(panel);

    var tasks = TASK_ORDER.filter(function (t) {
      return items.some(function (i) { return i.task === t; });
    });

    // open on the example models find hardest, so the stakes are visible first
    var hardest = items.slice().sort(function (a, b) { return nCorrect(a) - nCorrect(b); })[0];
    var sel = { task: hardest.task, agents: {} };
    sel.agents[hardest.task] = hardest.agents;

    var keyStatic = el('span', 'key');
    keyStatic.appendChild(el('span', 'dot static'));
    keyStatic.appendChild(el('span', null, 'static perception'));
    var keyComp = el('span', 'key');
    keyComp.appendChild(el('span', 'dot comp'));
    keyComp.appendChild(el('span', null, 'compositional'));
    var score = el('span', 'exp-score');
    legend.appendChild(keyStatic);
    legend.appendChild(keyComp);
    legend.appendChild(score);

    var scene = state.scenes ? sceneBlock(state) : null;
    var qPanel = el('div');
    panel.appendChild(qPanel);
    if (scene) host.appendChild(scene.node);

    function render() {
      Array.prototype.forEach.call(tabsHost.children, function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.task === sel.task));
      });

      var pool = items.filter(function (i) { return i.task === sel.task; })
                      .sort(function (a, b) { return a.agents - b.agents; });
      var want = sel.agents[sel.task] || pool[0].agents;
      var item = pool.filter(function (i) { return i.agents === want; })[0] || pool[0];

      var ok = nCorrect(item), total = item.predictions.length;
      score.textContent = ok + ' of ' + total + ' models got this right';
      score.className = 'exp-score ' + (ok === 0 ? 'none' : ok === total ? 'all' : 'some');

      qPanel.innerHTML = '';
      panel.classList.remove('revealed');

      if (pool.length > 1) {
        var bar = el('div', 'exp-bar');
        var seg = el('span', 'seg');
        pool.forEach(function (p) {
          var on = p.agents === item.agents;
          var b = el('button', on ? 'is-on' : null, p.agents + ' agents');
          b.type = 'button';
          b.setAttribute('aria-pressed', String(on));
          b.addEventListener('click', function () {
            if (on) return;
            sel.agents[sel.task] = p.agents;
            render();
          });
          seg.appendChild(b);
        });
        bar.appendChild(seg);
        var isReal = item.source !== 'Simulator';
        bar.appendChild(el('span', 'chip src' + (isReal ? ' real' : ''), item.source));
        qPanel.appendChild(bar);
      }

      qPanel.appendChild(viewStrip(item));
      qPanel.appendChild(el('p', 'q-text', item.question));

      var opts = el('div', 'opts');
      var buttons = [];
      var revealed = false;
      var btn, note, preds;
      var answerLetter = LETTERS[item.choices.indexOf(item.answer)];

      function reveal(picked) {
        if (revealed) return;
        revealed = true;
        panel.classList.add('revealed');
        buttons.forEach(function (b) {
          b.classList.add(b.dataset.choice === item.answer ? 'is-answer' : 'is-wrong');
          if (picked != null && b.dataset.choice === picked) b.classList.add('is-picked');
        });
        btn.disabled = true;
        btn.textContent = 'Answer shown';
        if (picked == null) {
          note.textContent = 'The answer is ' + answerLetter + '.';
        } else if (picked === item.answer) {
          note.innerHTML = 'You picked <b>' + answerLetter + '</b>, which is right.';
        } else {
          note.innerHTML = 'You picked <b>' + LETTERS[item.choices.indexOf(picked)] +
                           '</b>. The answer is <b>' + answerLetter + '</b>.';
        }
        preds.hidden = false;
      }

      item.choices.forEach(function (choice, i) {
        var b = el('button', 'opt');
        b.type = 'button';
        b.dataset.choice = choice;
        b.appendChild(el('span', 'letter', LETTERS[i] + ')'));
        b.appendChild(el('span', null, choice));
        b.addEventListener('click', function () { reveal(choice); });
        buttons.push(b);
        opts.appendChild(b);
      });
      qPanel.appendChild(opts);

      var row = el('div', 'reveal-row');
      btn = el('button', 'reveal', 'Reveal answer');
      btn.type = 'button';
      btn.addEventListener('click', function () { reveal(null); });
      note = el('span', 'answer-note pick-note', 'Pick an option to see how you do against the models.');
      row.appendChild(btn); row.appendChild(note);
      qPanel.appendChild(row);

      preds = el('div', 'preds');
      preds.hidden = true;
      preds.appendChild(el('h3', null, 'What the models answered'));
      item.predictions.forEach(function (p) {
        var d = el('div', 'pred ' + (p.correct ? 'ok' : 'bad'));
        d.appendChild(el('span', 'who', p.model));
        d.appendChild(el('span', 'ans', p.answer));
        d.appendChild(el('span', 'mark', p.correct ? '✓' : '✗'));
        preds.appendChild(d);
      });
      qPanel.appendChild(preds);

      if (scene) scene.show(item);
    }

    tasks.forEach(function (t) {
      var group = items.filter(function (i) { return i.task === t; })[0].group;
      var b = el('button', 'exp-tab');
      b.type = 'button';
      b.dataset.task = t;
      b.appendChild(el('span', 'dot ' + group));
      b.appendChild(el('span', null, t));
      b.addEventListener('click', function () { sel.task = t; render(); });
      tabsHost.appendChild(b);
    });

    render();
  }

  /* teaser: the options become a small quiz, answer hidden until picked */
  function teaserQuiz() {
    var list = document.querySelector('.teaser-opts');
    if (!list) return;
    var items = Array.prototype.slice.call(list.children);
    var answer = items.filter(function (li) { return li.classList.contains('is-answer'); })[0];
    list.classList.add('is-quiz');
    var note = document.querySelector('.teaser-note');
    var done = false;
    items.forEach(function (li, i) {
      li.classList.remove('is-answer');
      var sr = li.querySelector('.sr-only'); if (sr) sr.remove();
      var b = el('button', 'teaser-opt'); b.type = 'button';
      while (li.firstChild) b.appendChild(li.firstChild);
      li.appendChild(b);
      b.addEventListener('click', function () {
        if (done) return; done = true;
        items.forEach(function (x) { x.classList.add(x === answer ? 'is-answer' : 'is-wrong'); });
        li.classList.add('is-picked');
        if (note) note.innerHTML = li === answer ? 'Right. Only the three views on the left are given to the model.'
          : 'Not quite: the answer is <b>' + LETTERS[items.indexOf(answer)] + '</b>. The cutaway shows why.';
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    teaserQuiz();
    var host = document.getElementById('explorer');
    if (!host) return;
    var get = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    Promise.all([
      get('static/data/examples.json'),
      get('static/data/scenes.json').catch(function () { return null; }),
      get('static/data/example_scenes.json').catch(function () { return null; })
    ]).then(function (d) {
      build(host, d[0].items, { scenes: d[1], map: d[2] || {}, open3d: false });
    }).catch(function (e) {
      host.innerHTML = '<p class="loading">Could not load the examples.</p>';
      console.error(e);
    });
  });
})();
