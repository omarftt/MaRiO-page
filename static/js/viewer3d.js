/* MaRiO project page: interactive point-cloud viewer.
   Point clouds are the DUSt3R reconstructions used by the view augmentation; each agent camera was
   recovered from the pixel-aligned point map. Needs three.js r128 + OrbitControls (loaded in index.html). */
(function () {
  'use strict';

  var FPS = 8;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // point clouds are stored as raw bytes inside a PNG (3 bytes per pixel, no colour profile)
  var cache = {};
  function loadCloud(url, onProgress) {
    if (cache[url]) return cache[url];
    cache[url] = fetch(url).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      var total = +r.headers.get('Content-Length') || 0, got = 0, parts = [], rd = r.body.getReader();
      function pump() {
        return rd.read().then(function (x) {
          if (x.done) return new Blob(parts, { type: 'image/png' });
          parts.push(x.value); got += x.value.length; onProgress && onProgress(got, total); return pump();
        });
      }
      return pump();
    }).then(function (blob) {
      return createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    }).then(function (bmp) {
      var cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0);
      var px = cx.getImageData(0, 0, bmp.width, bmp.height).data, out = new Uint8Array(bmp.width * bmp.height * 3);
      for (var j = 0, k = 0; j < px.length; j += 4) { out[k++] = px[j]; out[k++] = px[j + 1]; out[k++] = px[j + 2]; }
      if (bmp.close) bmp.close();
      return out.buffer;
    });
    cache[url].catch(function () { delete cache[url]; });
    return cache[url];
  }

  function labelSprite(text, color) {
    var c = document.createElement('canvas'); c.width = 128; c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = color; g.beginPath();
    if (g.roundRect) g.roundRect(4, 8, 120, 48, 12); else g.rect(4, 8, 120, 48);
    g.fill();
    g.fillStyle = '#fff'; g.font = '600 30px "Google Sans", "Noto Sans", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 33);
    var t = new THREE.CanvasTexture(c);
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
    s.renderOrder = 10;
    return s;
  }

  // OpenCV world (x right, y down, z forward) -> three.js (y up, z back)
  function pose(c) {
    var m = new THREE.Matrix4().set(
      c.c2w[0][0], c.c2w[0][1], c.c2w[0][2], c.c2w[0][3],
      c.c2w[1][0], c.c2w[1][1], c.c2w[1][2], c.c2w[1][3],
      c.c2w[2][0], c.c2w[2][1], c.c2w[2][2], c.c2w[2][3], 0, 0, 0, 1);
    var S = new THREE.Matrix4().makeScale(1, -1, -1);
    m = new THREE.Matrix4().multiplyMatrices(S, m).multiply(S);
    var p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    m.decompose(p, q, s);
    return { p: p, q: q, f: c.f };
  }

  /* opts: { hint: bool } ; returns an API object */
  function create(host, opts) {
    opts = opts || {};
    var api = { ok: !!(window.THREE && THREE.OrbitControls) };
    var wrap = el('div', 'v3d');
    var stage = el('div', 'v3d-stage');
    var load = el('div', 'v3d-load', 'Loading 3D viewer…');
    var badge = el('div', 'v3d-badge');
    var hint = el('div', 'v3d-hint', 'Drag to orbit · right-drag to pan · scroll to zoom');
    stage.appendChild(load); stage.appendChild(badge); if (opts.hint !== false) stage.appendChild(hint);
    var bar = el('div', 'v3d-bar');
    wrap.appendChild(stage); wrap.appendChild(bar);
    host.appendChild(wrap);
    api.root = wrap; api.bar = bar;

    if (!api.ok) {
      api.load = function () {}; api.follow = function () {}; api.following = function () { return false; };
      api.goAgent = api.overview = function () {};
      load.textContent = 'The 3D viewer could not load (three.js is blocked or offline).'; bar.hidden = true; wrap.classList.add('no-gl'); return api;
    }

    var R;
    try { R = new THREE.WebGLRenderer({ antialias: true }); }
    catch (e) {
      api.ok = false; api.load = function () {}; api.follow = function () {}; api.following = function () { return false; };
      api.goAgent = api.overview = function () {};
      load.textContent = 'This browser could not start WebGL, so the 3D view is unavailable. The video and photos still work.';
      bar.hidden = true; wrap.classList.add('no-gl'); return api;
    }
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    stage.insertBefore(R.domElement, stage.firstChild);
    var scene = new THREE.Scene(); scene.background = new THREE.Color('#17212B');
    var cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.001, 1000);
    var ctl = new THREE.OrbitControls(cam, R.domElement);
    ctl.enableDamping = true; ctl.dampingFactor = 0.12; ctl.screenSpacePanning = true;
    var group = new THREE.Group(); scene.add(group);
    var st = { poses: null, hold: false, follow: null, visible: false, radius: 1, center: new THREE.Vector3(), size: 1, meta: null };

    function resize() {
      var w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
      R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    }
    new ResizeObserver(resize).observe(stage);
    new IntersectionObserver(function (es) { st.visible = es[0].isIntersecting; }).observe(stage);

    // control buttons
    function btn(label, pressed, fn) {
      var b = el('button', 'v3d-btn', label); b.type = 'button';
      if (pressed != null) b.setAttribute('aria-pressed', String(pressed));
      b.addEventListener('click', fn); bar.appendChild(b); return b;
    }
    api.agentBar = el('span', 'v3d-agents'); bar.appendChild(api.agentBar);
    var bCams = btn('Cameras', true, function () { var on = bCams.getAttribute('aria-pressed') !== 'true'; bCams.setAttribute('aria-pressed', on); if (st.camsG) st.camsG.visible = on; });
    var bPath = btn('Path', true, function () { var on = bPath.getAttribute('aria-pressed') !== 'true'; bPath.setAttribute('aria-pressed', on); if (st.path) st.path.visible = on; });
    var bTint = btn('Colour by agent', false, function () {
      var on = bTint.getAttribute('aria-pressed') !== 'true'; bTint.setAttribute('aria-pressed', on);
      if (st.geo) st.geo.setAttribute('color', new THREE.BufferAttribute(on ? st.tint : st.col, 3));
    });
    var bSpin = btn('Rotate', false, function () {
      var on = bSpin.getAttribute('aria-pressed') !== 'true'; bSpin.setAttribute('aria-pressed', on);
      ctl.autoRotate = on; ctl.autoRotateSpeed = 1.2; if (on) { api.follow(null); st.hold = false; cam.up.set(0, 1, 0); mark(-1); }
    });
    btn('Reset view', null, function () { api.follow(null); api.overview(); });
    var size = el('label', 'v3d-size'); size.appendChild(el('span', null, 'Points'));
    var rng = el('input'); rng.type = 'range'; rng.min = '0.3'; rng.max = '3'; rng.step = '0.1'; rng.value = '1';
    rng.setAttribute('aria-label', 'Point size');
    rng.addEventListener('input', function () { if (st.mat) st.mat.size = st.size * +rng.value; });
    size.appendChild(rng); bar.appendChild(size);

    ctl.addEventListener('start', function () { api.follow(null); st.hold = false; cam.up.set(0, 1, 0); mark(-1); });

    function mark(k) {
      Array.prototype.forEach.call(api.agentBar.children, function (b, j) { b.setAttribute('aria-pressed', String(j === k)); });
      if (k >= 0 && st.meta) { badge.style.display = 'block'; badge.textContent = 'Standing at ' + st.meta.labels[k] + "'s camera"; }
      else if (!st.follow) badge.style.display = 'none';
    }

    function clear() {
      group.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      });
      while (group.children.length) group.remove(group.children[0]);
    }

    function setView(p, q, f) {
      cam.position.copy(p); cam.quaternion.copy(q);
      cam.fov = f ? 2 * Math.atan(st.meta.H / 2 / f) * 180 / Math.PI : 50; cam.updateProjectionMatrix();
      var fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      var d = Math.max(st.radius * 0.2, st.center.clone().sub(p).dot(fwd));
      ctl.target.copy(p.clone().add(fwd.multiplyScalar(d)));
    }

    api.overview = function () {
      if (!st.poses) return;
      var c = new THREE.Vector3(); st.poses.forEach(function (P) { c.add(P.p); }); c.multiplyScalar(1 / st.poses.length);
      var q0 = st.poses[0].q;
      var p = c.clone().add(new THREE.Vector3(0, 0, 1).applyQuaternion(q0).multiplyScalar(st.radius * 0.95))
                       .add(new THREE.Vector3(0, 1, 0).applyQuaternion(q0).multiplyScalar(st.radius * 0.5));
      st.hold = false; cam.up.set(0, 1, 0); cam.fov = 50; cam.updateProjectionMatrix();
      cam.position.copy(p); ctl.target.copy(st.center); cam.lookAt(st.center); ctl.update(); mark(-1);
    };

    api.goAgent = function (k) {
      if (!st.poses) return; api.follow(null);
      var P = st.poses[k]; setView(P.p, P.q, P.f); st.hold = true; mark(k);
    };

    function poseAt(frame, mode) {
      var seg = mode === 'render' ? 24 : 25, n = st.poses.length - 1;
      var k = Math.min(n - 1, Math.floor(frame / seg)), t = Math.min(1, Math.max(0, (frame - k * seg) / 24));
      var A = st.poses[k], B = st.poses[k + 1];
      return { p: A.p.clone().lerp(B.p, t), q: A.q.clone().slerp(B.q, t), f: A.f + (B.f - A.f) * t, k: k };
    }

    /* follow(videoElement, 'diffusion'|'render') or follow(null) */
    api.follow = function (video, mode) {
      st.follow = video ? { v: video, mode: mode || 'diffusion' } : null;
      if (st.marker) st.marker.visible = !!video;
      if (video) { st.hold = false; badge.style.display = 'block'; }
      else { if (st.poses && st.followed) st.hold = true; badge.style.display = 'none'; }
      st.followed = !!video;
      if (api.onfollow) api.onfollow(!!video);
    };
    api.following = function () { return !!st.follow; };

    /* meta: scene from scenes.json; o: { base, labels[], colors[], textures[] } all in scene (sorted) order */
    api.load = function (meta, o) {
      var token = (st.token = {});
      api.follow(null); clear(); st.poses = null; st.meta = null;
      load.style.display = 'grid'; load.textContent = 'Loading the 3D scene…';
      api.agentBar.innerHTML = '';
      return loadCloud(o.base + '/cloud.png', function (g, t) {
        if (st.token === token) load.textContent = 'Loading the 3D scene… ' + (g / 1e6).toFixed(1) + (t ? ' of ' + (t / 1e6).toFixed(1) : '') + ' MB';
      }).then(function (buf) {
        if (st.token !== token) return;
        st.meta = { W: meta.W, H: meta.H, labels: o.labels };
        var N = meta.n, q = new Int16Array(buf, 0, N * 3), rgb = new Uint8Array(buf, N * 6, N * 3), vid = new Uint8Array(buf, N * 9, N);
        var pos = new Float32Array(N * 3), col = new Float32Array(N * 3), tint = new Float32Array(N * 3);
        var tc = o.colors.map(function (h) { return new THREE.Color(h); });
        for (var i = 0; i < N; i++) {
          var t = tc[vid[i] % tc.length];
          for (var a = 0; a < 3; a++) {
            var v = meta.lo[a] + (q[i * 3 + a] + 32767) / 65534 * (meta.hi[a] - meta.lo[a]);
            pos[i * 3 + a] = a ? -v : v;
            var cv = rgb[i * 3 + a] / 255; col[i * 3 + a] = cv;
            tint[i * 3 + a] = 0.3 * cv + 0.7 * (a === 0 ? t.r : a === 1 ? t.g : t.b);
          }
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(bTint.getAttribute('aria-pressed') === 'true' ? tint : col, 3));
        g.computeBoundingSphere();
        st.geo = g; st.col = col; st.tint = tint;
        st.radius = g.boundingSphere.radius; st.center = g.boundingSphere.center.clone(); st.size = st.radius * 0.0035;
        st.mat = new THREE.PointsMaterial({ size: st.size * +rng.value, vertexColors: true, sizeAttenuation: true });
        group.add(new THREE.Points(g, st.mat));

        st.poses = meta.cams.map(pose);
        st.camsG = new THREE.Group(); st.camsG.visible = bCams.getAttribute('aria-pressed') === 'true'; group.add(st.camsG);
        var d = st.radius * 0.13, loader = new THREE.TextureLoader();
        meta.cams.forEach(function (c, k) {
          var P = st.poses[k], w = meta.W / c.f * d, h = meta.H / c.f * d, color = new THREE.Color(o.colors[k]);
          var O = new THREE.Vector3(), cs = [[-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2]].map(function (x) { return new THREE.Vector3(x[0], x[1], -d); });
          var pts = []; cs.forEach(function (p, j) { pts.push(O, p, p, cs[(j + 1) % 4]); });
          var fr = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: color }));
          var pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: loader.load(o.textures[k]), side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
          pl.position.set(0, 0, -d);
          var lab = labelSprite(o.short[k], o.colors[k]); lab.position.set(0, h / 2 + d * 0.28, -d); lab.scale.set(d * 0.55, d * 0.275, 1);
          var grp = new THREE.Group(); grp.add(fr, pl, lab); grp.position.copy(P.p); grp.quaternion.copy(P.q); st.camsG.add(grp);
        });
        var path = [];
        for (var k = 0; k < st.poses.length - 1; k++) for (var s = 0; s <= 24; s++) path.push(st.poses[k].p.clone().lerp(st.poses[k + 1].p, s / 24));
        st.path = new THREE.Line(new THREE.BufferGeometry().setFromPoints(path), new THREE.LineDashedMaterial({ color: '#F2C14E', dashSize: st.radius * 0.02, gapSize: st.radius * 0.012 }));
        st.path.computeLineDistances(); st.path.visible = bPath.getAttribute('aria-pressed') === 'true'; group.add(st.path);
        st.marker = new THREE.Mesh(new THREE.SphereGeometry(st.radius * 0.014, 12, 8), new THREE.MeshBasicMaterial({ color: '#F2C14E' }));
        st.marker.visible = false; group.add(st.marker);

        // agent jump buttons, in the order the page names the agents
        o.order.forEach(function (k) {
          var b = el('button', 'v3d-agent', o.labels[k]); b.type = 'button'; b.style.setProperty('--c', o.colors[k]);
          b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', function () { api.goAgent(k); });
          api.agentBar.appendChild(b);
        });
        api.agentButtons = Array.prototype.slice.call(api.agentBar.children);
        load.style.display = 'none'; resize(); api.overview();
      }).catch(function () { if (st.token === token) load.textContent = 'Could not load this 3D scene.'; });
    };

    function loop() {
      requestAnimationFrame(loop);
      if (!st.visible || document.hidden) return;
      if (st.follow && st.poses) {
        var v = st.follow.v, n = st.follow.mode === 'render' ? (st.poses.length - 1) * 24 + 1 : (st.poses.length - 1) * 25;
        var f = Math.min(n - 1, v.currentTime * FPS), P = poseAt(f, st.follow.mode);
        setView(P.p, P.q, P.f); st.marker.position.copy(P.p);
        badge.textContent = 'Following the video · ' + st.meta.labels[P.k] + ' → ' + st.meta.labels[P.k + 1];
      } else if (!st.hold) ctl.update();
      R.render(scene, cam);
    }
    requestAnimationFrame(loop);
    return api;
  }

  window.MarioViewer = { create: create, FPS: FPS };
})();
