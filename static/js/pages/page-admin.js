(function () {
  "use strict";

  const CHRISTMAS = window.CHRISTMAS || null;

  function $(id) {
    return document.getElementById(id);
  }

  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function nameOf(list, key) {
    if (!list || !key) return "";
    const item = list.find(function (it) { return it.key === key; });
    return item ? item.name : key;
  }

  // ---------- 提示 ----------
  function toast(msg) {
    let t = $("admin-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "admin-toast";
      t.className = "toast";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      t.classList.remove("show");
    }, 2600);
  }

  // ---------- 鉴权与请求 ----------
  const login = $("admin-login");
  const console_ = $("admin-console");
  const keyInput = $("admin-key-input");
  const loginBtn = $("admin-login-btn");
  const loginHint = $("admin-login-hint");
  const treeList = $("admin-tree-list");
  const detail = $("admin-detail");
  const detailTitle = $("admin-detail-title");

  let adminKey = "";
  let currentData = null;

  function adminHeaders(extra) {
    return Object.assign({ "X-Admin-Key": adminKey }, extra || {});
  }

  async function api(path, options) {
    const opts = options || {};
    opts.headers = Object.assign({ "X-Admin-Key": adminKey }, opts.headers || {});
    const res = await fetch(path, opts);
    let body = null;
    try { body = await res.json(); } catch (e) {}
    if (!body || body.ok !== true) {
      throw new Error((body && body.error) || ("请求失败（" + res.status + "）"));
    }
    return body.data;
  }

  function showLogin() {
    console_.hidden = true;
    login.hidden = false;
    keyInput.value = "";
    loginHint.hidden = true;
    loginHint.textContent = "";
  }

  function showConsole() {
    login.hidden = true;
    console_.hidden = false;
  }

  function logout() {
    adminKey = "";
    try { sessionStorage.removeItem("admin_key"); } catch (e) {}
    showLogin();
  }

  async function verifyKey() {
    const k = keyInput.value.trim();
    if (!k) {
      loginHint.textContent = "请输入管理密钥";
      loginHint.hidden = false;
      return;
    }
    loginBtn.disabled = true;
    loginBtn.textContent = "校验中…";
    adminKey = k;
    try {
      await api("/api/admin/trees");
      try { sessionStorage.setItem("admin_key", k); } catch (e) {}
      showConsole();
      loadTrees();
    } catch (err) {
      adminKey = "";
      loginHint.textContent = err.message || "管理密钥错误";
      loginHint.hidden = false;
    } finally {
      loginBtn.disabled = false;
      loginBtn.textContent = "进入后台";
    }
  }

  // ---------- 树列表 ----------
  async function loadTrees() {
    try {
      const list = await api("/api/admin/trees");
      renderTreeList(list);
    } catch (err) {
      const msg = err.message || "加载失败";
      toast(msg);
      if (msg === "管理密钥错误" || msg.indexOf("未配置") !== -1) {
        logout();
        loginHint.textContent = msg;
        loginHint.hidden = false;
      }
    }
  }

  function renderTreeList(list) {
    clearEl(treeList);
    if (!list.length) {
      const li = document.createElement("li");
      li.className = "admin-tree-empty";
      li.textContent = "还没有圣诞树";
      treeList.appendChild(li);
      return;
    }
    list.forEach(function (t) {
      const li = document.createElement("li");
      li.className = "admin-tree-item";

      const info = document.createElement("div");
      info.className = "admin-tree-info";
      const title = document.createElement("strong");
      title.className = "admin-tree-name";
      title.textContent = t.title;
      const meta = document.createElement("span");
      meta.className = "admin-tree-meta";
      meta.textContent = t.slug;
      info.appendChild(title);
      info.appendChild(meta);

      const stats = document.createElement("div");
      stats.className = "admin-tree-stats";
      const cnt = document.createElement("span");
      cnt.textContent = "祝福 " + t.ornament_count;
      const style = document.createElement("span");
      style.textContent = "样式 " + (nameOf(CHRISTMAS ? CHRISTMAS.TREES : null, t.tree_type) || "—");
      const date = document.createElement("span");
      date.textContent = t.created_at ? t.created_at.slice(0, 10) : "";
      stats.appendChild(cnt);
      stats.appendChild(style);
      stats.appendChild(date);

      const actions = document.createElement("div");
      actions.className = "admin-tree-actions";
      const manageBtn = document.createElement("button");
      manageBtn.type = "button";
      manageBtn.className = "btn-secondary";
      manageBtn.textContent = "管理";
      manageBtn.addEventListener("click", function () { openDetail(t.slug); });
      actions.appendChild(manageBtn);

      li.appendChild(info);
      li.appendChild(stats);
      li.appendChild(actions);
      treeList.appendChild(li);
    });
  }

  // ---------- 详情与祝福管理 ----------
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

  async function openDetail(slug) {
    try {
      const data = await api("/api/admin/trees/" + encodeURIComponent(slug));
      currentData = data;
      renderDetail(data);
      detail.hidden = false;
      document.body.style.overflow = "hidden";
    } catch (err) {
      toast(err.message || "加载失败");
    }
  }

  function closeDetail() {
    detail.hidden = true;
    document.body.style.overflow = "";
    currentData = null;
  }

  function renderDetail(data) {
    detailTitle.textContent = "管理 · " + (data.title || data.slug);
    $("admin-title").value = data.title || "";
    fillSelect($("admin-tree-type"), CHRISTMAS ? CHRISTMAS.TREES : [], "选择树型");
    fillSelect($("admin-topper-type"), CHRISTMAS ? CHRISTMAS.TOPPERS : [], "选择树顶饰");
    fillSelect($("admin-bg-type"), CHRISTMAS ? CHRISTMAS.BACKGROUNDS : [], "无背景");
    $("admin-tree-type").value = data.tree_type || "";
    $("admin-topper-type").value = data.topper_type || "";
    $("admin-bg-type").value = data.background_type || "";
    renderAdminOrnaments(data.ornaments || []);
  }

  function renderAdminOrnaments(list) {
    const wrap = $("admin-orn-list");
    clearEl(wrap);
    if (!list.length) {
      const li = document.createElement("li");
      li.className = "admin-orn-empty";
      li.textContent = "这棵树还没有祝福";
      wrap.appendChild(li);
      return;
    }
    list.forEach(function (o) {
      const li = document.createElement("li");
      li.className = "admin-orn-item";

      const info = document.createElement("div");
      info.className = "admin-orn-info";
      const name = document.createElement("strong");
      name.className = "admin-orn-name";
      name.textContent = o.nickname;
      const msg = document.createElement("span");
      msg.className = "admin-orn-msg";
      msg.textContent = o.message;
      info.appendChild(name);
      info.appendChild(msg);

      const badge = document.createElement("span");
      badge.className = "admin-orn-badge" + (o.status === "hidden" ? " is-hidden" : "");
      badge.textContent = o.status === "hidden" ? "已隐藏" : "显示中";

      const actions = document.createElement("div");
      actions.className = "admin-orn-actions";
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "admin-orn-btn";
      toggleBtn.textContent = o.status === "hidden" ? "恢复" : "隐藏";
      toggleBtn.addEventListener("click", function () { toggleOrnament(o, toggleBtn); });
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "admin-orn-btn danger";
      delBtn.textContent = "删除";
      delBtn.addEventListener("click", function () { deleteOrnament(o); });
      actions.appendChild(toggleBtn);
      actions.appendChild(delBtn);

      li.appendChild(info);
      li.appendChild(badge);
      li.appendChild(actions);
      wrap.appendChild(li);
    });
  }

  async function toggleOrnament(o, btn) {
    const next = o.status === "hidden" ? "visible" : "hidden";
    btn.disabled = true;
    try {
      await api("/api/ornaments/" + o.id, {
        method: "PATCH",
        headers: adminHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ status: next })
      });
      o.status = next;
      toast(next === "hidden" ? "已隐藏该祝福" : "已恢复该祝福");
    } catch (err) {
      toast(err.message || "操作失败");
    } finally {
      btn.disabled = false;
      renderAdminOrnaments((currentData && currentData.ornaments) || []);
    }
  }

  async function deleteOrnament(o) {
    if (!window.confirm("确定删除这条祝福吗？删除后不可恢复。")) return;
    try {
      await api("/api/ornaments/" + o.id, { method: "DELETE", headers: adminHeaders() });
      if (currentData) {
        currentData.ornaments = (currentData.ornaments || []).filter(function (x) { return x.id !== o.id; });
      }
      renderAdminOrnaments((currentData && currentData.ornaments) || []);
      toast("已删除");
      loadTrees();
    } catch (err) {
      toast(err.message || "删除失败");
    }
  }

  // ---------- 保存与删除整树 ----------
  async function saveDetail() {
    if (!currentData) return;
    const title = $("admin-title").value.trim();
    if (!title) {
      toast("树名不能为空");
      $("admin-title").focus();
      return;
    }
    const saveBtn = $("admin-save");
    saveBtn.disabled = true;
    saveBtn.textContent = "保存中…";
    try {
      await api("/api/admin/trees/" + encodeURIComponent(currentData.slug), {
        method: "PATCH",
        headers: adminHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          title: title,
          tree_type: $("admin-tree-type").value || currentData.tree_type,
          topper_type: $("admin-topper-type").value || currentData.topper_type,
          background_type: $("admin-bg-type").value
        })
      });
      toast("已保存");
      loadTrees();
    } catch (err) {
      toast(err.message || "保存失败");
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "保存修改";
    }
  }

  async function deleteTree() {
    if (!currentData) return;
    if (!window.confirm("确定删除整棵树「" + currentData.title + "」吗？其下所有祝福都会被删除，且不可恢复。")) return;
    try {
      await api("/api/admin/trees/" + encodeURIComponent(currentData.slug), { method: "DELETE", headers: adminHeaders() });
      toast("已删除");
      closeDetail();
      loadTrees();
    } catch (err) {
      toast(err.message || "删除失败");
    }
  }

  // ---------- 事件绑定 ----------
  loginBtn.addEventListener("click", verifyKey);
  keyInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") verifyKey();
  });
  $("admin-logout").addEventListener("click", logout);
  $("admin-refresh").addEventListener("click", loadTrees);
  $("admin-save").addEventListener("click", saveDetail);
  $("admin-delete-tree").addEventListener("click", deleteTree);
  $("admin-detail-close").addEventListener("click", closeDetail);
  $("admin-detail-backdrop").addEventListener("click", closeDetail);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !detail.hidden) closeDetail();
  });

  // ---------- 启动 ----------
  (function init() {
    let saved = "";
    try { saved = sessionStorage.getItem("admin_key") || ""; } catch (e) {}
    if (saved) {
      adminKey = saved;
      showConsole();
      loadTrees();
    } else {
      showLogin();
    }
  })();
})();