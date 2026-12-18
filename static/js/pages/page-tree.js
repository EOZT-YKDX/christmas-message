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
  const frame = $("tree-frame");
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
  const composer = $("composer");
  const ownerHint = $("owner-hint");
  const btnManage = $("btn-manage");
  const ownerPanel = $("owner-panel");
  const ownerOrnList = $("owner-orn-list");
  const ownerTitleInput = $("owner-title");
  const ownerTreeType = $("owner-tree-type");
  const ownerTopperType = $("owner-topper-type");
  const ownerBgType = $("owner-bg-type");
  const ownerSaveBtn = $("owner-save");
  const shareTitle = $("share-title");
  const shareLink = $("share-link");
  const shareText = $("share-text");
  const btnCopyLink = $("btn-copy-link");
  const btnCopyText = $("btn-copy-text");
  const qrToggle = $("btn-qr-toggle");
  const qrPanel = $("qr-panel");
  const qrClose = $("btn-qr-close");
  const qrCode = $("qr-code");

  // ---------- 状态 ----------
  let slug = "";
  let treeData = null;
  let ornaments = [];
  let allOrnaments = [];
  let isOwner = false;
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

  function toggleQr(force) {
    const open = (typeof force === "boolean") ? force : qrPanel.hidden;
    qrPanel.hidden = !open;
    qrToggle.setAttribute("aria-expanded", open ? "true" : "false");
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
    const data = await api("/api/trees/" + encodeURIComponent(slug), { headers: ownerHeaders() });
    treeData = data;
    isOwner = data.is_owner === true;
    allOrnaments = data.ornaments || [];
    // 树上与留言墙仅展示可见挂件；隐藏挂件只在所有者管理面板出现
    ornaments = allOrnaments.filter(function (o) { return o.status !== "hidden"; });
    titleEl.textContent = data.title + " 的圣诞树";
    document.title = data.title + " 的圣诞树 · 圣诞树留言";
    applyTreeVisual(data.tree_type, data.topper_type, data.background_type);
    renderOrnaments();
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
      positionHint.textContent = "点击圣诞树上的位置，挂上你的祝福";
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
      slotLayer.hidden = true;
      stage.style.cursor = "default";
    } else {
      composer.hidden = false;
      ownerHint.hidden = true;
      btnManage.hidden = true;
      slotLayer.hidden = false;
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
    renderOrnaments();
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
          background_type: ownerBgType.value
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
    renderShare();
    renderQrCode();
    stage.addEventListener("click", onStageClick);
    submitBtn.addEventListener("click", onSubmit);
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
    qrToggle.addEventListener("click", function () { toggleQr(); });
    qrClose.addEventListener("click", function () { toggleQr(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!ownerPanel.hidden) closeOwnerPanel();
        if (!qrPanel.hidden) toggleQr(false);
      }
    });
    loadTree().catch(function (err) {
      showError(err.message);
    });
  }

  init();
})();