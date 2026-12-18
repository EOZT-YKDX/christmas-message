(function () {
  "use strict";

  var MAX_NAME = 30;
  var MIN_PASSWORD = 4;
  var MAX_PASSWORD = 32;
  var STEP_TOTAL = 6;

  // ---------- 工具：本地 / 线上环境判断 ----------
  function isLocalEnv() {
    var h = (location.hostname || "").toLowerCase();
    return location.protocol === "file:" ||
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "0.0.0.0";
  }

  function homeUrl() {
    return isLocalEnv() ? "./index.html" : "/";
  }

  function toast(msg) {
    var el = document.getElementById("toast");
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

  async function api(path, options) {
    const res = await fetch(path, options);
    let body = null;
    try { body = await res.json(); } catch (e) {}
    if (!body || body.ok !== true) {
      throw new Error((body && body.error) || ("请求失败（" + res.status + "）"));
    }
    return body.data;
  }

  // ---------- 树型配置：16 种圣诞树（第 2 步） ----------
  // 素材目录暂无 16 张独立树图，先复用默认树图（tree-forest.webp）+ CSS filter 区分颜色，
  // 待补齐真实素材后，将 filter 替换为各自图片路径（见《需要补充的树素材清单》）。
  var BASE_TREE_SRC = (window.CHRISTMAS && window.CHRISTMAS.treeSrc)
    ? window.CHRISTMAS.treeSrc("forest")
    : "https://fileassets.us.ci/file/christmas/trees/tree-forest.webp";

  var TREE_OPTIONS = [
    { id: "classic",     name: "经典绿", treeType: "forest",   filter: "none" },
    { id: "light-green", name: "浅绿",   treeType: "mint",     filter: "brightness(1.18) saturate(0.85)" },
    { id: "ice-blue",    name: "冰蓝",   treeType: "ice",      filter: "hue-rotate(90deg) saturate(0.85) brightness(1.12)" },
    { id: "pink",        name: "粉红",   treeType: "rose",     filter: "hue-rotate(180deg) saturate(1.05) brightness(1.1)" },
    { id: "violet",      name: "紫罗兰", treeType: "lavender", filter: "hue-rotate(145deg) saturate(1) brightness(1)" },
    { id: "midnight",    name: "午夜蓝", treeType: "midnight", filter: "hue-rotate(95deg) saturate(1) brightness(0.6)" },
    { id: "snow",        name: "雪白",   treeType: "snow",     filter: "saturate(0) brightness(1.4)" },
    { id: "rainbow",     name: "彩虹",   treeType: "rainbow",  filter: "saturate(1.9) hue-rotate(-20deg) contrast(1.08) brightness(1.05)" },
    { id: "peach",       name: "蜜桃",   treeType: "shortcake", filter: "hue-rotate(250deg) saturate(0.9) brightness(1.12)" },
    { id: "sakura",      name: "樱花",   treeType: "sakura",   filter: "hue-rotate(200deg) saturate(0.8) brightness(1.16)" },
    { id: "gold",        name: "金色",   treeType: "gold",     filter: "hue-rotate(-70deg) saturate(1.25) brightness(1.05)" },
    { id: "dark-red",    name: "暗红",   treeType: "velvet",   filter: "hue-rotate(210deg) saturate(1.25) brightness(0.68)" },
    { id: "aurora",      name: "极光",   treeType: "aurora",   filter: "hue-rotate(70deg) saturate(1.15) brightness(1.05)" },
    { id: "gray-blue",   name: "灰蓝",   treeType: "nordic",   filter: "hue-rotate(90deg) saturate(0.35) brightness(1.02)" },
    { id: "cream",       name: "奶油",   treeType: "candy",    filter: "sepia(0.3) saturate(0.55) brightness(1.28)" },
    { id: "dark-green",  name: "深绿",   treeType: "retro",    filter: "saturate(1.35) brightness(0.6)" }
  ];

  // ---------- 创建流程状态 ----------
  var state = {
    currentStep: 1,
    ownerName: "",        // 第 1 步：树名（也会作为创建者昵称提交）
    nameTaken: false,     // 第 1 步：名称是否已被占用（实时检测）
    nameChecked: false,   // 第 1 步：名称是否已完成可用性检测（检测通过前禁用下一步）
    treeStyle: "classic", // 第 2 步：树型 id（默认与首页一致的经典/默认树）
    selectedTopper: "star", // 第 3 步：树顶装饰 key
    selectedBackground: "snow-village", // 第 4 步：场景背景 key
    privacy: "public", // 第 5 步：谁能看（public=公开可见 / private=仅自己可见）
    password: "" // 第 6 步：进入密码（仅存内存，提交时交给后端哈希）
  };

  // ---------- DOM ----------
  var els = {
    back: document.getElementById("btn-back"),
    close: document.getElementById("btn-close"),
    next: document.getElementById("btn-next"),
    nextLabel: document.getElementById("btn-next-label"),
    progressBar: document.getElementById("progress-bar"),
    progressCount: document.getElementById("progress-count"),
    segments: Array.prototype.slice.call(document.querySelectorAll(".create-progress__seg")),
    steps: Array.prototype.slice.call(document.querySelectorAll(".create-step")),
    privacyPublic: document.getElementById("privacy-public"),
    privacyPrivate: document.getElementById("privacy-private"),
    nameInput: document.getElementById("owner-name"),
    nameCount: document.getElementById("owner-count"),
    nameError: document.getElementById("owner-name-error"),
    passwordInput: document.getElementById("tree-password"),
    passwordConfirm: document.getElementById("tree-password-confirm"),
    snow: document.getElementById("create-snow"),
    sceneA: document.getElementById("background-scene-a"),
    sceneB: document.getElementById("background-scene-b"),
    sceneVeil: document.getElementById("create-scene-veil")
  };

  function updateProgress() {
    els.progressCount.textContent = state.currentStep + " / " + STEP_TOTAL;
    // 进度条分段随当前步骤累积高亮：第 1~N 段点亮，直观反映前进进度
    els.segments.forEach(function (seg, i) {
      seg.classList.toggle("is-active", i < state.currentStep);
    });
    if (els.progressBar) {
      els.progressBar.setAttribute("aria-valuemax", String(STEP_TOTAL));
      els.progressBar.setAttribute("aria-valuenow", String(state.currentStep));
    }
  }

  function validPassword() {
    var p = els.passwordInput.value;
    var c = els.passwordConfirm.value;
    return p.length >= MIN_PASSWORD && p.length <= MAX_PASSWORD && p === c;
  }

  function updateNext() {
    var disabled = false;
    if (state.currentStep === 1) {
      disabled = els.nameInput.value.trim() === "" || state.nameTaken || !state.nameChecked;
    } else if (state.currentStep === STEP_TOTAL) {
      disabled = !validPassword();
    }
    els.next.disabled = disabled;

    var isFinal = state.currentStep === STEP_TOTAL;
    els.next.classList.toggle("is-final", isFinal);
    els.nextLabel.textContent = isFinal ? "创建圣诞树" : "下一步";
  }

  function showStep(n) {
    state.currentStep = n;
    els.steps.forEach(function (step) {
      var num = parseInt(step.getAttribute("data-step"), 10);
      step.hidden = (num !== n);
    });
    els.snow.hidden = (n !== 2 && n !== 3);
    if (n === 2) {
      updateTreeView();
      centerThumb();
    } else if (n === 3) {
      updateTopperView();
      centerTopperThumb();
    } else if (n === 4) {
      updateBackgroundView();
      centerBackgroundThumb();
    }
    // 第 4 步：显示全屏背景双缓冲层与遮罩，并标记 is-scene 以调整前景层级
    document.body.classList.toggle("is-scene", n === 4);
    var showScene = (n === 4);
    els.sceneA.hidden = !showScene;
    els.sceneB.hidden = !showScene;
    els.sceneVeil.hidden = !showScene;
    updateProgress();
    updateNext();
  }

  // ---------- 第 1 步：名称输入、字数统计与重名检测 ----------
  function updateCount() {
    els.nameCount.textContent = els.nameInput.value.length + " / " + MAX_NAME;
  }

  function setNameError(msg) {
    els.nameError.textContent = msg || "";
    els.nameError.hidden = !msg;
  }

  // 重名检测：输入防抖 400ms 后调用接口，后端创建时仍会兜底再查一次
  var nameCheckTimer = null;
  var nameCheckSeq = 0;

  function checkName() {
    var name = els.nameInput.value.trim();
    var seq = ++nameCheckSeq;

    if (!name) {
      state.nameTaken = false;
      state.nameChecked = false;
      setNameError("");
      updateNext();
      return;
    }

    clearTimeout(nameCheckTimer);
    nameCheckTimer = setTimeout(function () {
      api("/api/trees/check?title=" + encodeURIComponent(name))
        .then(function (data) {
          if (seq !== nameCheckSeq) return; // 忽略过期响应
          state.nameTaken = !!data.exists;
          state.nameChecked = !data.exists;
          setNameError(state.nameTaken ? "这个名字已经有人用了，换一个吧" : "");
          updateNext();
        })
        .catch(function () {
          if (seq !== nameCheckSeq) return;
          // 检测失败不阻塞用户，交给后端创建时兜底
          state.nameTaken = false;
          state.nameChecked = true;
          setNameError("");
          updateNext();
        });
    }, 400);
  }

  els.nameInput.addEventListener("input", function () {
    updateCount();
    setNameError(""); // 名称已变，旧的重名提示立即失效
    state.nameTaken = false;
    state.nameChecked = false; // 名称变化后需重新检测，通过前禁用下一步
    updateNext();
    checkName();
  });

  els.nameInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !els.next.disabled) {
      goNext();
    }
  });

  els.passwordInput.addEventListener("input", updateNext);
  els.passwordConfirm.addEventListener("input", updateNext);
  els.passwordInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      els.passwordConfirm.focus();
    }
  });
  els.passwordConfirm.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !els.next.disabled) {
      goNext();
    }
  });

  // ---------- 步骤切换 ----------
  function goNext() {
    if (els.next.disabled) return;
    if (state.currentStep === 1) {
      state.ownerName = els.nameInput.value.trim();
      showStep(2);
    } else if (state.currentStep === 2) {
      showStep(3);
    } else if (state.currentStep === 3) {
      showStep(4);
    } else if (state.currentStep === 4) {
      showStep(5);
    } else if (state.currentStep === 5) {
      showStep(6);
    } else {
      submitCreate();
    }
  }

  function goBack() {
    if (state.currentStep > 1) {
      showStep(state.currentStep - 1);
    } else {
      location.href = homeUrl();
    }
  }

  els.next.addEventListener("click", goNext);

  els.back.addEventListener("click", goBack);

  els.close.addEventListener("click", function () {
    location.href = homeUrl();
  });

  // ---------- 第 3 步：选择树顶装饰（复用圣诞树选择交互） ----------
  var TOPPER_OPTIONS = (window.CHRISTMAS && window.CHRISTMAS.TOPPERS)
    ? window.CHRISTMAS.TOPPERS
    : [];

  var topperEls = {
    prev: document.getElementById("topper-prev"),
    next: document.getElementById("topper-next"),
    treeImg: document.getElementById("topper-tree-img"),
    previewImg: document.getElementById("topper-preview-img"),
    index: document.getElementById("topper-index"),
    caption: document.getElementById("topper-caption"),
    strip: document.getElementById("topper-strip")
  };

  function getTopperIndex() {
    for (var i = 0; i < TOPPER_OPTIONS.length; i++) {
      if (TOPPER_OPTIONS[i].key === state.selectedTopper) return i;
    }
    return 0;
  }

  function renderTopperStrip() {
    var C = window.CHRISTMAS;
    topperEls.strip.innerHTML = "";
    if (!C || !TOPPER_OPTIONS.length) return;

    TOPPER_OPTIONS.forEach(function (topper) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tree-pick__thumb" + (topper.key === state.selectedTopper ? " selected" : "");
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(topper.key === state.selectedTopper));
      btn.setAttribute("aria-label", topper.name);
      btn.title = topper.name;

      var img = document.createElement("img");
      img.src = C.topperSrc(topper.key);
      img.alt = topper.name;
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;
      btn.appendChild(img);

      btn.addEventListener("click", function () {
        selectTopper(topper.key);
      });

      topperEls.strip.appendChild(btn);
    });
  }

  function updateTopperView() {
    var idx = getTopperIndex();
    var topper = TOPPER_OPTIONS[idx];
    var tree = getTreeOption(state.treeStyle);
    var C = window.CHRISTMAS;
    if (!C || !topper) return;

    // 树层：显示第 2 步选中的圣诞树
    topperEls.treeImg.src = BASE_TREE_SRC;
    topperEls.treeImg.style.filter = tree.filter;
    topperEls.treeImg.alt = tree.name;

    // 树顶层：当前选中的树顶装饰
    topperEls.previewImg.src = C.topperSrc(topper.key);
    topperEls.previewImg.alt = topper.name;

    topperEls.index.textContent = topper.name + " · " + (idx + 1) + " / " + TOPPER_OPTIONS.length;
    topperEls.caption.textContent = (state.ownerName || "我的") + "的圣诞树";

    var thumbs = Array.prototype.slice.call(topperEls.strip.querySelectorAll(".tree-pick__thumb"));
    thumbs.forEach(function (th, i) {
      var sel = TOPPER_OPTIONS[i].key === state.selectedTopper;
      th.classList.toggle("selected", sel);
      th.setAttribute("aria-checked", String(sel));
    });
  }

  function selectTopper(key) {
    state.selectedTopper = key;
    updateTopperView();
    centerTopperThumb();
  }

  topperEls.prev.addEventListener("click", function () {
    selectTopper(TOPPER_OPTIONS[(getTopperIndex() - 1 + TOPPER_OPTIONS.length) % TOPPER_OPTIONS.length].key);
  });

  topperEls.next.addEventListener("click", function () {
    selectTopper(TOPPER_OPTIONS[(getTopperIndex() + 1) % TOPPER_OPTIONS.length].key);
  });

  // ---------- 第 2 步：选择你的圣诞树 ----------
  var treeEls = {
    prev: document.getElementById("tree-prev"),
    next: document.getElementById("tree-next"),
    previewImg: document.getElementById("tree-preview-img"),
    index: document.getElementById("tree-index"),
    caption: document.getElementById("tree-caption"),
    strip: document.getElementById("tree-strip")
  };

  function getTreeIndex() {
    for (var i = 0; i < TREE_OPTIONS.length; i++) {
      if (TREE_OPTIONS[i].id === state.treeStyle) return i;
    }
    return 0;
  }

  function getTreeOption(id) {
    for (var i = 0; i < TREE_OPTIONS.length; i++) {
      if (TREE_OPTIONS[i].id === id) return TREE_OPTIONS[i];
    }
    return TREE_OPTIONS[0];
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function renderTreeStrip() {
    treeEls.strip.innerHTML = "";
    TREE_OPTIONS.forEach(function (tree) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tree-pick__thumb" + (tree.id === state.treeStyle ? " selected" : "");
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(tree.id === state.treeStyle));
      btn.setAttribute("aria-label", tree.name);
      btn.title = tree.name;

      var img = document.createElement("img");
      img.src = BASE_TREE_SRC;
      img.alt = tree.name;
      img.style.filter = tree.filter;
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;
      btn.appendChild(img);

      btn.addEventListener("click", function () {
        selectTree(tree.id);
      });

      treeEls.strip.appendChild(btn);
    });
  }

  function updateTreeView() {
    var idx = getTreeIndex();
    var tree = TREE_OPTIONS[idx];

    treeEls.previewImg.src = BASE_TREE_SRC;
    treeEls.previewImg.style.filter = tree.filter;
    treeEls.previewImg.alt = tree.name;

    treeEls.index.textContent = tree.name + " · " + (idx + 1) + " / " + TREE_OPTIONS.length;
    treeEls.caption.textContent = (state.ownerName || "我的") + "的圣诞树";

    var thumbs = Array.prototype.slice.call(treeEls.strip.querySelectorAll(".tree-pick__thumb"));
    thumbs.forEach(function (th, i) {
      var sel = TREE_OPTIONS[i].id === state.treeStyle;
      th.classList.toggle("selected", sel);
      th.setAttribute("aria-checked", String(sel));
    });
  }

  function selectTree(id) {
    state.treeStyle = id;
    updateTreeView();
    centerThumb();
  }

  function centerItem(strip, index) {
    if (!strip) return;
    var thumbs = strip.querySelectorAll(".tree-pick__thumb");
    var el = thumbs[index];
    if (!el) return;

    // 手动计算 scrollLeft，让选中缩略图保持在可视区域中间（只滚动缩略图条，不滚动整页）
    var stripCenter = strip.getBoundingClientRect().left + strip.clientWidth / 2;
    var elCenter = el.getBoundingClientRect().left + el.offsetWidth / 2;
    var target = strip.scrollLeft + (elCenter - stripCenter);

    if (prefersReducedMotion() || !strip.scrollTo) {
      strip.scrollLeft = target;
    } else {
      strip.scrollTo({ left: target, behavior: "smooth" });
    }
  }

  function centerThumb() {
    centerItem(treeEls.strip, getTreeIndex());
  }

  function centerTopperThumb() {
    centerItem(topperEls.strip, getTopperIndex());
  }

  treeEls.prev.addEventListener("click", function () {
    selectTree(TREE_OPTIONS[(getTreeIndex() - 1 + TREE_OPTIONS.length) % TREE_OPTIONS.length].id);
  });

  treeEls.next.addEventListener("click", function () {
    selectTree(TREE_OPTIONS[(getTreeIndex() + 1) % TREE_OPTIONS.length].id);
  });

  // ---------- 第 4 步：选择背景（复用圣诞树选择交互） ----------
  var BACKGROUND_OPTIONS = (window.CHRISTMAS && window.CHRISTMAS.BACKGROUNDS)
    ? window.CHRISTMAS.BACKGROUNDS
    : [];

  var backgroundEls = {
    prev: document.getElementById("background-prev"),
    next: document.getElementById("background-next"),
    layerA: document.getElementById("background-scene-a"),
    layerB: document.getElementById("background-scene-b"),
    treeImg: document.getElementById("background-tree-img"),
    topperImg: document.getElementById("background-topper-img"),
    index: document.getElementById("background-index"),
    caption: document.getElementById("background-caption"),
    strip: document.getElementById("background-strip")
  };

  function getBackgroundIndex() {
    for (var i = 0; i < BACKGROUND_OPTIONS.length; i++) {
      if (BACKGROUND_OPTIONS[i].key === state.selectedBackground) return i;
    }
    return 0;
  }

  function renderBackgroundStrip() {
    var C = window.CHRISTMAS;
    backgroundEls.strip.innerHTML = "";
    if (!C || !BACKGROUND_OPTIONS.length) return;

    BACKGROUND_OPTIONS.forEach(function (bg) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tree-pick__thumb tree-pick__thumb--scene" + (bg.key === state.selectedBackground ? " selected" : "");
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(bg.key === state.selectedBackground));
      btn.setAttribute("aria-label", bg.name);
      btn.title = bg.name;

      var img = document.createElement("img");
      img.src = C.backgroundThumbSrc(bg.key);
      img.alt = bg.name;
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;
      btn.appendChild(img);

      btn.addEventListener("click", function () {
        selectBackground(bg.key);
      });

      backgroundEls.strip.appendChild(btn);
    });
  }

  function updateBackgroundView() {
    var idx = getBackgroundIndex();
    var bg = BACKGROUND_OPTIONS[idx];
    var tree = getTreeOption(state.treeStyle);
    var topper = TOPPER_OPTIONS[getTopperIndex()];
    var C = window.CHRISTMAS;
    if (!C || !bg) return;

    // 树层：显示第 2 步选中的圣诞树
    backgroundEls.treeImg.src = BASE_TREE_SRC;
    backgroundEls.treeImg.style.filter = tree.filter;
    backgroundEls.treeImg.alt = tree.name;

    // 树顶层：第 3 步选中的树顶装饰
    backgroundEls.topperImg.src = C.topperSrc(state.selectedTopper);
    backgroundEls.topperImg.alt = topper ? topper.name : "树顶装饰";

    backgroundEls.index.textContent = bg.name + " · " + (idx + 1) + " / " + BACKGROUND_OPTIONS.length;
    backgroundEls.caption.textContent = (state.ownerName || "我的") + "的圣诞树";

    var thumbs = Array.prototype.slice.call(backgroundEls.strip.querySelectorAll(".tree-pick__thumb"));
    thumbs.forEach(function (th, i) {
      var sel = BACKGROUND_OPTIONS[i].key === state.selectedBackground;
      th.classList.toggle("selected", sel);
      th.setAttribute("aria-checked", String(sel));
    });

    // 选中态 / 副标题已即时更新，全屏背景走双缓冲交叉淡入
    switchBackground(bg.key);
  }

  // ---------- 全屏背景预加载与双缓冲切换 ----------
  // 缓存已加载 / 已解码的 Image 对象，避免每次点击重复请求
  var bgCache = {};
  // 快速连点竞态序号：异步回调仅当仍等于最新序号时才允许切换，丢弃过期回调
  var backgroundRequestId = 0;
  // 当前正在显示的背景层："a" | "b" | null
  var activeLayerName = null;

  function ensureBackground(key) {
    if (bgCache[key]) return bgCache[key];
    var C = window.CHRISTMAS;
    var entry = {
      src: C ? C.backgroundSrc(key) : "",
      img: new Image(),
      error: false,
      promise: null
    };
    entry.promise = new Promise(function (resolve) {
      entry.img.onload = function () {
        if (entry.img.decode) {
          entry.img.decode().then(resolve).catch(function () {
            entry.error = true;
            resolve();
          });
        } else {
          resolve();
        }
      };
      entry.img.onerror = function () {
        entry.error = true;
        resolve();
      };
      entry.img.src = entry.src;
    });
    bgCache[key] = entry;
    return entry;
  }

  function preloadAllBackgrounds() {
    BACKGROUND_OPTIONS.forEach(function (bg) {
      ensureBackground(bg.key);
    });
  }

  function switchBackground(key) {
    if (!window.CHRISTMAS) return;
    var entry = ensureBackground(key);
    var reqId = ++backgroundRequestId;
    var targetName = (activeLayerName === "a") ? "b" : "a";
    var targetEl = (targetName === "a") ? backgroundEls.layerA : backgroundEls.layerB;

    entry.promise.then(function () {
      if (reqId !== backgroundRequestId) return; // 过期回调：慢图覆盖已被最新点击取代，丢弃
      if (entry.error || !entry.src) return;     // 加载失败：保留当前背景 / 原始深绿背景

      targetEl.src = entry.src;
      var ready = targetEl.decode
        ? targetEl.decode().catch(function () {})
        : Promise.resolve();

      ready.then(function () {
        if (reqId !== backgroundRequestId) return;

        var prevEl = null;
        if (activeLayerName === "a") prevEl = backgroundEls.layerA;
        else if (activeLayerName === "b") prevEl = backgroundEls.layerB;

        // 新层置顶淡入，旧层压底淡出，实现平滑交叉淡入
        targetEl.style.zIndex = "1";
        targetEl.style.opacity = "1";
        if (prevEl) {
          prevEl.style.zIndex = "0";
          prevEl.style.opacity = "0";
        }
        activeLayerName = targetName;
      });
    });
  }

  function selectBackground(key) {
    state.selectedBackground = key;
    updateBackgroundView();
    centerBackgroundThumb();
  }

  function centerBackgroundThumb() {
    centerItem(backgroundEls.strip, getBackgroundIndex());
  }

  backgroundEls.prev.addEventListener("click", function () {
    selectBackground(BACKGROUND_OPTIONS[(getBackgroundIndex() - 1 + BACKGROUND_OPTIONS.length) % BACKGROUND_OPTIONS.length].key);
  });

  backgroundEls.next.addEventListener("click", function () {
    selectBackground(BACKGROUND_OPTIONS[(getBackgroundIndex() + 1) % BACKGROUND_OPTIONS.length].key);
  });

  // ---------- 第 5 步：谁能看 ----------
  function updatePrivacyView() {
    var isPublic = state.privacy === "public";
    els.privacyPublic.classList.toggle("is-selected", isPublic);
    els.privacyPublic.setAttribute("aria-checked", String(isPublic));
    els.privacyPrivate.classList.toggle("is-selected", !isPublic);
    els.privacyPrivate.setAttribute("aria-checked", String(!isPublic));
  }

  function selectPrivacy(mode) {
    state.privacy = mode;
    updatePrivacyView();
  }

  els.privacyPublic.addEventListener("click", function () {
    selectPrivacy("public");
  });

  els.privacyPrivate.addEventListener("click", function () {
    selectPrivacy("private");
  });

  // ---------- 提交创建 ----------
  function setLoading(on) {
    els.next.disabled = on;
    els.nextLabel.textContent = on ? "创建中…" : "创建圣诞树";
  }

  async function submitCreate() {
    if (!state.ownerName) {
      toast("请先填写名字");
      showStep(1);
      return;
    }
    if (!validPassword()) {
      toast("请设置密码并确认一致（4-32 位）");
      showStep(6);
      return;
    }

    state.password = els.passwordInput.value;

    setLoading(true);
    try {
      const data = await api("/api/trees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: state.ownerName,
          owner_name: state.ownerName,
          tree_type: getTreeOption(state.treeStyle).treeType,
          topper_type: state.selectedTopper,
          background_type: state.selectedBackground,
          hide_messages: state.privacy === "private",
          password: state.password
        })
      });
      // owner_token / secret_code 仅写入 localStorage，不打印、不落日志
      try {
        localStorage.setItem("owner_token:" + data.slug, data.owner_token);
        localStorage.setItem("secret_code:" + data.slug, data.secret_code);
      } catch (e) {}
      location.href = "tree.html?slug=" + encodeURIComponent(data.slug);
    } catch (err) {
      toast(err.message || "创建失败");
      setLoading(false);
    }
  }

  // ---------- 初始化 ----------
  updateCount();
  updateProgress();
  updateNext();
  renderTopperStrip();
  renderTreeStrip();
  renderBackgroundStrip();
  updateTreeView();
  updatePrivacyView();
  // 后台预加载全部全屏背景图（不阻塞交互，进入第 4 步时通常已就绪）
  preloadAllBackgrounds();
})();