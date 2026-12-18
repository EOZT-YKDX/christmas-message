(function () {
  const canvas = document.getElementById("snow-canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  let w = 0;
  let h = 0;
  let flakes = [];

  function resize() {
    w = canvas.width = Math.floor(canvas.clientWidth * DPR);
    h = canvas.height = Math.floor(canvas.clientHeight * DPR);
  }

  function makeFlake(initial) {
    return {
      x: Math.random() * w,
      y: initial ? Math.random() * h : -10,
      r: (1 + Math.random() * 2.2) * DPR,
      speed: (0.3 + Math.random() * 0.7) * DPR,
      drift: (Math.random() - 0.5) * 0.4 * DPR,
      opacity: 0.35 + Math.random() * 0.5
    };
  }

  function initFlakes() {
    const count = reduceMotion
      ? 26
      : Math.min(70, Math.floor(window.innerWidth / 12));
    flakes = [];
    for (let i = 0; i < count; i++) flakes.push(makeFlake(true));
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    for (const f of flakes) {
      ctx.globalAlpha = f.opacity;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function step() {
    for (const f of flakes) {
      f.y += f.speed;
      f.x += f.drift;
      if (f.y > h + 10) Object.assign(f, makeFlake(false));
      if (f.x > w + 10) f.x = -10;
      if (f.x < -10) f.x = w + 10;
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