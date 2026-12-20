(function () {
  const canvas = document.getElementById("snow-canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  let w = 0;
  let h = 0;
  let flakes = [];

  // 预渲染 ❄ 雪花贴图：柔和白色光晕打底 + 雪花字符，一次性绘制，帧循环 drawImage 复用
  const snowSprite = (function () {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const sc = c.getContext("2d");
    const glow = sc.createRadialGradient(32, 32, 3, 32, 32, 30);
    glow.addColorStop(0, "rgba(255,255,255,0.30)");
    glow.addColorStop(0.6, "rgba(255,255,255,0.08)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    sc.fillStyle = glow;
    sc.fillRect(0, 0, 64, 64);
    sc.textAlign = "center";
    sc.textBaseline = "middle";
    sc.font = '52px "Segoe UI Symbol", "Noto Sans SC", sans-serif';
    sc.fillStyle = "rgba(255,255,255,0.85)";
    sc.fillText("❄", 32, 32);
    return c;
  })();

  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.floor(w * DPR);
    canvas.height = Math.floor(h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function makeFlake(initial) {
    const near = Math.random() < 0.4;
    return {
      x: Math.random() * w,
      y: initial ? Math.random() * h : -20,
      near: near,
      size: near ? 25 + Math.random() * 10 : 10 + Math.random() * 8,
      speed: near ? 0.9 + Math.random() * 0.9 : 0.25 + Math.random() * 0.5,
      drift: near ? (Math.random() - 0.5) * 1.2 : (Math.random() - 0.5) * 0.5,
      sway: near ? 0.4 + Math.random() * 0.5 : 0.15 + Math.random() * 0.25,
      alpha: near ? 0.55 + Math.random() * 0.30 : 0.20 + Math.random() * 0.20,
      phase: Math.random() * Math.PI * 2
    };
  }

  function initFlakes() {
    const mobile = w < 768;
    const count = reduceMotion
      ? 26
      : Math.min(85, Math.round((w * h) / 14000 * (mobile ? 0.7 : 0.72)));
    flakes = [];
    for (let i = 0; i < count; i++) flakes.push(makeFlake(true));
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      const half = f.size / 2;
      ctx.globalAlpha = f.alpha;
      ctx.drawImage(snowSprite, f.x - half, f.y - half, f.size, f.size);
    }
    ctx.globalAlpha = 1;
  }

  function step() {
    const time = performance.now() / 1000;
    for (const f of flakes) {
      f.y += f.speed;
      f.x += f.drift + Math.sin(time + f.phase) * f.sway;
      if (f.y > h + 20) Object.assign(f, makeFlake(false));
      if (f.x > w + 20) f.x = -20;
      if (f.x < -20) f.x = w + 20;
    }
    draw();
    if (!reduceMotion) requestAnimationFrame(step);
  }

  resize();
  initFlakes();
  draw();
  if (!reduceMotion) requestAnimationFrame(step);

  window.addEventListener("resize", function () {
    resize();
    initFlakes();
    if (reduceMotion) draw();
  });
})();