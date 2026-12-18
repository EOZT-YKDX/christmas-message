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
  // 固定槽位（百分比坐标，均在树冠范围内）
  const SLOTS = [
    { x: 50, y: 22 }, { x: 40, y: 20 }, { x: 16, y: 40 }, { x: 64, y: 40 },
    { x: 27, y: 58 }, { x: 53, y: 58 }, { x: 27, y: 76 }, { x: 75, y: 76 }, { x: 50, y: 64 }
  ];

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const stage = $("tree-stage");
  const layer = $("ornament-layer");
  const slotLayer = $("slot-layer");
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

  // ---------- 状态 ----------
  let slug = "";
  let treeData = null;
  let ornaments = [];
  let selectedType = "red-bauble";
  let selectedPos = null;
  let submitting = false;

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

  // ---------- 渲染 ----------
  function renderSlots() {
    SLOTS.forEach(function (s) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "slot";
      b.setAttribute("aria-label", "挂件槽位");
      placeOrnament(b, s.x, s.y);
      b.addEventListener("click", function (ev) {
        ev.stopPropagation();
        selectPosition(s.x, s.y);
      });
      slotLayer.appendChild(b);
    });
  }

  function renderOrnaments() {
    clearEl(layer);
    ornaments.forEach(function (o) {
      const el = buildOrnament(o.ornament_type);
      placeOrnament(el, o.x_percent, o.y_percent);
      el.title = o.nickname + "：" + o.message;
      layer.appendChild(el);
    });
  }

  function renderWall() {
    wallCount.textContent = "留言墙 · " + ornaments.length + " 份祝福";
    clearEl(wallList);
    if (ornaments.length === 0) {
      const empty = document.createElement("li");
      empty.className = "wall-empty";
      empty.textContent = "还没有祝福，来挂上第一个吧～";
      wallList.appendChild(empty);
      return;
    }
    ornaments.slice().reverse().forEach(function (o) {
      const li = document.createElement("li");
      li.className = "wall-item";
      const icon = document.createElement("span");
      icon.className = "wall-icon";
      icon.textContent = ornamentEmoji(o.ornament_type);
      const body = document.createElement("div");
      body.className = "wall-body";
      const name = document.createElement("strong");
      name.className = "wall-name";
      name.textContent = o.nickname;
      const msg = document.createElement("p");
      msg.className = "wall-msg";
      msg.textContent = o.message;
      body.appendChild(name);
      body.appendChild(msg);
      li.appendChild(icon);
      li.appendChild(body);
      wallList.appendChild(li);
    });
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
    const data = await api("/api/trees/" + encodeURIComponent(slug));
    treeData = data;
    ornaments = data.ornaments || [];
    titleEl.textContent = data.title;
    document.title = data.title + " · 圣诞树留言";
    applyTreeVisual(data.tree_type, data.topper_type, data.background_type);
    renderOrnaments();
    renderWall();
  }

  // ---------- 提交 ----------
  function setSubmitting(on) {
    submitting = on;
    submitBtn.disabled = on;
    submitBtn.textContent = on ? "挂上中…" : "挂上祝福";
  }

  async function onSubmit() {
    if (submitting) return;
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

      messageEl.value = "";
      selectedPos = null;
      ghost.classList.remove("show");
      clearEl(ghost);
      positionHint.textContent = "点击树上的圆点或任意位置选择挂放点";
      toast("祝福已挂上 🎄");
    } catch (err) {
      toast(err.message || "提交失败");
    } finally {
      setSubmitting(false);
    }
  }

  // ---------- 事件绑定与启动 ----------
  function onStageClick(e) {
    if ($("tree-page").classList.contains("is-missing")) return;
    const rect = stage.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width * 100;
    const yPct = (e.clientY - rect.top) / rect.height * 100;
    const pos = clampToTree(xPct, yPct);
    selectPosition(pos.x, pos.y);
  }

  function showError(msg) {
    titleEl.textContent = "圣诞树不存在";
    subtitleEl.textContent = msg && msg !== "圣诞树不存在" ? msg : "";
    $("composer").hidden = true;
    $("wall").hidden = true;
    slotLayer.hidden = true;
    $("tree-page").classList.add("is-missing");
  }

  function init() {
    slug = (new URLSearchParams(location.search).get("slug") || "").trim();
    if (!slug) {
      showError("缺少 slug，请通过首页创建或输入暗号进入");
      return;
    }
    initPicker();
    renderSlots();
    stage.addEventListener("click", onStageClick);
    submitBtn.addEventListener("click", onSubmit);
    loadTree().catch(function (err) {
      showError(err.message);
    });
  }

  init();
})();