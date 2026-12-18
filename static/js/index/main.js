(function () {
  "use strict";

  // ---------- 工具 ----------
  function toast(msg) {
    let el = document.getElementById("toast");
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

  // ---------- 弹窗 ----------
  function openModal(id) {
    const modal = document.getElementById(id);
    modal.hidden = false;
    const first = modal.querySelector("input");
    if (first) first.focus();
  }

  function closeModal(id) {
    document.getElementById(id).hidden = true;
  }

  function bindModal(id) {
    const modal = document.getElementById(id);
    modal.querySelectorAll("[data-close]").forEach(function (el) {
      el.addEventListener("click", function () {
        closeModal(id);
      });
    });
  }

  // ---------- 树型 / 树顶饰选择 ----------
  let selectedTree = "forest";
  let selectedTopper = "star";

  function renderPicker(containerId, items, srcFor, defaultKey, onChange) {
    const container = document.getElementById(containerId);
    if (!container) return;

    items.forEach(function (item) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "picker-chip" + (item.key === defaultKey ? " selected" : "");
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(item.key === defaultKey));
      btn.setAttribute("aria-label", item.name);
      btn.title = item.name;

      const img = document.createElement("img");
      img.src = srcFor(item.key);
      img.alt = item.name;
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;
      btn.appendChild(img);

      btn.addEventListener("click", function () {
        container.querySelectorAll(".picker-chip").forEach(function (c) {
          c.classList.remove("selected");
          c.setAttribute("aria-checked", "false");
        });
        btn.classList.add("selected");
        btn.setAttribute("aria-checked", "true");
        onChange(item.key);
      });

      container.appendChild(btn);
    });
  }

  function initCreatePickers() {
    const C = window.CHRISTMAS;
    if (!C) return;
    renderPicker("create-tree-picker", C.TREES, C.treeSrc, selectedTree, function (key) {
      selectedTree = key;
    });
    renderPicker("create-topper-picker", C.TOPPERS, C.topperSrc, selectedTopper, function (key) {
      selectedTopper = key;
    });
  }

  // ---------- 创建圣诞树 ----------
  function setCreateLoading(on) {
    const btn = document.getElementById("btn-create-submit");
    btn.disabled = on;
    btn.textContent = on ? "创建中…" : "创建圣诞树";
  }

  async function createTree() {
    const title = document.getElementById("create-title").value.trim();
    const owner = document.getElementById("create-owner").value.trim();
    if (!title) { toast("请填写标题"); return; }
    if (!owner) { toast("请填写昵称"); return; }

    setCreateLoading(true);
    try {
      const data = await api("/api/trees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title,
          owner_name: owner,
          tree_type: selectedTree,
          topper_type: selectedTopper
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
      setCreateLoading(false);
    }
  }

  // ---------- 进入圣诞树登录 ----------
  function setLoginLoading(on) {
    const btn = document.getElementById("btn-login-submit");
    btn.disabled = on;
    btn.textContent = on ? "进入中…" : "进入";
  }

  function showLoginError(msg) {
    const el = document.getElementById("login-error");
    el.textContent = msg || "";
    el.hidden = !msg;
  }

  async function login() {
    const title = document.getElementById("login-name").value.trim();
    const password = document.getElementById("login-password").value;
    if (!title) { showLoginError("请输入圣诞树名称"); return; }
    if (!password) { showLoginError("请输入圣诞树密码"); return; }

    showLoginError("");
    setLoginLoading(true);
    try {
      const data = await api("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title, password: password })
      });
      // 登录成功即获得创建者管理凭证：写入 owner_token，进入自己的圣诞树管理面板
      try {
        localStorage.setItem("owner_token:" + data.slug, data.owner_token);
      } catch (e) {}
      location.href = "tree.html?slug=" + encodeURIComponent(data.slug);
    } catch (err) {
      showLoginError(err.message || "登录失败");
      setLoginLoading(false);
    }
  }

  // ---------- 工具：随机打乱 ----------
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function clampNum(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // ---------- 首页圣诞树挂件：每次随机、均匀分层、严格不重叠 ----------
  function decorateTree() {
    const layer = document.getElementById("ornament-layer");
    if (!layer) return;

    layer.innerHTML = ""; // 清空旧挂件，避免叠加重复

    // 挂件素材：从 20 款 ornaments 资源中每次随机取 12 款（无 Emoji）
    const CATALOG = (window.CHRISTMAS && window.CHRISTMAS.ORNAMENTS) || [];
    const ORNAMENTS = CATALOG.map(function (o) {
      return { key: o.key, src: window.CHRISTMAS.ornamentSrc(o.key) };
    });

    // 每次随机打乱挂件顺序，再取 12 款（位置随机、款式随机）
    const chosen = shuffle(ORNAMENTS.slice()).slice(0, 12);

    // 树冠轮廓：可用半宽（占树宽 %，上窄下宽）
    const TOP_Y = 8, BOTTOM_Y = 90;
    function halfWidth(y) {
      const t = clampNum((y - TOP_Y) / (BOTTOM_Y - TOP_Y), 0, 1);
      return 4 + 42 * t;
    }

    // 挂件实际直径（占树宽 %）：与 .deco--ornament 的 clamp(30px, 3.2vw, 44px) 对齐，
    // 以此作为“最小中心间距”，保证任意两个挂件盒子都不重叠
    const stage = document.getElementById("tree-stage");
    const stageW = stage && stage.getBoundingClientRect().width ? stage.getBoundingClientRect().width : 320;
    const ornPx = clampNum(window.innerWidth * 0.032, 30, 44);
    const DIA = (ornPx / stageW) * 100; // 直径（宽度 %）
    const R = DIA / 2;

    const PAD = R + 1;    // 边缘安全内边距：挂件外沿离树冠边缘至少 1%
    const X_JITTER = 2.5; // 槽位内横向抖动 ±2.5%
    const Y_JITTER = 2;   // 槽位内纵向抖动 ±2%
    const MAX_TRY = 24;   // 最小间距检查重试次数

    // 自上而下 5 行，行间距固定（垂直相邻间距 >= DIA）；每行数量按该行可用宽度分配，
    // 保证行内相邻挂件中心间距 >= DIA，从根源上杜绝重叠
    const ROWS = [
      { y: 20, count: 1 },
      { y: 36, count: 2 },
      { y: 52, count: 3 },
      { y: 68, count: 3 },
      { y: 82, count: 3 }
    ];

    // 距离：把 y 高度% 换算为宽度% 单位（树宽高比 0.64），统一量纲
    function dist2(a, b) {
      const dx = a.x - b.x;
      const dy = (a.y - b.y) * (100 / 64);
      return dx * dx + dy * dy;
    }

    const placed = [];
    let idx = 0;

    ROWS.forEach(function (row) {
      const k = row.count;
      // 该行可用的中心范围：树冠半宽减去边缘安全内边距
      const avail = Math.max(R, halfWidth(row.y) - PAD);

      for (let s = 0; s < k; s++) {
        // 槽位基准：可用半宽内均分 k 个点（fraction ∈ -1..1），相邻间距 >= DIA
        const frac = k === 1 ? 0 : (2 * s) / (k - 1) - 1;
        const baseX = clampNum(50 + frac * avail, 50 - avail, 50 + avail);
        const basePos = { x: baseX, y: row.y };

        // 优先尝试带抖动的自然位置，仍满足最小间距才采用；否则回退到已保证不重叠的槽位
        let pos = basePos;
        for (let attempt = 0; attempt < MAX_TRY; attempt++) {
          const y = clampNum(row.y + (Math.random() * 2 - 1) * Y_JITTER, row.y - Y_JITTER, row.y + Y_JITTER);
          const availY = Math.max(R, halfWidth(y) - PAD);
          const x = clampNum(50 + frac * availY + (Math.random() * 2 - 1) * X_JITTER, 50 - availY, 50 + availY);
          const cand = { x: x, y: y };

          let ok = true;
          for (let p = 0; p < placed.length; p++) {
            if (dist2(cand, placed[p]) < DIA * DIA) { ok = false; break; }
          }
          if (ok) { pos = cand; break; }
        }

        const item = chosen[idx++];
        if (!item) continue; // 资源目录异常时跳过，避免空引用
        const span = document.createElement("span");
        span.className = "deco deco--ornament";
        span.style.left = pos.x + "%";
        span.style.top = pos.y + "%";
        span.style.zIndex = String(10 + idx);
        // 每款挂件独立摇摆时长/相位/角度，模拟微风摆动
        span.style.setProperty("--breeze-duration", (4 + Math.random() * 2).toFixed(2) + "s");
        span.style.setProperty("--breeze-phase", (Math.random() * 2).toFixed(2) + "s");
        span.style.setProperty("--breeze-angle", (1.5 + Math.random() * 1.5).toFixed(2) + "deg");

        const img = document.createElement("img");
        img.src = item.src;
        img.alt = "";
        img.draggable = false;
        img.loading = "lazy";
        img.decoding = "async";
        span.appendChild(img);

        layer.appendChild(span);
        placed.push(pos);
      }
    });

    // 树顶金星星：图片素材，固定在正中，不参与随机与摇摆
    const star = document.createElement("span");
    star.className = "deco deco--star";
    star.style.left = "50%";
    star.style.top = "7%";
    star.style.zIndex = "20";

    const starImg = document.createElement("img");
    starImg.src = "https://fileassets.us.ci/file/christmas/toppers/topper-star.webp";
    starImg.alt = "";
    starImg.draggable = false;
    star.appendChild(starImg);

    layer.appendChild(star);
  }

  // ---------- 资源数量同步：读取资源目录真实数量，替换页面写死的数字 ----------
  function syncCounts() {
    var C = window.CHRISTMAS;
    if (!C) return;
    var counts = {
      trees: (C.TREES || []).length,
      toppers: (C.TOPPERS || []).length,
      ornaments: (C.ORNAMENTS || []).length,
      backgrounds: (C.BACKGROUNDS || []).length
    };
    var nodes = document.querySelectorAll("[data-count]");
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute("data-count");
      var n = counts[key];
      if (n > 0) nodes[i].textContent = String(n);
    }
  }

  // ---------- 绑定 ----------
  // 首页「创建我的圣诞树」：跳转到独立创建页（线上 /create，本地回退 ./create.html）
  function createPageUrl() {
    var h = (location.hostname || "").toLowerCase();
    var local = location.protocol === "file:" ||
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "0.0.0.0";
    return local ? "./create.html" : "/create";
  }

  document.getElementById("btn-create-tree").addEventListener("click", function () {
    location.href = createPageUrl();
  });
  document.getElementById("btn-enter-code").addEventListener("click", function () {
    openModal("modal-login");
    showLoginError("");
  });
  document.getElementById("btn-create-submit").addEventListener("click", createTree);
  document.getElementById("btn-login-submit").addEventListener("click", login);

  bindModal("modal-create");
  bindModal("modal-login");

  initCreatePickers();
  syncCounts();
  decorateTree();

  // 回车快捷提交
  document.getElementById("create-title").addEventListener("keydown", function (e) {
    if (e.key === "Enter") document.getElementById("create-owner").focus();
  });
  document.getElementById("create-owner").addEventListener("keydown", function (e) {
    if (e.key === "Enter") createTree();
  });
  document.getElementById("login-name").addEventListener("keydown", function (e) {
    if (e.key === "Enter") document.getElementById("login-password").focus();
  });
  document.getElementById("login-password").addEventListener("keydown", function (e) {
    if (e.key === "Enter") login();
  });
  document.getElementById("login-name").addEventListener("input", function () {
    showLoginError("");
  });
  document.getElementById("login-password").addEventListener("input", function () {
    showLoginError("");
  });

  // ESC 关闭弹窗
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      closeModal("modal-create");
      closeModal("modal-login");
    }
  });

  // 页脚本地时间：每秒刷新一次，补零保证等宽对齐
  (function startFooterClock() {
    var el = document.getElementById("footer-time");
    if (!el) return;

    function pad(value) {
      return value < 10 ? "0" + value : String(value);
    }

    function tick() {
      var now = new Date();
      el.textContent =
        pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds());
    }

    tick();
    setInterval(tick, 1000);
  })();
})();