(() => {
  const root = document.documentElement;
  const button = document.getElementById("theme-btn");
  const canvas = button.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const system = matchMedia("(prefers-color-scheme: dark)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let preference;
  try { preference = localStorage.getItem("site-theme"); } catch {}
  if (preference !== "dark" && preference !== "light") preference = null;

  function label() {
    const zh = root.lang.startsWith("zh");
    const dark = root.dataset.theme === "dark";
    button.setAttribute("aria-label", zh ? "深色模式" : "Dark mode");
    button.title = zh ? (dark ? "切换到浅色模式" : "切换到深色模式")
                      : (dark ? "Switch to light mode" : "Switch to dark mode");
  }

  function applyTheme() {
    root.dataset.theme = preference || (system.matches ? "dark" : "light");
    button.setAttribute("aria-checked", root.dataset.theme === "dark");
    label();
    window.dispatchEvent(new Event("site-theme-change"));
  }

  window.__siteTheme = () => root.dataset.theme;
  new MutationObserver(label).observe(root, { attributeFilter: ["lang"] });
  applyTheme();

  // The track is 600 units wide. Its midpoint is (0, 0), the sun stays at +158.
  const orbit = 158;
  const tau = 2 * Math.PI;
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => x * x * (3 - 2 * x);
  const target = () => Number(root.dataset.theme === "dark");
  let position = target();
  let frame = 0;

  function disc(x, y, radius, fill) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function glow(x, y, radius, stops) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    for (const [offset, color] of stops) gradient.addColorStop(offset, color);
    disc(x, y, radius, gradient);
  }

  // The Sun sits below the Moon and the eclipse particles. Its own small
  // canvas can animate without repainting either of them.
  function createSun() {
    const layer = document.createElement("canvas");
    layer.className = "solar";
    layer.setAttribute("aria-hidden", "true");
    button.append(layer);
    const pen = layer.getContext("2d");
    const r = 119;
    const disk = new Image();
    const loops = new Image();
    let frameId = 0, last = -Infinity, visible = false;
    const halo = pen.createRadialGradient(0, 0, r - 2, 0, 0, 238);
    halo.addColorStop(0, "#ff8e12ff");
    halo.addColorStop(.048, "#ff9621b3");
    halo.addColorStop(.17, "#ffbf5159");
    halo.addColorStop(.53, "#ffbc491e");
    halo.addColorStop(1, "#ffbb4600");

    // Design coordinates are measured clockwise from the right limb.
    // Angle, width (negative mirrors the flow), height, period, time offset.
    const regions = [
      [-.52, 50, 26, 4.2, .51], [-.44, -28, 17, 3.3, .14],
      [.39, -38, 18, 4.1, .28], [1.19, 20, 11, 3.5, .72],
      [2.15, -28, 13, 3.8, .08], [3.05, 44, 22, 5.4, .33],
      [3.42, -28, 16, 3.8, .83], [4.19, 24, 12, 4.3, .71],
      [5.06, -18, 13, 3.6, .24]
    ];
    const fringe = Array.from({ length: 20 }, (_, i) => [
      i * tau / 20, i % 2 ? -63 : 63, 11 + 5 * Math.cos(i * 3.6) ** 2,
      2.1 + .9 * Math.sin(i * 3.4) ** 2, i * .618
    ]);

    // Atlas rows 0–7 are arching filaments. The remaining 8 rows contain
    // shorter, faster jets that move together along the solar limb.
    const arches = [80, 10, 144, 96, 0];
    const jets = [64, 8, 180, 48, 768];
    function prominence([angle, width, height, period, offset], seconds, atlas = arches) {
      const [frames, columns, w, h, y] = atlas;
      const phase = Math.floor(frames * ((offset + seconds / period) % 1));
      pen.save();
      pen.rotate(angle + Math.PI / 2);
      pen.scale(Math.sign(width), 1);
      pen.drawImage(loops, phase % columns * w, y + Math.floor(phase / columns) * h, w, h,
        -Math.abs(width) / 2, -r - height * .77, Math.abs(width), height);
      pen.restore();
    }

    // Brief, independent brightenings beside the spot groups and at the limb.
    function brighten(x, y, radius, phase) {
      const light = pen.createRadialGradient(x, y, 0, x, y, radius);
      light.addColorStop(0, "#fffce7");
      light.addColorStop(.24, "#ffeca36b");
      light.addColorStop(1, "#ffbd4800");
      pen.globalAlpha = .42 * (.5 + .5 * Math.sin(phase)) ** 5;
      pen.fillStyle = light;
      pen.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    }

    function draw(seconds) {
      pen.clearRect(-240, -240, 480, 480);
      pen.fillStyle = halo;
      pen.fillRect(-240, -240, 480, 480);
      if (loops.naturalWidth) {
        pen.globalAlpha = .93;
        for (const tuft of fringe) prominence(tuft, seconds, jets);
        pen.globalAlpha = .9;
        for (const region of regions) prominence(region, seconds);
        pen.globalAlpha = 1;
      }
      pen.save();
      pen.beginPath();
      pen.arc(0, 0, r, 0, tau);
      pen.clip();
      if (disk.naturalWidth) {
        // NASA/SDO (HMI and AIA), 2024-05-09. Lower half isolates the active
        // regions so only those brighten, keeping the spots and limb dark.
        // https://sdo.gsfc.nasa.gov/assets/img/browse/2024/05/09/
        const size = disk.naturalWidth;
        pen.drawImage(disk, 0, 0, size, size, -r, -r, r * 2, r * 2);
        pen.globalCompositeOperation = "screen";
        pen.globalAlpha = .26 + .09 * Math.sin(1.6 * seconds) + .05 * Math.sin(3.5 * seconds);
        pen.drawImage(disk, 0, size, size, size, -r, -r, r * 2, r * 2);
        brighten(36, 24, 19, 1.52 * seconds);
        brighten(-43, -66, 14, 1.13 * seconds + 3);
        brighten(101, -54, 17, 1.9 * seconds + 1);
        if (loops.naturalWidth) {
          pen.globalCompositeOperation = "lighter";
          pen.globalAlpha = .33;
          for (const region of regions) prominence(region, seconds);
          pen.globalAlpha = .17;
          for (const tuft of fringe) prominence(tuft, seconds, jets);
        }
      } else {
        const fill = pen.createRadialGradient(0, 0, 0, 0, 0, r);
        fill.addColorStop(0, "#fff1b4");
        fill.addColorStop(1, "#ff9522");
        pen.fillStyle = fill;
        pen.fill();
      }
      pen.restore();
    }

    function tick(now) {
      if (now - last >= 32) {
        draw(now * .001);
        last = now;
      }
      frameId = requestAnimationFrame(tick);
    }

    function sync() {
      cancelAnimationFrame(frameId);
      if (!visible || document.hidden) return;
      draw(reduced.matches ? 0 : performance.now() * .001);
      if (!reduced.matches) frameId = requestAnimationFrame(tick);
    }

    function resizeLayer() {
      const size = Math.min(1024, Math.ceil(button.offsetWidth * .8 * Math.max(3, devicePixelRatio)));
      layer.width = layer.height = size;
      pen.setTransform(size / 480, 0, 0, size / 480, size / 2, size / 2);
      pen.imageSmoothingQuality = "high";
      sync();
    }
    new ResizeObserver(resizeLayer).observe(button);
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    disk.onload = loops.onload = sync;
    disk.src = "img/solar-surface.avif";
    loops.src = "img/solar-loops.avif";
    resizeLayer();
    return opacity => {
      layer.style.opacity = opacity;
      if (visible === (opacity > 0)) return;
      visible = opacity > 0;
      sync();
    };
  }

  // NASA/GSFC Scientific Visualization Studio, CGI Moon Kit (LROC + LOLA)
  // https://science.nasa.gov/svs/cgi-moon-kit/ — each 2:1 strip contains one
  // field: reflectance, then terrain slopes east and south (128 = level).
  const radius = 125;
  const map = new Image();
  const globe = document.createElement("canvas");
  const surface = globe.getContext("2d");
  let material, pixels, lastAngle;

  function prepareMoon() {
    const diameter = Math.min(384, Math.ceil(canvas.width * radius / 900) * 2);
    const width = Math.min(map.naturalWidth, Math.max(384, diameter * 4));
    if (width) {
      globe.width = width;
      globe.height = width * 1.5;
      surface.imageSmoothingQuality = "high";
      surface.drawImage(map, 0, 0, width, globe.height);
      const data = surface.getImageData(0, 0, width, globe.height).data;
      const field = new Uint8Array(data.length / 4);
      for (let i = 0; i < field.length; i++) field[i] = data[4 * i];
      material = { width, field };
    }
    globe.width = globe.height = diameter;
    pixels = surface.createImageData(diameter, diameter);
    lastAngle = null;
  }

  // Inverse orthographic projection. The groove contacts the back of the
  // sphere, so motion to the right brings western longitudes into view.
  function renderMoon(angle) {
    if (angle === lastAngle) return;
    lastAngle = angle;
    const { width, field } = material || { width: 2 };
    const plane = width * width / 2;
    const d = globe.width;
    const out = pixels.data;
    const dusk = smooth(clamp((position - .28) / .72));
    const incidence = .16 + dusk * 1.41;
    const sunX = Math.cos(incidence), sunZ = -Math.sin(incidence);

    for (let row = 0; row < d; row++) {
      const y = (row + .5) * 2 / d - 1;
      const latitude = Math.asin(y);
      const parallel = Math.cos(latitude);
      const v = clamp(.5 + latitude / Math.PI) * (width / 2 - 1);
      const top = Math.floor(v) * width;
      const fy = v - Math.floor(v);
      for (let col = 0; col < d; col++) {
        const x = (col + .5) * 2 / d - 1;
        if (Math.abs(x) > parallel) continue;
        const z = Math.sqrt(parallel * parallel - x * x);
        const sin = x / parallel, cos = z / parallel;
        const u = (.5 + (Math.asin(sin) - angle) / tau + 1) * width;
        const left = Math.floor(u) % width;
        const right = (left + 1) % width;
        const fx = u - Math.floor(u);
        function sample(offset) {
          const a = top + offset + left, b = top + offset + right;
          return (field[a] * (1 - fx) + field[b] * fx) * (1 - fy)
            + (field[a + width] * (1 - fx) + field[b + width] * fx) * fy;
        }

        // Rotate the local relief normal into view space before lighting it.
        const albedo = field ? sample(0) / 182 : 1;
        const east = field ? (sample(plane) - 128) / 168 : 0;
        const south = field ? (sample(plane * 2) - 128) / 168 : 0;
        const nx = x + east * cos - south * y * sin;
        const ny = y + south * parallel;
        const nz = z - east * sin - south * y * cos;
        const direct = Math.sqrt(clamp((nx * sunX + nz * sunZ - .08 * ny)
          / Math.sqrt(1 + east * east + south * south)));
        const ambient = .62 + .34 * nz - .23 * ny - .08 * nx;
        const fill = albedo * ambient * (165 - 148 * dusk);
        const light = albedo * direct * (153 - 118 * dusk);
        const i = (row * d + col) * 4;
        out[i] = fill + light;
        out[i + 1] = fill * 1.01 + light * .91;
        out[i + 2] = fill * 1.055 + light * .73 + dusk * 4;
        out[i + 3] = 255;
      }
    }
    surface.putImageData(pixels, 0, 0);
  }

  function lunarDisc(x, ring) {
    renderMoon((x + orbit) / radius);
    ctx.save();
    ctx.translate(x, 0);
    ctx.globalAlpha = 1 - ring;
    glow(-7, 8, 180, [[.6, "#251a1356"], [.75, "#24180f20"], [.89, "#24180f08"], [1, "#261b1000"]]);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.clip();
    ctx.imageSmoothingQuality = "high";
    const edge = radius + 2 * radius / globe.width;
    ctx.drawImage(globe, -edge, -edge, 2 * edge, 2 * edge);
    ctx.restore();
  }

  // Only the opacity and offset of these static layers animate while idle.
  const sky = document.createElement("span");
  sky.className = "night-sky";
  sky.setAttribute("aria-hidden", "true");
  button.append(sky);

  function starLayer(anchors, seed) {
    const sheet = document.createElement("canvas");
    sheet.width = 800;
    sheet.height = 450;
    const pen = sheet.getContext("2d");
    pen.translate(400, 225);
    pen.globalCompositeOperation = "lighter";
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    function star(x, y, r, tint) {
      const spread = r * 8;
      const light = pen.createRadialGradient(x, y, 0, x, y, spread);
      light.addColorStop(0, "#ffffff");
      light.addColorStop(.048, "#f2f6ff");
      light.addColorStop(.095, tint + "a0");
      light.addColorStop(.18, tint + "3d");
      light.addColorStop(.5, tint + "0e");
      light.addColorStop(1, tint + "00");
      pen.fillStyle = light;
      pen.fillRect(x - spread, y - spread, 2 * spread, 2 * spread);
    }
    for (let i = 0; i < 115; i++) {
      // Concentrate the fainter dust along a loose diagonal across the recess.
      const x = random() * 720 - 360;
      const y = i < 66 ? random() * 400 - 200 : (random() + random() - 1) * 160 - .56 * (x + 152);
      const fade = clamp((210 - Math.abs(y)) / 85) * clamp((360 - Math.abs(x)) / 95);
      pen.globalAlpha = (.23 + random() * .64) * fade;
      star(x, y, .56 + random() ** 3 * 1.82, random() < .8 ? "#a0caff" : "#ffcab4");
    }
    pen.globalAlpha = 1;
    for (const [x, y, size, color] of anchors) star(x, y, size, color);
    sky.append(sheet);
  }
  starLayer([[-215, 58, 4.4, "#9fcaff"], [-67, -76, 2.9, "#ffe2bf"], [202, -173, 2.1, "#bebfff"]], 17);
  starLayer([[-132, -15, 3.6, "#ccd1ff"], [-240, -80, 2.2, "#fff2cf"], [24, 111, 2.6, "#aac3ff"]], 47);
  starLayer([[-41, 36, 2.7, "#a9afff"], [-165, 113, 2.2, "#ffcab4"], [-48, -174, 2.5, "#aac7ff"]], 97);

  const showSun = createSun();

  // Bake the soft heads and tapered tails once, from hot gold to cool violet.
  const colors = ["#fffce3", "#ffde93", "#ff9967", "#ff6068", "#e65c98", "#a586fd", "#a0b6ff"];
  const streaks = document.createElement("canvas");
  streaks.width = 96;
  streaks.height = colors.length * 32;
  const brush = streaks.getContext("2d");
  colors.forEach((color, i) => {
    brush.save();
    brush.translate(48, i * 32 + 16);
    brush.scale(48, 16);
    const gradient = brush.createRadialGradient(.44, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, "#fff");
    gradient.addColorStop(.18, color);
    gradient.addColorStop(.45, color + "99");
    gradient.addColorStop(1, color + "00");
    brush.fillStyle = gradient;
    brush.fillRect(-1, -1, 2, 2);
    brush.restore();
  });

  const burstDuration = 2.15;
  const sparks = Array.from({ length: 1650 }, () => {
    const angle = Math.random() * tau;
    return {
      angle: angle + .2 * Math.sin(5 * angle) + .08 * Math.sin(3 * angle),
      delay: Math.random() ** 2 * .39,
      speed: 48 + Math.random() * 925,
      spin: 1 + Math.random() * .55,
      width: 1.5 + Math.random() ** 2 * 3.5,
      heat: Math.random()
    };
  });

  function trails(time) {
    if (time <= 0 || time >= burstDuration) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const scale = canvas.width / 1800;
    for (const s of sparks) {
      const age = time - s.delay;
      if (age <= 0) continue;
      const distance = age * s.speed / (1 + .34 * age);
      const r = 116 + distance;
      if (r > 705) continue;
      const angle = s.angle - s.spin * (Math.log(1 + distance / 190) + age * 1.25);
      const c = Math.cos(angle), d = Math.sin(angle);
      const x = orbit + r * c, y = r * d;
      const length = (.033 * s.speed + 12) * clamp(age * 14) * clamp(burstDuration - age);
      const radial = 160 / r;
      const dx = (radial * c + s.spin * d) * scale;
      const dy = (radial * d - s.spin * c) * scale;
      ctx.setTransform(dx, dy, -dy, dx, (900 + x) * scale, (720 + y) * scale);
      ctx.globalAlpha = (.56 + .44 * s.heat) * clamp((705 - r) / 240) * clamp((burstDuration - time) / 1.3);
      const color = Math.floor(6 * clamp((time - .23) * .71 + .5 * s.heat - .12));
      ctx.drawImage(streaks, 0, color * 32, 96, 32, -length * .74, -s.width / 2, length, s.width);
    }
    ctx.restore();
  }

  function paint(time = burstDuration, dawn = false) {
    const night = smooth(clamp((position - (dawn ? .15 : .39)) / .6));
    const ring = smooth(clamp((position - .93) / .07));
    const flare = clamp(1 - Math.abs(time - .18) * 6) * (dawn ? .25 : 1);
    const x = (position * 2 - 1) * orbit;
    button.style.setProperty("--night", night);
    ctx.clearRect(-900, -720, 1800, 1440);
    button.style.setProperty("--starlight", night * smooth(clamp(time - 1)));
    showSun(1 - ring);
    trails(time);
    if (ring) {
      ctx.globalAlpha = ring * (.64 + .36 * clamp(burstDuration - time));
      glow(x, 0, 240, [[.526, "#fffdf7"], [.535, "#fdfbffdf"], [.56, "#fff5e75c"],
        [.62, "#efeaff21"], [.8, "#efeaff09"], [1, "#fff5ed00"]]);
      ctx.globalAlpha = 1;
    }
    lunarDisc(x, ring);
    if (flare) {
      ctx.globalAlpha = flare;
      glow(orbit + 118, 0, 188, [[0, "#fff"], [.06, "#fffdf3"], [.17, "#ffdf99bb"],
        [.36, "#ff9f5466"], [1, "#fc854600"]]);
      ctx.globalAlpha = 1;
    }
  }

  function resize() {
    canvas.width = Math.ceil(button.offsetWidth * Math.max(2, devicePixelRatio) * 3 / 5) * 5;
    canvas.height = canvas.width * .8;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(canvas.width / 1800, canvas.width / 1800);
    prepareMoon();
    paint();
  }
  resize();
  root.classList.add("theme-ready");
  new ResizeObserver(resize).observe(button);
  // Load the packed terrain asynchronously so the switch is usable immediately.
  const terrain = document.createElement("script");
  terrain.src = "img/lunar-surface.js";
  terrain.onload = () => { map.src = lunarSurfaceURL; };
  map.onload = resize;
  document.head.append(terrain);

  function settle(change) {
    cancelAnimationFrame(frame);
    const from = position;
    const to = target();
    const travel = change ? (to ? 650 : 920) : 380;
    const duration = reduced.matches ? 0 : travel * Math.sqrt(Math.abs(to - from));
    const start = performance.now();
    function step(now) {
      const elapsed = Math.max(0, now - start);
      const progress = duration ? clamp(elapsed / duration) : 1;
      position = from + (to - from) * smooth(progress);
      // Sparks radiate out at totality and spiral back in as the sun returns.
      const time = to ? (elapsed - duration * .59) / 1000 : burstDuration - elapsed / 740;
      const animating = change && !reduced.matches && (to ? time < burstDuration : time > 0);
      paint(animating ? Math.max(0, time) : burstDuration, change ? !to : !!to);
      if (progress < 1 || animating) frame = requestAnimationFrame(step);
    }
    step(start);
  }

  function choose(dark) {
    const change = dark !== target();
    if (change) {
      preference = dark ? "dark" : "light";
      try { localStorage.setItem("site-theme", preference); } catch {}
      root.style.setProperty("--sky-delay", (dark ? .19 : .32) * Math.abs(dark - position) + "s");
      applyTheme();
    }
    settle(change);
  }

  let drag = null;
  let moved = false;
  button.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    moved = false;
    drag = { id: event.pointerId, x: event.clientX, from: position };
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (!moved && Math.abs(dx) < 4) return;
    moved = true;
    cancelAnimationFrame(frame);
    position = clamp(drag.from + dx / (button.offsetWidth * 2 * orbit / 600));
    paint(burstDuration, drag.from > .5);
  });
  button.addEventListener("pointerup", event => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    if (moved) choose(Number(position >= .5));
  });
  button.addEventListener("lostpointercapture", () => {
    if (drag && moved) settle(false);
    drag = null;
  });
  button.addEventListener("click", event => {
    if (!moved || !event.detail) choose(1 - target());
  });

  system.addEventListener("change", () => {
    if (preference) return;
    applyTheme();
    settle(true);
  });
})();
