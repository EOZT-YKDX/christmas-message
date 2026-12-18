(function () {
  "use strict";

  // ---------- 常量 ----------
  const CHRISTMAS = window.CHRISTMAS || null;
  // 挂件类型（20 款，与 ornaments/ 资源目录一致）
  const ORNAMENT_TYPES = CHRISTMAS
    ? CHRISTMAS.ORNAMENTS.map(function (o) { return o.key; })
    : ["star", "snowman", "snowflake", "santa", "penguin", "reindeer", "ball-red", "ball-blue"];

  // 挂件图片 / Emoji / 名称映射：由资源目录生成，并保留旧版别名的渲染兼容
  const ORNAMENT_IMG = {};
  const ORNAMENT_EMOJI = {};
  const ORNAMENT_NAME = {};
  if (CHRISTMAS) {
    CHRISTMAS.ORNAMENTS.forEach(function (o) {
      ORNAMENT_IMG[o.key] = CHRISTMAS.ornamentSrc(o.key);
      ORNAMENT_EMOJI[o.key] = o.emoji;
      ORNAMENT_NAME[o.key] = o.name;
    });
  }
  // 旧版曾以「star / ball-red / ball-blue」作为挂件类型，保留渲染兼容
  if (CHRISTMAS) {
    ORNAMENT_IMG["ball-red"] = CHRISTMAS.ornamentSrc("red-bauble");
    ORNAMENT_IMG["ball-blue"] = CHRISTMAS.ornamentSrc("blue-bauble");
    ORNAMENT_IMG["star"] = CHRISTMAS.topperSrc("star");
    ORNAMENT_EMOJI["ball-red"] = "🔴";
    ORNAMENT_EMOJI["ball-blue"] = "🔵";
    ORNAMENT_EMOJI["star"] = "⭐";
    ORNAMENT_NAME["ball-red"] = "红色球球";
    ORNAMENT_NAME["ball-blue"] = "蓝色球球";
    ORNAMENT_NAME["star"] = "星星";
  } else {
    ORNAMENT_EMOJI["star"] = "⭐"; ORNAMENT_EMOJI["snowman"] = "⛄";
    ORNAMENT_EMOJI["snowflake"] = "❄️"; ORNAMENT_EMOJI["santa"] = "🎅";
    ORNAMENT_EMOJI["penguin"] = "🐧"; ORNAMENT_EMOJI["reindeer"] = "🦌";
    ORNAMENT_EMOJI["ball-red"] = "🔴"; ORNAMENT_EMOJI["ball-blue"] = "🔵";
  }
  // 单棵树最多挂件数：超过则自动启用下一棵树
  const MAX_ORNAMENTS_PER_TREE = 12;
  // 挂件碰撞半径（512x800 画布像素），避免后挂覆盖先挂
  const ORNAMENT_RADIUS = 28;
  // 祝福墙默认只展示最新的前几条，其余折叠
  const WALL_PREVIEW_LIMIT = 5;

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const stage = $("tree-stage");
  const frame = $("tree-frame");
  const layer = $("ornament-layer");
  const selector = $("tree-selector");
  const ghost = $("ghost");
  const titleEl = $("tree-title");
  const subtitleEl = $("tree-subtitle");
  const picker = $("ornament-picker");
  const nicknameEl = $("nickname");
  const messageEl = $("message");
  const positionHint = $("position-hint");
  const submitBtn = $("btn-submit");
  const wallList = $("wall-list");
  const wallCount = $("wall-count");
  const wallToggle = $("wall-toggle");
  const composer = $("composer");
  const ownerHint = $("owner-hint");
  const btnManage = $("btn-manage");
  const ownerPanel = $("owner-panel");
  const ownerOrnList = $("owner-orn-list");
  const ownerTitleInput = $("owner-title");
  const ownerTreeType = $("owner-tree-type");
  const ownerTopperType = $("owner-topper-type");
  const ownerBgType = $("owner-bg-type");
  const ownerPrivacy = $("owner-privacy");
  const ownerSaveBtn = $("owner-save");
  const shareTitle = $("share-title");
  const shareLink = $("share-link");
  const shareText = $("share-text");
  const btnCopyLink = $("btn-copy-link");
  const btnCopyText = $("btn-copy-text");
  const btnDownloadCard = $("btn-download-card");
  const qrCode = $("qr-code");

  // ---------- 状态 ----------
  let slug = "";
  let treeData = null;
  let ornaments = [];
  let allOrnaments = [];
  let isOwner = false;
  let selectedType = "red-bauble";
  let selectedPos = null;
  let currentTreeIndex = 0;
  let submitting = false;
  let wallExpanded = false;

  // ---------- 工具 ----------
  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function toast(msg) {
    let el = $("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      el.classList.remove("show");
    }, 2000);
  }

  function ornamentEmoji(type) {
    return ORNAMENT_EMOJI[type] || "🎄";
  }

  async function api(path, options) {
    const res = await fetch(path, options);
    let body = null;
    try { body = await res.json(); } catch (e) {}
    if (!body || body.ok !== true) {
      throw new Error((body && body.error) || ("请求失败（" + res.status + "）"));
    }
    return body.data;
  }

  // 读取本地存储的所有者凭证（仅用于请求头校验，不打印、不落 URL）
  function getOwnerToken() {
    try {
      return localStorage.getItem("owner_token:" + slug) || "";
    } catch (e) {
      return "";
    }
  }

  function ownerHeaders(extra) {
    const headers = Object.assign({}, extra || {});
    const token = getOwnerToken();
    if (token) headers["X-Owner-Token"] = token;
    return headers;
  }

  // ---------- 分享与二维码 ----------
  function getShareUrl() {
    // 规范分享链接：origin + pathname + search（去掉 hash），保证带 slug
    return window.location.origin + window.location.pathname + window.location.search;
  }

  function buildShareText(url) {
    return "我种了一棵圣诞树，来帮我挂上祝福吧 🎄 " + url;
  }

  function legacyCopy(text) {
    // 兼容非 HTTPS / 无 Clipboard API：临时 textarea + execCommand 回退
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  function copyText(text) {
    // 优先 Clipboard API（HTTPS / 安全上下文），失败回退 execCommand
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  async function doCopy(text, successMsg) {
    let ok = false;
    try {
      ok = await copyText(text);
    } catch (e) {
      ok = false;
    }
    toast(ok ? successMsg : "复制失败，请长按手动复制");
  }

  function renderShare() {
    const url = getShareUrl();
    shareLink.textContent = url;
    shareLink.title = url;
    shareText.textContent = buildShareText(url);
    if (treeData) {
      shareTitle.textContent = treeData.title + " 的圣诞树，等你来挂祝福";
    }
  }

  function renderQrCode() {
    clearEl(qrCode);
    const url = getShareUrl();
    try {
      const qr = qrcode(0, "M"); // 0 = 自动选择版本，M = 中等容错
      qr.addData(url);
      qr.make();
      qrCode.innerHTML = qr.createSvgTag({
        scalable: true,
        cellSize: 4,
        margin: 4,
        alt: { text: "扫码打开圣诞树" }
      });
    } catch (e) {
      qrCode.textContent = "二维码生成失败";
    }
  }

  // ---------- 贺卡下载 ----------
  const CARD_FONT = '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", sans-serif';

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCardSnow(ctx, W, H) {
    let seed = 20241225;
    function rand() {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    }
    for (let i = 0; i < 70; i += 1) {
      const x = rand() * W;
      const y = rand() * H;
      const r = 1 + rand() * 2.6;
      ctx.fillStyle = "rgba(255,255,255," + (0.2 + rand() * 0.45).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCardStar(ctx, cx, cy, r) {
    ctx.save();
    ctx.fillStyle = "#ffd84d";
    ctx.strokeStyle = "#e0a92e";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawCardTree(ctx, cx) {
    // 树干
    ctx.fillStyle = "#6b4423";
    ctx.fillRect(cx - 20, 498, 40, 66);

    // 雪地
    ctx.fillStyle = "#eef4f0";
    ctx.beginPath();
    ctx.ellipse(cx, 572, 252, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // 三层树冠
    const layers = [
      { apexY: 318, baseY: 566, halfW: 224, color: "#1f6b39" },
      { apexY: 238, baseY: 474, halfW: 172, color: "#2a8a4a" },
      { apexY: 150, baseY: 378, halfW: 122, color: "#39a95c" }
    ];
    for (let i = 0; i < layers.length; i += 1) {
      const l = layers[i];
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.moveTo(cx, l.apexY);
      ctx.lineTo(cx - l.halfW, l.baseY);
      ctx.lineTo(cx + l.halfW, l.baseY);
      ctx.closePath();
      ctx.fill();
    }

    // 装饰球
    const orns = [
      { x: 0, y: 195, c: "#e8482f", r: 8 },
      { x: -26, y: 220, c: "#f2c94c", r: 7 },
      { x: 28, y: 206, c: "#3fa9f5", r: 7 },
      { x: -55, y: 285, c: "#f2c94c", r: 8 },
      { x: 55, y: 295, c: "#e8482f", r: 8 },
      { x: 0, y: 330, c: "#3fa9f5", r: 8 },
      { x: -90, y: 380, c: "#e8482f", r: 9 },
      { x: 90, y: 400, c: "#f2c94c", r: 9 },
      { x: 0, y: 440, c: "#3fa9f5", r: 8 },
      { x: -46, y: 480, c: "#ffffff", r: 8 },
      { x: 50, y: 470, c: "#e8482f", r: 8 },
      { x: -110, y: 520, c: "#f2c94c", r: 8 },
      { x: 110, y: 535, c: "#e8482f", r: 8 },
      { x: 0, y: 525, c: "#ffffff", r: 7 }
    ];
    for (let i = 0; i < orns.length; i += 1) {
      const o = orns[i];
      ctx.fillStyle = o.c;
      ctx.beginPath();
      ctx.arc(cx + o.x, o.y, o.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 树顶星
    drawCardStar(ctx, cx, 132, 26);
  }

  function buildShareCard() {
    const W = 640;
    const H = 920;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const url = getShareUrl();
    const title = ((treeData && treeData.title) || "圣诞树").trim() || "圣诞树";

    // 背景
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#7c1f24");
    bg.addColorStop(0.5, "#a3242a");
    bg.addColorStop(1, "#5c1418");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    drawCardSnow(ctx, W, H);

    // 顶部文字
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#f6d7a1";
    ctx.font = "600 22px " + CARD_FONT;
    ctx.fillText("🎄 Merry Christmas 🎄", W / 2, 62);

    const displayTitle = title.length > 16 ? title.slice(0, 16) + "…" : title;
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 34px " + CARD_FONT;
    ctx.fillText(displayTitle + " 的圣诞树", W / 2, 112);

    // 圣诞树
    drawCardTree(ctx, W / 2);

    // 二维码
    let qrCanvas = null;
    try {
      const qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      const count = qr.getModuleCount();
      const cell = 5;
      qrCanvas = document.createElement("canvas");
      qrCanvas.width = count * cell;
      qrCanvas.height = count * cell;
      qr.renderTo2dContext(qrCanvas.getContext("2d"), cell);
    } catch (e) {
      qrCanvas = null;
    }

    // 底部白色卡片
    const cardX = 110;
    const cardY = 640;
    const cardW = 420;
    const cardH = 256;
    ctx.fillStyle = "#ffffff";
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 20);
    ctx.fill();

    const qrDraw = 148;
    const qrX = (W - qrDraw) / 2;
    const qrY = cardY + 24;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(qrX - 8, qrY - 8, qrDraw + 16, qrDraw + 16);
    if (qrCanvas) {
      ctx.drawImage(qrCanvas, qrX, qrY, qrDraw, qrDraw);
    }

    ctx.fillStyle = "#c74449";
    ctx.font = "700 22px " + CARD_FONT;
    ctx.fillText("长按识别二维码，来挂祝福", W / 2, qrY + qrDraw + 38);

    ctx.fillStyle = "#9a9a9a";
    ctx.font = "400 15px " + CARD_FONT;
    const shortUrl = url.length > 46 ? url.slice(0, 46) + "…" : url;
    ctx.fillText(shortUrl, W / 2, qrY + qrDraw + 68);

    return canvas;
  }

  function downloadCard() {
    let canvas;
    try {
      canvas = buildShareCard();
    } catch (e) {
      toast("贺卡生成失败，请重试");
      return;
    }
    const name = (((treeData && treeData.title) || "圣诞树").trim() || "圣诞树") + "的圣诞贺卡";
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        if (!blob) {
          toast("贺卡生成失败，请重试");
          return;
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name + ".png";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () {
          URL.revokeObjectURL(a.href);
        }, 1500);
        toast("贺卡已下载");
      }, "image/png");
    } else {
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = name + ".png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast("贺卡已下载");
    }
  }

  // ---------- 挂件视觉（图片直链 + Emoji 兜底） ----------
  function fillOrnamentVisual(container, type) {
    const img = document.createElement("img");
    img.className = "ornament-img";
    img.alt = "";
    img.decoding = "async";
    img.loading = "lazy";
    img.src = ORNAMENT_IMG[type] || "";
    const fb = document.createElement("span");
    fb.className = "ornament-fallback";
    fb.textContent = ornamentEmoji(type);
    img.addEventListener("error", function () {
      img.style.display = "none";
      fb.classList.add("show");
    });
    container.appendChild(img);
    container.appendChild(fb);
  }

  function buildOrnament(type) {
    const wrap = document.createElement("div");
    wrap.className = "ornament";
    fillOrnamentVisual(wrap, type);
    return wrap;
  }

  function placeOrnament(el, x, y) {
    el.style.left = x + "%";
    el.style.top = y + "%";
  }

  // ---------- 位置（收敛到树冠三角形内，保证不超出边界） ----------
  function clampToTree(xPct, yPct) {
    const xc = xPct * 5.12; // 换算到 512 宽画布
    const yc = yPct * 8.0;  // 换算到 800 高画布
    const topY = 100, bottomY = 620, centerX = 256, halfBottom = 200;
    const y = Math.min(bottomY, Math.max(topY, yc));
    const t = (y - topY) / (bottomY - topY); // 顶窄底宽
    const half = halfBottom * t;
    const x = Math.min(centerX + half, Math.max(centerX - half, xc));
    return { x: Math.round(x / 5.12), y: Math.round(y / 8.0) };
  }

  // 画布像素 <-> 百分比（树框 512x800）
  function imgX(pct) { return pct * 5.12; }
  function imgY(pct) { return pct * 8.0; }
  function pctX(px) { return px / 5.12; }
  function pctY(px) { return px / 8.0; }

  function overlaps(a, b) {
    const dx = imgX(a.x) - imgX(b.x);
    const dy = imgY(a.y) - imgY(b.y);
    const min = ORNAMENT_RADIUS * 2;
    return (dx * dx + dy * dy) < (min * min);
  }

  function anyOverlap(pos, list) {
    return list.some(function (o) { return overlaps(pos, o); });
  }

  // 在当前树内寻找一个不遮挡已挂挂件的位置（优先原位置，其次向外螺旋搜索）
  function findFreePosition(xPct, yPct) {
    const pos = clampToTree(xPct, yPct);
    const current = treeOrnaments().map(function (o) { return { x: o.x_percent, y: o.y_percent }; });
    if (!anyOverlap(pos, current)) return pos;
    const step = ORNAMENT_RADIUS;
    const maxR = ORNAMENT_RADIUS * 4;
    for (let r = step; r <= maxR; r += step) {
      for (let ang = 0; ang < 360; ang += 20) {
        const a = ang * Math.PI / 180;
        const nx = pos.x + pctX(Math.cos(a) * r);
        const ny = pos.y + pctY(Math.sin(a) * r);
        const cand = clampToTree(nx, ny);
        if (!anyOverlap(cand, current)) return cand;
      }
    }
    return pos;
  }

  function selectPosition(x, y) {
    selectedPos = { x: x, y: y };
    positionHint.textContent = "已选择挂放点，填写祝福后点「挂上祝福」";
    showGhost(x, y);
  }

  function showGhost(x, y) {
    clearEl(ghost);
    fillOrnamentVisual(ghost, selectedType);
    placeOrnament(ghost, x, y);
    ghost.classList.add("show");
  }

  // ---------- 多棵树 ----------
  function treeCount() {
    return Math.max(1, Math.ceil(ornaments.length / MAX_ORNAMENTS_PER_TREE));
  }

  // 当前这棵树上的挂件（按加入顺序均匀分配到各棵树）
  function treeOrnaments() {
    const start = currentTreeIndex * MAX_ORNAMENTS_PER_TREE;
    return ornaments.slice(start, start + MAX_ORNAMENTS_PER_TREE);
  }

  function renderTreeSelector() {
    clearEl(selector);
    const count = treeCount();
    for (let i = 0; i < count; i++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tree-tab" + (i === currentTreeIndex ? " active" : "");
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", i === currentTreeIndex ? "true" : "false");
      b.textContent = "第 " + (i + 1) + " 棵";
      b.addEventListener("click", function () { switchTree(i); });
      selector.appendChild(b);
    }
  }

  function clearSelection() {
    selectedPos = null;
    ghost.classList.remove("show");
    clearEl(ghost);
    positionHint.textContent = "点击圣诞树上的位置，挂上你的祝福";
  }

  function switchTree(i) {
    if (i === currentTreeIndex) return;
    currentTreeIndex = i;
    clearSelection();
    renderTreeSelector();
    renderCurrentTree();
  }

  // ---------- 渲染 ----------
  function renderCurrentTree() {
    clearEl(layer);
    treeOrnaments().forEach(function (o) {
      const el = buildOrnament(o.ornament_type);
      placeOrnament(el, o.x_percent, o.y_percent);
      el.title = o.nickname + "：" + o.message;
      layer.appendChild(el);
    });
  }

  function renderWall() {
    wallCount.textContent = "祝福墙 · " + ornaments.length + " 条祝福";
    clearEl(wallList);
    if (ornaments.length === 0) {
      wallToggle.hidden = true;
      const empty = document.createElement("li");
      empty.className = "wall-empty";
      empty.textContent = "还没有装饰，来挂上第一个吧～";
      wallList.appendChild(empty);
      return;
    }

    // 按时间倒序：最新挂的排在最前（id 递增即时间先后）
    const sorted = ornaments.slice().sort(function (a, b) {
      return (b.id || 0) - (a.id || 0);
    });
    const showAll = wallExpanded || sorted.length <= WALL_PREVIEW_LIMIT;
    const list = showAll ? sorted : sorted.slice(0, WALL_PREVIEW_LIMIT);

    list.forEach(function (o) {
      const li = document.createElement("li");
      li.className = "wall-item";

      const icon = document.createElement("span");
      icon.className = "wall-icon";
      const src = ORNAMENT_IMG[o.ornament_type];
      if (src) {
        const img = document.createElement("img");
        img.className = "wall-icon-img";
        img.src = src;
        img.alt = "";
        img.loading = "lazy";
        img.decoding = "async";
        img.addEventListener("error", function () {
          img.remove();
          icon.textContent = ornamentEmoji(o.ornament_type);
        });
        icon.appendChild(img);
      } else {
        icon.textContent = ornamentEmoji(o.ornament_type);
      }

      const name = document.createElement("span");
      name.className = "wall-name";
      name.textContent = o.nickname;

      li.appendChild(icon);
      li.appendChild(name);
      wallList.appendChild(li);
    });

    // 超过预览上限时，下方显示下拉图标按键用于查看全部
    if (sorted.length > WALL_PREVIEW_LIMIT) {
      wallToggle.hidden = false;
      wallToggle.textContent = "";
      wallToggle.setAttribute("aria-label", wallExpanded ? "收起全部" : "展开全部");
      wallToggle.setAttribute("aria-expanded", wallExpanded ? "true" : "false");
      const icon = document.createElement("span");
      icon.className = "icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = wallExpanded ? "expand_less" : "expand_more";
      wallToggle.appendChild(icon);
    } else {
      wallToggle.hidden = true;
    }
  }

  // ---------- 挂件类型选择器 ----------
  function initPicker() {
    ORNAMENT_TYPES.forEach(function (type) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ornament-chip";
      b.dataset.type = type;
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", "false");
      b.setAttribute("aria-label", "选择挂件：" + (ORNAMENT_NAME[type] || type));
      b.title = ORNAMENT_NAME[type] || type;

      const img = document.createElement("img");
      img.src = ORNAMENT_IMG[type] || "";
      img.alt = ORNAMENT_NAME[type] || type;
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;
      img.addEventListener("error", function () {
        b.textContent = ornamentEmoji(type); // 图片加载失败回退 Emoji
      });
      b.appendChild(img);

      b.addEventListener("click", function () {
        selectedType = type;
        highlightPicker();
        if (selectedPos) showGhost(selectedPos.x, selectedPos.y);
      });
      picker.appendChild(b);
    });
    highlightPicker();
  }

  function highlightPicker() {
    Array.from(picker.children).forEach(function (c) {
      const on = c.dataset.type === selectedType;
      c.classList.toggle("selected", on);
      c.setAttribute("aria-checked", on ? "true" : "false");
    });
  }

  // ---------- 树型 / 树顶饰 / 背景 ----------
  function applyTreeVisual(treeType, topperType, backgroundType) {
    if (!CHRISTMAS) return;
    $("tree-img").src = CHRISTMAS.treeSrc(treeType || "forest");
    $("tree-topper").src = CHRISTMAS.topperSrc(topperType || "star");

    const scene = $("tree-scene");
    if (backgroundType && CHRISTMAS.backgroundSrc) {
      scene.src = CHRISTMAS.backgroundSrc(backgroundType);
      scene.hidden = false;
    } else {
      scene.hidden = true;
      scene.removeAttribute("src");
    }
  }

  // ---------- 数据加载 ----------
  async function loadTree() {
    const data = await api("/api/trees/" + encodeURIComponent(slug), { headers: ownerHeaders() });
    treeData = data;
    isOwner = data.is_owner === true;
    allOrnaments = data.ornaments || [];
    // 树上与祝福墙仅展示可见挂件；隐藏挂件只在所有者管理面板出现
    ornaments = allOrnaments.filter(function (o) { return o.status !== "hidden"; });
    titleEl.textContent = data.title + " 的圣诞树";
    document.title = data.title + " 的圣诞树 · 圣诞树留言";
    applyTreeVisual(data.tree_type, data.topper_type, data.background_type);
    renderCurrentTree();
    renderTreeSelector();
    renderWall();
    applyOwnerMode();
    renderShare();
  }

  // ---------- 提交 ----------
  function setSubmitting(on) {
    submitting = on;
    submitBtn.disabled = on;
    submitBtn.textContent = on ? "挂上中…" : "挂上祝福";
  }

  async function onSubmit() {
    if (submitting) return;
    if (isOwner) return; // 所有者不能给自己的树挂祝福
    if (!selectedPos) {
      toast("请先点击树上的位置");
      return;
    }
    const nickname = nicknameEl.value.trim();
    const message = messageEl.value.trim();
    if (!nickname) {
      toast("请填写昵称");
      nicknameEl.focus();
      return;
    }
    if (!message) {
      toast("请填写祝福语");
      messageEl.focus();
      return;
    }

    // 当前树满了就自动切到下一棵（必要时新建一棵）
    let target = currentTreeIndex;
    while (ornaments.length >= (target + 1) * MAX_ORNAMENTS_PER_TREE) target++;
    if (target !== currentTreeIndex) {
      currentTreeIndex = target;
      renderTreeSelector();
      renderCurrentTree();
    }
    // 再次确保落点不遮挡本树已挂挂件
    selectedPos = findFreePosition(selectedPos.x, selectedPos.y);

    setSubmitting(true);
    try {
      const created = await api("/api/ornaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: slug,
          nickname: nickname,
          message: message,
          ornament_type: selectedType,
          x_percent: selectedPos.x,
          y_percent: selectedPos.y
        })
      });

      // 弹出动画 + 本地追加（不整层重绘，保留动画）
      const el = buildOrnament(created.ornament_type);
      el.classList.add("pop");
      placeOrnament(el, created.x_percent, created.y_percent);
      el.title = created.nickname + "：" + created.message;
      layer.appendChild(el);

      ornaments.push(created);
      renderWall();
      renderTreeSelector();

      messageEl.value = "";
      clearSelection();
      toast("祝福已挂上 🎄");
    } catch (err) {
      toast(err.message || "提交失败");
    } finally {
      setSubmitting(false);
    }
  }

  // ---------- 所有者模式与管理面板 ----------
  function applyOwnerMode() {
    if (isOwner) {
      composer.hidden = true;
      ownerHint.hidden = false;
      btnManage.hidden = false;
      stage.style.cursor = "default";
    } else {
      composer.hidden = false;
      ownerHint.hidden = true;
      btnManage.hidden = true;
      stage.style.cursor = "";
    }
  }

  function fillSelect(selectEl, items, placeholder) {
    clearEl(selectEl);
    const ph = document.createElement("option");
    ph.value = "";
    ph.textContent = placeholder;
    selectEl.appendChild(ph);
    (items || []).forEach(function (it) {
      const opt = document.createElement("option");
      opt.value = it.key;
      opt.textContent = it.name;
      selectEl.appendChild(opt);
    });
  }

  function syncVisibleOrnaments() {
    ornaments = allOrnaments.filter(function (o) { return o.status !== "hidden"; });
    if (currentTreeIndex >= treeCount()) currentTreeIndex = treeCount() - 1;
    renderCurrentTree();
    renderTreeSelector();
    renderWall();
  }

  function renderOwnerOrnaments() {
    clearEl(ownerOrnList);
    if (!allOrnaments.length) {
      const li = document.createElement("li");
      li.className = "owner-orn-empty";
      li.textContent = "还没有祝福，分享链接等朋友来挂吧～";
      ownerOrnList.appendChild(li);
      return;
    }
    allOrnaments.forEach(function (o) {
      const li = document.createElement("li");
      li.className = "owner-orn-item";

      const info = document.createElement("div");
      info.className = "owner-orn-info";
      const name = document.createElement("strong");
      name.className = "owner-orn-name";
      name.textContent = o.nickname;
      const msg = document.createElement("span");
      msg.className = "owner-orn-msg";
      msg.textContent = o.message;
      info.appendChild(name);
      info.appendChild(msg);

      const badge = document.createElement("span");
      badge.className = "owner-orn-badge" + (o.status === "hidden" ? " is-hidden" : "");
      badge.textContent = o.status === "hidden" ? "已隐藏" : "显示中";

      const actions = document.createElement("div");
      actions.className = "owner-orn-actions";

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "owner-orn-btn";
      toggleBtn.textContent = o.status === "hidden" ? "恢复" : "隐藏";
      toggleBtn.addEventListener("click", function () { toggleOrnament(o, toggleBtn); });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "owner-orn-btn danger";
      delBtn.textContent = "删除";
      delBtn.addEventListener("click", function () { deleteOrnament(o, li); });

      actions.appendChild(toggleBtn);
      actions.appendChild(delBtn);
      li.appendChild(info);
      li.appendChild(badge);
      li.appendChild(actions);
      ownerOrnList.appendChild(li);
    });
  }

  async function toggleOrnament(o, btn) {
    const next = o.status === "hidden" ? "visible" : "hidden";
    btn.disabled = true;
    try {
      await api("/api/ornaments/" + o.id, {
        method: "PATCH",
        headers: ownerHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ status: next })
      });
      o.status = next;
      toast(next === "hidden" ? "已隐藏该祝福" : "已恢复该祝福");
      syncVisibleOrnaments();
    } catch (err) {
      toast(err.message || "操作失败");
    } finally {
      btn.disabled = false;
      renderOwnerOrnaments();
    }
  }

  async function deleteOrnament(o, li) {
    if (!window.confirm("确定删除这条祝福吗？删除后不可恢复。")) return;
    try {
      await api("/api/ornaments/" + o.id, {
        method: "DELETE",
        headers: ownerHeaders()
      });
      allOrnaments = allOrnaments.filter(function (x) { return x.id !== o.id; });
      syncVisibleOrnaments();
      renderOwnerOrnaments();
      toast("已删除");
    } catch (err) {
      toast(err.message || "删除失败");
    }
  }

  async function saveOwnerSettings() {
    const title = ownerTitleInput.value.trim();
    if (!title) {
      toast("树名不能为空");
      ownerTitleInput.focus();
      return;
    }
    ownerSaveBtn.disabled = true;
    ownerSaveBtn.textContent = "保存中…";
    try {
      const updated = await api("/api/trees/" + encodeURIComponent(slug), {
        method: "PATCH",
        headers: ownerHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          owner_token: getOwnerToken(),
          title: title,
          tree_type: ownerTreeType.value || treeData.tree_type,
          topper_type: ownerTopperType.value || treeData.topper_type,
          background_type: ownerBgType.value,
          hide_messages: ownerPrivacy.value === "1"
        })
      });
      treeData = updated;
      titleEl.textContent = updated.title + " 的圣诞树";
      document.title = updated.title + " 的圣诞树 · 圣诞树留言";
      applyTreeVisual(updated.tree_type, updated.topper_type, updated.background_type);
      toast("已保存");
    } catch (err) {
      toast(err.message || "保存失败");
    } finally {
      ownerSaveBtn.disabled = false;
      ownerSaveBtn.textContent = "保存修改";
    }
  }

  function openOwnerPanel() {
    if (!treeData) return;
    fillSelect(ownerTreeType, CHRISTMAS ? CHRISTMAS.TREES : [], "选择树型");
    fillSelect(ownerTopperType, CHRISTMAS ? CHRISTMAS.TOPPERS : [], "选择树顶饰");
    fillSelect(ownerBgType, CHRISTMAS ? CHRISTMAS.BACKGROUNDS : [], "无背景");
    ownerTitleInput.value = treeData.title || "";
    ownerTreeType.value = treeData.tree_type || "";
    ownerTopperType.value = treeData.topper_type || "";
    ownerBgType.value = treeData.background_type || "";
    ownerPrivacy.value = treeData.hide_messages ? "1" : "0";
    renderOwnerOrnaments();
    ownerPanel.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeOwnerPanel() {
    ownerPanel.hidden = true;
    document.body.style.overflow = "";
  }

  // ---------- 事件绑定与启动 ----------
  function onStageClick(e) {
    if ($("tree-page").classList.contains("is-missing")) return;
    if (isOwner) return;
    const rect = frame.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width * 100;
    const yPct = (e.clientY - rect.top) / rect.height * 100;
    const pos = findFreePosition(xPct, yPct);
    selectPosition(pos.x, pos.y);
  }

  function showError(msg) {
    titleEl.textContent = "圣诞树不存在";
    subtitleEl.textContent = msg && msg !== "圣诞树不存在" ? msg : "";
    $("composer").hidden = true;
    $("wall").hidden = true;
    $("tree-page").classList.add("is-missing");
  }

  function init() {
    slug = (new URLSearchParams(location.search).get("slug") || "").trim();
    if (!slug) {
      showError("缺少 slug，请通过首页创建或输入暗号进入");
      return;
    }
    initPicker();
    renderShare();
    renderQrCode();
    stage.addEventListener("click", onStageClick);
    submitBtn.addEventListener("click", onSubmit);
    wallToggle.addEventListener("click", function () {
      wallExpanded = !wallExpanded;
      renderWall();
    });
    btnManage.addEventListener("click", openOwnerPanel);
    $("owner-panel-close").addEventListener("click", closeOwnerPanel);
    $("owner-panel-backdrop").addEventListener("click", closeOwnerPanel);
    ownerSaveBtn.addEventListener("click", saveOwnerSettings);
    btnCopyLink.addEventListener("click", function () {
      doCopy(getShareUrl(), "链接已复制");
    });
    btnCopyText.addEventListener("click", function () {
      doCopy(buildShareText(getShareUrl()), "文案已复制");
    });
    btnDownloadCard.addEventListener("click", downloadCard);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!ownerPanel.hidden) closeOwnerPanel();
      }
    });
    loadTree().catch(function (err) {
      showError(err.message);
    });
  }

  init();
})();