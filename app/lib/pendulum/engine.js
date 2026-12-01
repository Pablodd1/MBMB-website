import {
  ACESFilmicToneMapping,
  BackSide,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';

export const DEFAULTS = {
  questions: [{ text: 'Denied claims piling?', link: '/for-providers' }],
  answer: 'We recover it.',
  answerLink: '/consultation',
  colors: {
    bg: '#060d18',
    ink: '#38bdf8',
    paper: '#ffffff',
    tile: '#0a1628',
    bg2: '#0066CC',
  },
  cordColor: '#00A8E8',
  wipe: true,
  speed: 1,
  tileScale: 1,
  letters: 'MB',
  logo: '',
  uppercase: true,
};

const norm = (qs) =>
  (qs || [])
    .map((q) =>
      typeof q === 'string'
        ? { text: q, link: '' }
        : { text: q?.text || '', link: q?.link || '' }
    )
    .filter((q) => q.text.trim().length > 0);

export function createPendulum(el, options = {}) {
  let opts = {
    ...DEFAULTS,
    ...options,
    colors: { ...DEFAULTS.colors, ...(options.colors || {}) },
  };

  const qLine = el.querySelector('.pd-q');
  const aLine = el.querySelector('.pd-a');
  const qSpan = el.querySelector('[data-q]');
  const aSpan = el.querySelector('[data-a]');
  const srEl = el.querySelector('[data-sr]');
  const cordSvg = el.querySelector('.pd-cord');
  const cordLine = cordSvg?.querySelector('line') ?? null;
  const cordPin = cordSvg?.querySelector('circle') ?? null;
  const shadowEl = el.querySelector('.pd-shadow');
  const wipeEl = el.querySelector('.pd-wipe');
  const grabEl = el.querySelector('.pd-grab');
  const hitEl = el.querySelector('.pd-hit');
  const hitSrEl = hitEl?.querySelector('[data-hit-sr]') ?? null;
  const canvas = el.querySelector('canvas.pd-gl');

  if (
    !qLine ||
    !aLine ||
    !qSpan ||
    !aSpan ||
    !cordSvg ||
    !cordLine ||
    !cordPin ||
    !shadowEl ||
    !wipeEl ||
    !grabEl ||
    !hitEl ||
    !canvas
  ) {
    return { update() {}, destroy() {} };
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let qs = [];
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    el.classList.add('pd-still');
    grabEl.setAttribute('tabindex', '-1');
    return { update() {}, destroy() {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;

  const scene = new Scene();
  const camera = new OrthographicCamera(0, 1, 0, -1, -2000, 2000);

  const envScene = new Scene();
  const envDomeGeo = new SphereGeometry(50, 32, 16);
  const envDomeMat = new MeshBasicMaterial({ side: BackSide });
  const envDome = new Mesh(envDomeGeo, envDomeMat);
  envScene.add(envDome);

  const softboxes = [];
  const addSoftbox = (w, h, pos, intensity) => {
    const geo = new PlaneGeometry(w, h);
    const mat = new MeshBasicMaterial({
      color: new Color(0xffffff).multiplyScalar(intensity),
      side: DoubleSide,
    });
    const m = new Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(0, 0, 0);
    envScene.add(m);
    softboxes.push({ geo, mat });
    return m;
  };

  addSoftbox(30, 10, [-10, 22, 16], 5);
  addSoftbox(6, 30, [24, 0, 10], 2.2);
  const bounceBox = addSoftbox(40, 14, [0, -20, 10], 1.1);

  const pmrem = new PMREMGenerator(renderer);
  let envRT = null;

  scene.add(new DirectionalLight(0xffffff, 1.2).translateX(-1).translateY(2).translateZ(3));

  const shape = new Shape();
  shape.moveTo(-0.26, -0.5);
  shape.lineTo(0.26, -0.5);
  shape.quadraticCurveTo(0.5, -0.5, 0.5, -0.26);
  shape.lineTo(0.5, 0.26);
  shape.quadraticCurveTo(0.5, 0.5, 0.26, 0.5);
  shape.lineTo(-0.26, 0.5);
  shape.quadraticCurveTo(-0.5, 0.5, -0.5, 0.26);
  shape.lineTo(-0.5, -0.26);
  shape.quadraticCurveTo(-0.5, -0.5, -0.26, -0.5);

  const tileGeo = new ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.07,
    bevelSegments: 8,
    curveSegments: 24,
  });
  tileGeo.translate(0, 0, -0.08);

  const tileMat = new MeshPhysicalMaterial({
    roughness: 0.24,
    clearcoat: 1,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.4,
  });

  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 512;
  faceCanvas.height = 512;
  const faceTex = new CanvasTexture(faceCanvas);
  faceTex.colorSpace = SRGBColorSpace;
  faceTex.anisotropy = 8;

  const faceMat = new MeshPhysicalMaterial({
    map: faceTex,
    transparent: true,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    emissive: 0xffffff,
    emissiveMap: faceTex,
    emissiveIntensity: 0.32,
  });
  const faceGeo = new PlaneGeometry(0.86, 0.86);
  const faceMesh = new Mesh(faceGeo, faceMat);
  faceMesh.position.z = 0.155;

  const bailMat = new MeshPhysicalMaterial({ roughness: 0.25, metalness: 0.72 });
  const bailGeo = new TorusGeometry(0.07, 0.022, 12, 32);
  const bailMesh = new Mesh(bailGeo, bailMat);
  bailMesh.position.set(0, 0.6, 0);

  const tileGroup = new Group();
  tileGroup.add(new Mesh(tileGeo, tileMat), faceMesh, bailMesh);
  scene.add(tileGroup);

  const eyeletLocal = new Vector3(0, 0.67, 0);

  const shiftLightness = (hex, dl) => {
    const c = new Color(hex);
    c.offsetHSL(0, 0, dl);
    return `#${c.getHexString()}`;
  };

  const lum = (hex) => {
    const c = new Color(hex);
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  };

  let logoImg = null;
  let loadedLogoSrc = '';
  let pendingImg = null;
  let alive = true;

  function drawFace() {
    if (!alive) return;
    const ctx = faceCanvas.getContext('2d');
    if (!ctx) return;
    const { bg, bg2, paper } = opts.colors;
    const accent = lum(bg) > 0.15 ? bg : lum(bg2) > 0.15 ? bg2 : paper;
    const letters = (opts.letters || '').trim().slice(0, 3);
    ctx.clearRect(0, 0, 512, 512);

    if (logoImg) {
      const w = logoImg.naturalWidth || logoImg.width || 360;
      const h = logoImg.naturalHeight || logoImg.height || 360;
      const scale = Math.min(388 / w, 388 / h);
      const dw = Math.round(w * scale);
      const dh = Math.round(h * scale);
      const dx = Math.round(256 - dw / 2);
      const dy = Math.round(256 - dh / 2);
      ctx.drawImage(logoImg, dx, dy, dw, dh);

      try {
        const imgData = ctx.getImageData(dx, dy, dw, dh);
        const px = imgData.data;
        if (px[3] >= 250 && px[0] < 10 && px[1] < 10 && px[2] < 10) {
          for (let i = 0; i < px.length; i += 4) {
            const maxCh = Math.max(px[i], px[i + 1], px[i + 2]);
            px[i + 3] = Math.min(px[i + 3], maxCh);
          }
          ctx.putImageData(imgData, dx, dy);
        }
      } catch {
        // Cross-origin fallback: retain drawn logo image
      }
    } else if (letters) {
      ctx.fillStyle = paper;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fontFam = getComputedStyle(el).getPropertyValue('--pd-font').trim() || 'sans-serif';
      const fontSizePx = letters.length > 2 ? 170 : letters.length > 1 ? 210 : 280;
      ctx.font = `900 ${fontSizePx}px ${fontFam}`;
      ctx.fillText(letters, 256, 266);
    } else {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 34;
      ctx.lineCap = 'round';
      ctx.save();
      ctx.translate(256, 256);
      ctx.rotate(-0.5);
      ctx.beginPath();
      ctx.ellipse(0, 0, 150, 78, 0, 0.35, Math.PI * 2 - 0.35);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = paper;
      ctx.beginPath();
      ctx.arc(256, 256, 54, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(370, 168, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    faceTex.needsUpdate = true;
  }

  let qIdx = 0;
  let textBox = null;

  function applyOptions() {
    const { bg, bg2, ink, paper, tile } = opts.colors;
    const cordHex = opts.cordColor || shiftLightness(tile, -0.2);
    const st = el.style;
    st.setProperty('--pd-bg', bg);
    st.setProperty('--pd-bg2', bg2);
    st.setProperty('--pd-ink', ink);
    st.setProperty('--pd-paper', paper);
    st.setProperty('--pd-tile', tile);
    st.setProperty('--pd-cord', cordHex);
    st.setProperty(
      '--pd-qink',
      Math.abs(lum(paper) - lum(bg2)) > Math.abs(lum(bg) - lum(bg2)) ? paper : bg
    );

    el.classList.toggle('pd-wipe-on', !!opts.wipe);
    el.classList.toggle('pd-upper', opts.uppercase !== false);

    qs = norm(opts.questions);
    if (!qs.length) qs = [{ text: 'Denied claims piling?', link: '/for-providers' }];
    qIdx %= qs.length;

    qSpan.textContent = qs[qIdx].text;
    aSpan.textContent = opts.answer;
    if (srEl) srEl.textContent = `${qs.map((q) => q.text).join(' ')} ${opts.answer}`;

    tileMat.color.set(tile);
    bailMat.color.set(cordHex);

    const envColor = opts.wipe && lum(bg2) > lum(bg) ? bg2 : bg;
    envDomeMat.color.set(envColor).multiplyScalar(0.38);
    bounceBox.material.color.set(envColor).multiplyScalar(1.15);

    const nextEnv = pmrem.fromScene(envScene, 0.03);
    scene.environment = nextEnv.texture;
    envRT?.dispose();
    envRT = nextEnv;

    drawFace();

    const targetLogo = opts.logo || '';
    if (targetLogo !== loadedLogoSrc) {
      loadedLogoSrc = targetLogo;
      if (pendingImg) {
        pendingImg.onload = null;
        pendingImg.onerror = null;
        pendingImg = null;
      }
      if (!targetLogo) {
        logoImg = null;
        drawFace();
      } else {
        const img = new Image();
        pendingImg = img;
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (!alive || loadedLogoSrc !== targetLogo) return;
          logoImg = img;
          drawFace();
        };
        img.onerror = () => {
          if (!alive || loadedLogoSrc !== targetLogo) return;
          logoImg = null;
          drawFace();
        };
        img.src = targetLogo;
      }
    }
    textBox = null;
  }

  let W = 1;
  let H = 1;
  let isMobile = false;
  let pivot = { x: 0, y: 0 };
  let cordLen = 0;
  let maxAngle = 0;
  let tilePx = 80;
  let shrink = 1;

  const contentRect = (node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect();
  };

  const calcTilePx = () =>
    Math.min(
      isMobile ? Math.min(0.18 * W, 76) : Math.min(Math.max(0.075 * W, 86), 132),
      0.145 * H
    ) * opts.tileScale;

  const calcPivotY = () => -H * (isMobile ? 2 : 1.1);

  function measureTextBounds() {
    const hostRect = el.getBoundingClientRect();
    const curText = qSpan.textContent;
    let l = 1e9;
    let r = -1e9;
    let t = 1e9;
    let b = -1e9;
    const expand = (rc) => {
      l = Math.min(l, rc.left - hostRect.left);
      r = Math.max(r, rc.right - hostRect.left);
      t = Math.min(t, rc.top - hostRect.top);
      b = Math.max(b, rc.bottom - hostRect.top);
    };
    for (const q of qs) {
      qSpan.textContent = q.text;
      expand(contentRect(qSpan));
    }
    qSpan.textContent = curText;
    expand(contentRect(aSpan));
    textBox = { l, r, t, b };
  }

  function solveLayout(snap) {
    tilePx = calcTilePx();
    const box = (() => {
      if (textBox) return textBox;
      shrink = 1;
      el.style.setProperty('--pd-shrink', '1');
      for (let pass = 0; pass < 6; pass++) {
        measureTextBounds();
        const tb = textBox;
        const tp = calcTilePx();
        const py = calcPivotY();
        const len = tb.b + 1.05 * tp - py;
        const neededAngle = Math.atan(
          (Math.max(W / 2 - tb.l, tb.r - W / 2) + (isMobile ? 22 : 48)) / (tb.t - py)
        );
        const safeAngle = Math.asin(
          Math.min(0.98, (W / 2 - tp * (isMobile ? 0.42 : 0.62)) / len)
        );
        const foot = el.querySelector('.pd-foot');
        const footTop = foot
          ? foot.getBoundingClientRect().top - el.getBoundingClientRect().top - 10
          : H - 10;
        const bottomNeeded = tb.b + 1.75 * tp;
        if (neededAngle <= safeAngle && bottomNeeded <= footTop) break;
        const angleRatio =
          neededAngle > safeAngle ? Math.tan(safeAngle) / Math.tan(neededAngle) : 1;
        const heightRatio =
          bottomNeeded > footTop
            ? Math.max(0.5, (footTop - 1.75 * tp - tb.t) / Math.max(1, tb.b - tb.t))
            : 1;
        shrink = Math.max(0.5, shrink * Math.max(0.6, Math.min(angleRatio, heightRatio)) * 0.99);
        el.style.setProperty('--pd-shrink', String(shrink));
        if (shrink <= 0.5) {
          measureTextBounds();
          break;
        }
      }
      return textBox;
    })();

    pivot = { x: W / 2, y: calcPivotY() };
    const targetLen = box.b + 1.05 * tilePx - pivot.y;
    let targetAngle = Math.atan(
      (Math.max(W / 2 - box.l, box.r - W / 2) + (isMobile ? 22 : 48)) / (box.t - pivot.y)
    );
    targetAngle = Math.min(
      targetAngle,
      Math.asin(Math.min(0.98, (W / 2 - tilePx * (isMobile ? 0.42 : 0.62)) / targetLen))
    );

    cordLen = snap || !cordLen ? targetLen : cordLen + (targetLen - cordLen) * 0.15;
    maxAngle = snap || !maxAngle ? targetAngle : maxAngle + (targetAngle - maxAngle) * 0.15;
  }

  function resize() {
    W = el.clientWidth || 1;
    H = el.clientHeight || 1;
    isMobile = W < 700;
    textBox = null;
    renderer.setSize(W, H, false);
    camera.left = 0;
    camera.right = W;
    camera.top = 0;
    camera.bottom = -H;
    camera.updateProjectionMatrix();
    cordSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    solveLayout(true);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(el);

  const onFontsLoaded = () => {
    textBox = null;
    drawFace();
  };
  document.fonts?.addEventListener?.('loadingdone', onFontsLoaded);

  let phase = 0.72;
  let extraAngle = 0;
  let extraVel = 0;
  let theta = 0;
  let angVel = 0;
  let drag = null;
  let dragSamples = [];

  function clipHalfPlane(dirX, dirY, flip) {
    const corners = [
      [0, 0],
      [W, 0],
      [W, H],
      [0, H],
    ];
    const out = [];
    const px = pivot.x;
    const py = pivot.y;
    const side = (x, y) => (dirX * (y - py) - dirY * (x - px)) * (flip ? -1 : 1);
    for (let i = 0; i < 4; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      const sa = side(a[0], a[1]);
      const sb = side(b[0], b[1]);
      if (sa >= 0) out.push(a);
      if ((sa >= 0) !== (sb >= 0)) {
        const t = sa / (sa - sb);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out.length
      ? `polygon(${out.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`
      : 'polygon(0 0,0 0,0 0)';
  }

  const onPointerDown = (e) => {
    drag = { theta };
    dragSamples = [];
    el.classList.add('pd-dragging');
    grabEl.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!drag) return;
    const rc = el.getBoundingClientRect();
    const x = e.clientX - rc.left;
    const y = e.clientY - rc.top;
    drag.theta = Math.atan2(x - pivot.x, y - pivot.y);
    dragSamples.push({ t: performance.now(), a: drag.theta });
    if (dragSamples.length > 6) dragSamples.shift();
  };

  const onPointerEnd = () => {
    if (!drag) return;
    const vel =
      dragSamples.length > 1
        ? (dragSamples[dragSamples.length - 1].a - dragSamples[0].a) /
          Math.max(0.016, (dragSamples[dragSamples.length - 1].t - dragSamples[0].t) / 1000)
        : 0;
    drag = null;
    el.classList.remove('pd-dragging');
    extraVel = Math.max(-6, Math.min(6, vel));
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      extraVel = Math.max(-6, extraVel - 1.8);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      extraVel = Math.min(6, extraVel + 1.8);
    }
  };

  grabEl.addEventListener('pointerdown', onPointerDown);
  grabEl.addEventListener('pointermove', onPointerMove);
  grabEl.addEventListener('pointerup', onPointerEnd);
  grabEl.addEventListener('pointercancel', onPointerEnd);
  grabEl.addEventListener('keydown', onKeyDown);

  let currentHref = '';
  let currentLabel = '';
  let currentSliderVal = 999;
  let visible = true;
  let rafId = 0;
  let lastTime = performance.now();
  let armedNextQuestion = false;

  function frame(now) {
    rafId = 0;
    if (!visible || !alive) return;

    const dt = Math.min(0.033, (now - lastTime) / 1000);
    lastTime = now;

    solveLayout(false);

    const effectiveSpeed = reducedMotion ? opts.speed * 0.78 : opts.speed;
    phase += (Math.PI * 2 * dt) / (3.4 / effectiveSpeed);
    const baseAngle = maxAngle * Math.sin(phase);

    if (drag) {
      extraAngle = drag.theta - baseAngle;
      extraVel = 0;
    } else {
      extraVel += (-7 * extraAngle - 1.1 * extraVel) * dt;
      extraAngle += extraVel * dt;
    }

    const prevTheta = theta;
    theta = Math.max(-1.2, Math.min(1.2, baseAngle + extraAngle));
    angVel = (theta - prevTheta) / Math.max(1e-4, dt);

    const tileX = pivot.x + Math.sin(theta) * cordLen;
    const tileY = pivot.y + Math.cos(theta) * cordLen;

    tileGroup.position.set(tileX, -tileY, 0);
    tileGroup.scale.setScalar(tilePx);
    tileGroup.rotation.set(0.1 + 0.03 * angVel, -0.45 * theta + 0.08 * angVel, theta);
    tileGroup.updateMatrixWorld();

    const pinWorld = eyeletLocal.clone().applyMatrix4(tileGroup.matrixWorld);
    const pinX = pinWorld.x;
    const pinY = -pinWorld.y;

    cordLine.setAttribute('x1', String(pivot.x));
    cordLine.setAttribute('y1', String(pivot.y));
    cordLine.setAttribute('x2', String(pinX));
    cordLine.setAttribute('y2', String(pinY));
    cordPin.setAttribute('cx', String(pinX));
    cordPin.setAttribute('cy', String(pinY));

    const len = Math.hypot(pinX - pivot.x, pinY - pivot.y) || 1;
    const dx = (pinX - pivot.x) / len;
    const dy = (pinY - pivot.y) / len;

    const qClip = clipHalfPlane(dx, dy, true);
    qLine.style.clipPath = qClip;
    aLine.style.clipPath = clipHalfPlane(dx, dy, false);
    wipeEl.style.clipPath = opts.wipe ? qClip : '';

    const dir = Math.sign(angVel);
    if (qs.length > 1) {
      if (theta >= 0.6 * maxAngle) {
        armedNextQuestion = true;
      } else if (armedNextQuestion && dir < 0) {
        qIdx = (qIdx + 1) % qs.length;
        qSpan.textContent = qs[qIdx].text;
        armedNextQuestion = false;
      }
    }

    // When theta < 0 (cord swung left), qClip (flip=true) occupies viewport center; when theta >= 0, aLine occupies center
    const showingQuestion = theta < 0;
    const nextHref = (showingQuestion && qs[qIdx].link) || opts.answerLink || '#';
    if (nextHref !== currentHref) {
      hitEl.setAttribute('href', nextHref);
      currentHref = nextHref;
    }
    const nextLabel = showingQuestion ? qs[qIdx].text : opts.answer;
    if (nextLabel !== currentLabel) {
      hitEl.setAttribute('aria-label', nextLabel);
      if (hitSrEl) hitSrEl.textContent = nextLabel;
      currentLabel = nextLabel;
    }

    const sliderVal = Math.max(-100, Math.min(100, Math.round((theta / 1.2) * 100)));
    if (sliderVal !== currentSliderVal) {
      grabEl.setAttribute('aria-valuenow', String(sliderVal));
      currentSliderVal = sliderVal;
    }

    shadowEl.style.width = `${1.1 * tilePx}px`;
    shadowEl.style.height = `${1.1 * tilePx}px`;
    shadowEl.style.transform = `translate(${tileX - 0.27 * tilePx}px, ${tileY - 0.13 * tilePx}px) rotate(${theta}rad)`;

    grabEl.style.width = `${1.3 * tilePx}px`;
    grabEl.style.height = `${1.3 * tilePx}px`;
    grabEl.style.transform = `translate(${tileX - 0.65 * tilePx}px, ${tileY - 0.65 * tilePx}px)`;

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(frame);
  }

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !rafId && alive) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  });

  io.observe(el);
  applyOptions();
  resize();
  el.classList.add('pd-on');
  document.fonts?.ready.then(() => {
    if (alive) {
      onFontsLoaded();
      resize();
    }
  });
  rafId = requestAnimationFrame(frame);

  return {
    update(patch = {}) {
      const resetQuestion = patch.questions !== undefined;
      opts = { ...opts, ...patch, colors: { ...opts.colors, ...(patch.colors || {}) } };
      if (resetQuestion) qIdx = 0;
      applyOptions();
      resize();
    },
    destroy() {
      alive = false;
      if (pendingImg) {
        pendingImg.onload = null;
        pendingImg.onerror = null;
        pendingImg = null;
      }
      el.classList.remove('pd-on');
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', onFontsLoaded);
      grabEl.removeEventListener('pointerdown', onPointerDown);
      grabEl.removeEventListener('pointermove', onPointerMove);
      grabEl.removeEventListener('pointerup', onPointerEnd);
      grabEl.removeEventListener('pointercancel', onPointerEnd);
      grabEl.removeEventListener('keydown', onKeyDown);
      tileGeo.dispose();
      tileMat.dispose();
      faceGeo.dispose();
      bailGeo.dispose();
      bailMat.dispose();
      faceMat.dispose();
      faceTex.dispose();
      envDomeGeo.dispose();
      envDomeMat.dispose();
      for (const sb of softboxes) {
        sb.geo.dispose();
        sb.mat.dispose();
      }
      envRT?.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
