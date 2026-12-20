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
  const ORNAMENT_RADIUS = 46;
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
  const nicknameWrap = $("nickname-wrap");
  const nicknameMask = $("nickname-mask");
  const anonBtn = $("btn-anon");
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
  const btnCreateMyTree = $("btn-create-my-tree");
  const qrCode = $("qr-code");

  // ---------- 状态 ----------
  let slug = "";
  let treeData = null;
  let ornaments = [];
  let allOrnaments = [];
  let isOwner = false;
  let isAnon = false;
  let savedNickname = "";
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

  // ---------- 贺卡下载（圣诞树画面 + 二维码） ----------
  const CDN_PREFIX = "https://fileassets.us.ci/";

  function proxyImageUrl(src) {
    return "/api/proxy-image?url=" + encodeURIComponent(src);
  }

  function collectCdnImages(root) {
    const list = (root || document).querySelectorAll('img[src^="' + CDN_PREFIX + '"]');
    return Array.prototype.slice.call(list);
  }

  function waitImagesLoaded(imgs) {
    return new Promise(function (resolve) {
      let pending = imgs.length;
      if (pending === 0) {
        resolve();
        return;
      }
      imgs.forEach(function (img) {
        const done = function () {
          pending -= 1;
          if (pending === 0) resolve();
        };
        if (img.complete) {
          done();
        } else {
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
        }
      });
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function downloadCard() {
    const stage = $("tree-stage");
    if (typeof html2canvas !== "function") {
      toast("截图组件未加载，请刷新后重试");
      return;
    }
    if (!stage) {
      toast("圣诞树未就绪，请稍后重试");
      return;
    }

    const btn = btnDownloadCard;
    btn.disabled = true;
    btn.textContent = "生成中…";

    // 1. 树画面内的图床图片临时替换为同源代理，规避 canvas 跨域污染
    const imgs = collectCdnImages(stage);
    imgs.forEach(function (img) {
      const src = img.getAttribute("src");
      if (src && src.indexOf(CDN_PREFIX) === 0) {
        img.dataset.originalSrc = src;
        img.setAttribute("src", proxyImageUrl(src));
      }
    });

    const restore = function () {
      imgs.forEach(function (img) {
        const original = img.dataset.originalSrc;
        if (original) {
          img.setAttribute("src", original);
          delete img.dataset.originalSrc;
        }
      });
    };

    // 2. 截取圣诞树画面，再在正下方拼接对应的二维码
    waitImagesLoaded(imgs)
      .then(function () {
        return html2canvas(stage, {
          scale: 3,
          useCORS: true,
          backgroundColor: null,
          logging: false
        });
      })
      .then(function (stageCanvas) {
        return composeCard(stageCanvas);
      })
      .then(function (canvas) {
        return downloadCardCanvas(canvas);
      })
      .catch(function (err) {
        console.error("贺卡截图失败：", err);
        toast("贺卡生成失败，请重试");
      })
      .finally(function () {
        restore();
        btn.disabled = false;
        btn.textContent = "下载贺卡";
      });
  }

  function makeRand(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
  }

  function treeTitle() {
    let t = (((treeData && treeData.title) || "圣诞树").trim() || "圣诞树");
    if (t.length > 12) t = t.slice(0, 12) + "…";
    return t;
  }

  function drawStar(ctx, cx, cy, outerR, innerR, points, color) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const ang = (Math.PI / points) * i - Math.PI / 2;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawGlow(ctx, x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEmptySlot(ctx, x, y, r, label, fs) {
    const CN = "'PingFang SC','Microsoft YaHei',sans-serif";
    ctx.save();
    drawGlow(ctx, x, y, r * 1.5, "rgba(230,201,138,0.16)");
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.setLineDash([r * 0.3, r * 0.22]);
    ctx.lineWidth = Math.max(1.5, r * 0.12);
    ctx.strokeStyle = "rgba(244,214,150,0.9)";
    ctx.stroke();
    ctx.setLineDash([]);
    const plus = r * 0.3;
    ctx.strokeStyle = "rgba(244,214,150,0.7)";
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.beginPath();
    ctx.moveTo(x - plus, y);
    ctx.lineTo(x + plus, y);
    ctx.moveTo(x, y - plus);
    ctx.lineTo(x, y + plus);
    ctx.stroke();
    if (label) {
      ctx.font = "600 " + Math.round(fs) + "px " + CN;
      const tw = ctx.measureText(label).width;
      const bw = tw + fs * 1.7;
      const bh = fs * 1.9;
      const bx = x - bw / 2;
      const by = y - r - bh - fs * 0.45;
      ctx.beginPath();
      roundRectPath(ctx, bx, by, bw, bh, bh / 2);
      ctx.fillStyle = "rgba(7,32,27,0.84)";
      ctx.fill();
      ctx.strokeStyle = "rgba(230,201,138,0.6)";
      ctx.lineWidth = Math.max(1, Math.round(fs * 0.05));
      ctx.stroke();
      ctx.fillStyle = "#f3ddab";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x, by + bh / 2 + Math.round(fs * 0.06));
    }
    ctx.restore();
  }

  function drawSparkle(ctx, x, y, r, color, alpha) {
    ctx.save();
    if (alpha != null) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y);
    ctx.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r);
    ctx.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y);
    ctx.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHollySprig(ctx, x, y, s, rot) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.fillStyle = "#2a7a52";
    ctx.beginPath();
    ctx.ellipse(-s * 0.16, -s * 0.10, s * 0.34, s * 0.17, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(s * 0.16, -s * 0.10, s * 0.34, s * 0.17, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, s * 0.08, s * 0.28, s * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cf3f31";
    ctx.beginPath(); ctx.arc(-s * 0.06, s * 0.18, s * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.15, s * 0.14, s * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.02, s * 0.30, s * 0.10, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBow(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    const loop = function (dir) {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(s * 0.36, -s * 0.58, s * 0.96, -s * 0.50, s * 0.85, -s * 0.04);
      ctx.bezierCurveTo(s * 0.82, s * 0.30, s * 0.35, s * 0.30, 0, 0);
      ctx.closePath();
      ctx.fillStyle = "#cf4638";
      ctx.fill();
      ctx.strokeStyle = "rgba(120,30,22,0.4)";
      ctx.lineWidth = Math.max(1, s * 0.06);
      ctx.stroke();
      ctx.restore();
    };
    loop(1);
    loop(-1);
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = "#ecc877";
    ctx.fill();
    ctx.strokeStyle = "rgba(120,80,25,0.5)";
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.stroke();
    ctx.restore();
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255;
    let g = (n >> 8) & 255;
    let b = n & 255;
    if (amt >= 0) {
      r = Math.round(r + (255 - r) * amt);
      g = Math.round(g + (255 - g) * amt);
      b = Math.round(b + (255 - b) * amt);
    } else {
      r = Math.round(r * (1 + amt));
      g = Math.round(g * (1 + amt));
      b = Math.round(b * (1 + amt));
    }
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function drawGiftBox3D(ctx, cx, baseY, w, h, boxColor, ribbonColor) {
    ctx.save();
    const x = cx - w / 2;
    const y = baseY - h;
    const lidH = Math.max(3, h * 0.18);
    const bodyTop = y + lidH;
    const bodyH = h - lidH;
    const lidOver = w * 0.05;

    // 柔和投影（暖色，落到雪地）
    const shG = ctx.createRadialGradient(cx, baseY, 0, cx, baseY, w * 0.62);
    shG.addColorStop(0, "rgba(6,26,22,0.42)");
    shG.addColorStop(1, "rgba(6,26,22,0)");
    ctx.fillStyle = shG;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + w * 0.02, w * 0.62, w * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();

    // 盒身：上亮下暗竖向渐变，制造立体感
    const bodyG = ctx.createLinearGradient(0, bodyTop, 0, baseY);
    bodyG.addColorStop(0, shade(boxColor, 0.14));
    bodyG.addColorStop(0.55, boxColor);
    bodyG.addColorStop(1, shade(boxColor, -0.24));
    ctx.fillStyle = bodyG;
    roundRectPath(ctx, x, bodyTop, w, bodyH, Math.max(2, w * 0.05));
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.10)";
    ctx.fillRect(x, bodyTop, w * 0.07, bodyH);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(x + w * 0.86, bodyTop, w * 0.07, bodyH);

    // 盒盖：比盒身略宽、顶部更亮
    const lidG = ctx.createLinearGradient(0, y, 0, y + lidH);
    lidG.addColorStop(0, shade(boxColor, 0.32));
    lidG.addColorStop(1, boxColor);
    ctx.fillStyle = lidG;
    roundRectPath(ctx, x - lidOver, y, w + lidOver * 2, lidH, Math.max(2, w * 0.04));
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.30)";
    ctx.fillRect(x - lidOver, y, w + lidOver * 2, Math.max(1.5, lidH * 0.24));

    // 丝带渐变（中亮两侧暗，带丝绸光泽）
    const ribW = w * 0.18;
    const ribG = ctx.createLinearGradient(cx - ribW / 2, 0, cx + ribW / 2, 0);
    ribG.addColorStop(0, shade(ribbonColor, -0.18));
    ribG.addColorStop(0.45, shade(ribbonColor, 0.22));
    ribG.addColorStop(1, shade(ribbonColor, -0.18));
    ctx.fillStyle = ribG;
    ctx.fillRect(cx - ribW / 2, y, ribW, h);
    const ribH = Math.max(2, h * 0.12);
    ctx.fillStyle = ribG;
    ctx.fillRect(x - lidOver, bodyTop + bodyH * 0.08, w + lidOver * 2, ribH);

    // 顶部蝴蝶结
    drawBow(ctx, cx, y + lidH * 0.2, Math.min(w, h) * 0.30);

    // 左上暖光高光
    const hlG = ctx.createRadialGradient(x + w * 0.22, bodyTop + bodyH * 0.18, 0, x + w * 0.22, bodyTop + bodyH * 0.18, w * 0.55);
    hlG.addColorStop(0, "rgba(255,236,180,0.30)");
    hlG.addColorStop(1, "rgba(255,236,180,0)");
    ctx.fillStyle = hlG;
    ctx.beginPath();
    ctx.rect(x, bodyTop, w, bodyH);
    ctx.fill();

    ctx.restore();
  }

  function drawCandyCane(ctx, x, y, s, rot) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.lineCap = "round";
    ctx.lineWidth = s * 0.24;
    ctx.strokeStyle = "#eef1f4";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, s * 0.58);
    ctx.arc(0, s * 0.58, s * 0.3, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.strokeStyle = "#cf3f31";
    ctx.setLineDash([s * 0.14, s * 0.11]);
    ctx.lineDashOffset = s * 0.06;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, s * 0.58);
    ctx.arc(0, s * 0.58, s * 0.3, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function composeCard(stageCanvas) {
    // 固定高清导出尺寸 1080×1440（3:4），不依赖移动端预览宽度（树框在页面里是响应式缩小的）
    const W = 1080;
    const H = Math.round(W * 4 / 3); // 1440
    const CN = "'PingFang SC', 'Microsoft YaHei', sans-serif";
    const cx = W / 2;
    const count = ornaments.length;

    // 动态文案：祝福数 > 0 用「缺位」钩子，否则用「首挂」钩子（经 fillText 渲染，天然防 XSS）
    const mainTitle = count > 0 ? "缺你的祝福，这棵树还没亮" : "帮我挂满这棵圣诞树";
    const subTitle = treeTitle() + " 的圣诞树 · Merry Christmas";
    const social = count > 0 ? "已有 " + count + " 位朋友挂上祝福，就差你啦" : "第 1 份祝福，会是谁写的？";

    // 尺寸布局（全部相对 W，保证不同尺寸比例一致）
    const topPad = Math.round(W * 0.06);        // 顶部安全留白（加大，主标题不再贴边）
    const bottomPad = Math.round(W * 0.04);     // 底部安全边距
    const mainTitleFs = Math.round(W * 0.058);  // 主标题字号（缩小，确保单行不溢出）
    const subTitleFs = Math.round(W * 0.032);   // 副标题字号（略小）
    const titleGap = Math.round(W * 0.014);     // 主副标题间距 ≈ 10–14px
    const subToStarGap = Math.round(W * 0.022); // 副标题到树顶星间距 ≈ 16–24px
    const socialH = Math.round(W * 0.05);       // 社交钩子区
    const qrSize = Math.round(W * 0.24);        // 二维码 24% 宽，保持黑白高对比
    const qrPad = Math.round(W * 0.02);
    const qrCardH = qrSize + qrPad * 2;
    const hintFs = Math.round(W * 0.044);       // 提示第一行
    const hintH = Math.round(hintFs * 1.5);
    const merryFs = Math.round(W * 0.034);      // 提示第二行（斜体手写感）
    const merryH = Math.round(merryFs * 1.6);
    const gap = Math.round(W * 0.026);          // 板块间距

    // 顶部标题区精确排布：主标题 → 副标题 → 树顶星，层次清楚不重叠
    const mainTitleTop = topPad;
    const subTitleTop = mainTitleTop + mainTitleFs + titleGap;
    const treeY = subTitleTop + subTitleFs + subToStarGap;

    // 树画面在 3:4 卡片内自适应缩放并居中，左右留安全边距
    const treeAspect = stageCanvas.height / stageCanvas.width;
    const fixedH = treeY + socialH + qrCardH + hintH + merryH + bottomPad + gap * 4;
    const treeH = H - fixedH;
    const treeW = Math.round(treeH / treeAspect);
    const treeX = Math.round((W - treeW) / 2);

    // 纵向排布：标题 → 树 → 社交钩子 → 二维码 → 提示 → 英文
    const socialTop = treeY + treeH + gap;
    const qrCardTop = socialTop + socialH + gap;
    const hintTop = qrCardTop + qrCardH + gap;
    const merryTop = hintTop + hintH + gap;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // 1. 深绿渐变底
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0f332c");
    bg.addColorStop(0.45, "#0b2a24");
    bg.addColorStop(1, "#061e19");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. 暖金光斑
    const rand = makeRand(20261218);
    [
      [0.14, 0.16, 0.34, "rgba(240,190,112,0.16)"],
      [0.86, 0.30, 0.40, "rgba(255,208,132,0.13)"],
      [0.10, 0.66, 0.38, "rgba(240,190,112,0.12)"],
      [0.90, 0.80, 0.42, "rgba(255,214,140,0.11)"]
    ].forEach(function (s) {
      drawGlow(ctx, W * s[0], H * s[1], W * s[2], s[3]);
    });

    // 2.1 少量四角星芒（只落在四周边缘，分布不均，不压主体）
    const sparkleRng = makeRand(20261218);
    [
      [0.07, 0.09], [0.93, 0.10], [0.05, 0.88], [0.95, 0.90],
      [0.03, 0.45], [0.97, 0.55]
    ].forEach(function (p) {
      drawSparkle(
        ctx,
        W * (p[0] + (sparkleRng() - 0.5) * 0.02),
        H * (p[1] + (sparkleRng() - 0.5) * 0.02),
        W * (0.008 + sparkleRng() * 0.010),
        "rgba(255,232,178,0.6)",
        0.35 + sparkleRng() * 0.3
      );
    });

    // 3. 飘雪层次：远层细密 + 近层柔光大雪花
    const snowN = Math.round(W / 22);
    for (let i = 0; i < snowN; i++) {
      const sx = rand() * W;
      const sy = rand() * H;
      const sr = Math.max(1, W * 0.002 + rand() * W * 0.005);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + (0.10 + rand() * 0.26).toFixed(2) + ")";
      ctx.fill();
    }
    const snowNear = Math.round(W / 46);
    for (let i = 0; i < snowNear; i++) {
      const sx = rand() * W;
      const sy = rand() * H;
      const sr = Math.max(1.4, W * 0.006 + rand() * W * 0.010);
      drawGlow(ctx, sx, sy, sr * 3, "rgba(255,255,255,0.10)");
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + (0.28 + rand() * 0.30).toFixed(2) + ")";
      ctx.fill();
    }

    // 4. 暗角（压暗四周，聚焦中心）
    const vg = ctx.createRadialGradient(cx, H * 0.42, Math.min(W, H) * 0.36, cx, H * 0.5, Math.max(W, H) * 0.72);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    // 5. 标题区：动态主标题 + 固定小字（显式间距，层次清楚不重叠）
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // 主标题：暖金→白渐变 + 柔和发光（text-shadow），第一眼抓眼球且不糊
    ctx.save();
    const titleGrad = ctx.createLinearGradient(0, mainTitleTop, 0, mainTitleTop + mainTitleFs);
    titleGrad.addColorStop(0, "#ffe3a3");
    titleGrad.addColorStop(0.5, "#fff4d6");
    titleGrad.addColorStop(1, "#ffffff");
    ctx.shadowColor = "rgba(242,178,96,0.5)";
    ctx.shadowBlur = Math.round(W * 0.015);
    ctx.fillStyle = titleGrad;
    ctx.font = "700 " + mainTitleFs + "px " + CN;
    ctx.fillText(mainTitle, cx, mainTitleTop + mainTitleFs / 2);
    ctx.restore();

    // 副标题（字号略小、颜色弱于主标题；动态名称过长时按宽度自动缩小，防止溢出）
    ctx.fillStyle = "rgba(233,207,150,0.78)";
    const subTitleMaxW = W - topPad * 2;
    let subTitleDrawFs = subTitleFs;
    ctx.font = "600 " + subTitleDrawFs + "px " + CN;
    if (ctx.measureText(subTitle).width > subTitleMaxW) {
      subTitleDrawFs = Math.floor(subTitleFs * subTitleMaxW / ctx.measureText(subTitle).width);
      ctx.font = "600 " + subTitleDrawFs + "px " + CN;
    }
    ctx.fillText(subTitle, cx, subTitleTop + subTitleDrawFs / 2);

    // 主标题上方小丝带蝴蝶结（点缀，不侵占标题）
    drawBow(ctx, cx, Math.round(topPad * 0.68), Math.round(W * 0.022));

    // 6. 树周围柔和暖色光晕（让彩虹树从背景跳出来）
    drawGlow(ctx, cx, treeY + treeH * 0.48, treeW * 0.60, "rgba(244,186,100,0.13)");

    // 7. 圣诞树画面（按 3:4 空间缩放居中）
    ctx.drawImage(stageCanvas, treeX, treeY, treeW, treeH);

    // 7. 树底雪堆 + 椭圆投影，避免悬空
    const snowPileY = treeY + treeH - Math.round(treeW * 0.02);
    drawGlow(ctx, cx, snowPileY, treeW * 0.52, "rgba(235,244,242,0.10)");
    ctx.beginPath();
    ctx.ellipse(cx, snowPileY, treeW * 0.33, treeW * 0.05, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(238,246,244,0.32)";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, snowPileY + treeW * 0.024, treeW * 0.30, treeW * 0.024, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.30)";
    ctx.fill();

    // 7.1 树根雪地两侧的精美礼物盒（立体矢量：柔和投影 + 丝带蝴蝶结 + 暖光高光，导出清晰）
    drawGiftBox3D(ctx, Math.round(treeX + treeW * 0.20), Math.round(snowPileY + treeW * 0.010), Math.round(treeW * 0.17), Math.round(treeW * 0.15), "#c0392b", "#f0d18a");
    drawGiftBox3D(ctx, Math.round(treeX + treeW * 0.76), Math.round(snowPileY + treeW * 0.008), Math.round(treeW * 0.13), Math.round(treeW * 0.12), "#2e7d56", "#f0d18a");
    drawGiftBox3D(ctx, Math.round(treeX + treeW * 0.63), Math.round(snowPileY + treeW * 0.016), Math.round(treeW * 0.10), Math.round(treeW * 0.09), "#c99a3f", "#c0392b");

    // 7.2 树冠周围发光小星星点缀（两侧，不遮挡树冠与顶部标题）
    [
      [treeX - treeW * 0.10, treeY + treeH * 0.12],
      [treeX + treeW * 1.06, treeY + treeH * 0.18],
      [treeX - treeW * 0.05, treeY + treeH * 0.34],
      [treeX + treeW * 1.02, treeY + treeH * 0.42],
      [treeX - treeW * 0.06, treeY + treeH * 0.56],
      [treeX + treeW * 1.04, treeY + treeH * 0.62]
    ].forEach(function (p) {
      drawGlow(ctx, p[0], p[1], treeW * 0.045, "rgba(255,224,152,0.30)");
      drawSparkle(ctx, p[0], p[1], treeW * 0.016, "rgba(255,238,188,0.95)", 0.85);
    });

    // 8. 树冠空位提示（树为空时暗示「来挂祝福」）
    if (count === 0) {
      drawEmptySlot(ctx, treeX + treeW * 0.40, treeY + treeH * 0.36, treeW * 0.075, "等你挂第一个 🎁", treeW * 0.032);
      drawEmptySlot(ctx, treeX + treeW * 0.64, treeY + treeH * 0.50, treeW * 0.060, "", treeW * 0.032);
    }

    // 9. 社交钩子：礼签/丝带胶囊样式（fillText 渲染防 XSS）
    const socialFs = Math.round(W * 0.036);
    ctx.font = "600 " + socialFs + "px " + CN;
    const socialTextW = ctx.measureText(social).width;
    const pillH = Math.round(W * 0.052);
    const pillPadX = Math.round(W * 0.045);
    const pillW = Math.ceil(socialTextW + pillPadX * 2);
    const pillX = Math.round(cx - pillW / 2);
    const pillY = Math.round(socialTop + socialH / 2 - pillH / 2);

    const pillGrad = ctx.createLinearGradient(0, pillY, 0, pillY + pillH);
    pillGrad.addColorStop(0, "rgba(248,226,182,0.22)");
    pillGrad.addColorStop(0.5, "rgba(248,226,182,0.08)");
    pillGrad.addColorStop(1, "rgba(248,226,182,0.18)");
    ctx.fillStyle = pillGrad;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(230,201,138,0.62)";
    ctx.lineWidth = Math.max(1, Math.round(W * 0.0016));
    ctx.stroke();

    // 左右点缀：小冬青 + 星光（在胶囊两端外侧，不压文字）
    drawHollySprig(ctx, pillX - Math.round(pillH * 0.16), pillY + pillH / 2, pillH * 0.42, 0);
    drawSparkle(ctx, pillX + pillW + Math.round(pillH * 0.16), pillY + pillH / 2, pillH * 0.30, "#f3ddab", 0.95);

    ctx.fillStyle = "#fbf4de";
    ctx.fillText(social, cx, socialTop + socialH / 2);

    // 10. 二维码卡（白底圆角 + 暖金细边；二维码本体不加滤镜/半透明遮罩，保持黑白高对比）
    const qrX = Math.round(cx - qrSize / 2);
    const qrY = qrCardTop + qrPad;
    const qrCenterY = qrCardTop + qrCardH / 2;
    drawGlow(ctx, cx, qrCenterY, qrSize * 0.68, "rgba(230,201,138,0.20)");
    ctx.fillStyle = "#fffdf6";
    roundRectPath(ctx, qrX - qrPad, qrCardTop, qrSize + qrPad * 2, qrSize + qrPad * 2, Math.round(W * 0.03));
    ctx.fill();
    ctx.strokeStyle = "rgba(210,181,121,0.85)";
    ctx.lineWidth = Math.max(1, Math.round(W * 0.0026));
    ctx.stroke();

    const qrCanvas = buildQrCanvas();
    if (qrCanvas) {
      ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
    }

    // 10.1 二维码卡片顶部蝴蝶结 + 左冬青 + 右拐杖糖（全部落在白色静区之外）
    const qrCardLeft = qrX - qrPad;
    const qrCardRight = qrX + qrSize + qrPad;
    drawBow(ctx, cx, qrCardTop - Math.round(W * 0.006), Math.round(W * 0.026));
    drawHollySprig(ctx, qrCardLeft + Math.round(W * 0.006), qrCardTop - Math.round(W * 0.013), Math.round(W * 0.022), 0);
    drawCandyCane(ctx, Math.round(qrCardRight - W * 0.006), Math.round(qrCardTop - W * 0.020), Math.round(W * 0.020), -0.3);

    // 11. 二维码下方提示（第一行）
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 " + hintFs + "px " + CN;
    ctx.fillText("长按识别二维码，来挂祝福", cx, hintTop + hintH / 2);

    // 12. 二维码下方英文邀请（第二行，斜体手写感，暖金渐变 + 轻微发光）
    const merryText = "Merry Christmas · 来自 " + treeTitle() + " 的圣诞邀请";
    ctx.save();
    const merryGrad = ctx.createLinearGradient(0, merryTop, 0, merryTop + merryH);
    merryGrad.addColorStop(0, "#f7d488");
    merryGrad.addColorStop(0.5, "#f6e2ac");
    merryGrad.addColorStop(1, "#f2cd86");
    ctx.shadowColor = "rgba(240,190,110,0.55)";
    ctx.shadowBlur = Math.round(W * 0.012);
    ctx.fillStyle = merryGrad;
    const merryMaxW = W - topPad * 2;
    let merryDrawFs = merryFs;
    ctx.font = "italic 600 " + merryDrawFs + "px Georgia, 'Segoe Script', 'Brush Script MT', serif";
    if (ctx.measureText(merryText).width > merryMaxW) {
      merryDrawFs = Math.floor(merryFs * merryMaxW / ctx.measureText(merryText).width);
      ctx.font = "italic 600 " + merryDrawFs + "px Georgia, 'Segoe Script', 'Brush Script MT', serif";
    }
    const merryTextW = ctx.measureText(merryText).width;
    ctx.fillText(merryText, cx, merryTop + merryH / 2);
    ctx.restore();

    // 12.1 手写体两侧小星星点缀
    drawSparkle(ctx, cx - merryTextW / 2 - Math.round(W * 0.028), merryTop + merryH / 2, Math.round(W * 0.008), "rgba(255,238,188,0.9)", 0.9);
    drawSparkle(ctx, cx + merryTextW / 2 + Math.round(W * 0.028), merryTop + merryH / 2, Math.round(W * 0.008), "rgba(255,238,188,0.9)", 0.9);

    // 12.2 底部柔和雪浪托底（与树底雪地呼应，压在英文文案之下，不压文字）
    const snowBaseY = H - Math.round(W * 0.016);
    drawGlow(ctx, cx, snowBaseY + Math.round(W * 0.004), W * 0.5, "rgba(205,232,244,0.14)");
    ctx.beginPath();
    ctx.ellipse(cx, snowBaseY - Math.round(W * 0.004), W * 0.5, Math.round(W * 0.014), 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(235,246,250,0.16)";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, snowBaseY, W * 0.55, Math.round(W * 0.012), 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(228,243,250,0.15)";
    ctx.fill();

    // 13. 弱化外框：细金边
    const m = Math.round(W * 0.026);
    ctx.strokeStyle = "rgba(210,181,121,0.28)";
    ctx.lineWidth = Math.max(1, Math.round(W * 0.0015));
    roundRectPath(ctx, m, m, W - m * 2, H - m * 2, Math.round(W * 0.04));
    ctx.stroke();

    return canvas;
  }

  function buildQrCanvas() {
    try {
      const qr = qrcode(0, "M");
      qr.addData(getShareUrl());
      qr.make();
      const count = qr.getModuleCount();
      const cell = 10;
      const c = document.createElement("canvas");
      c.width = count * cell;
      c.height = count * cell;
      qr.renderTo2dContext(c.getContext("2d"), cell);
      return c;
    } catch (e) {
      return null;
    }
  }

  function downloadCardCanvas(canvas) {
    const name = treeTitle() + "的圣诞贺卡";
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        if (!blob) {
          toast("贺卡生成失败，请重试");
          return;
        }
        saveBlob(blob, name + ".png");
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

  function saveBlob(blob, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 1500);
    toast("贺卡已下载");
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
    // 每件挂件错开摇晃的相位与快慢，避免整齐划一
    wrap.style.setProperty("--sway-delay", (Math.random() * -4).toFixed(2) + "s");
    wrap.style.setProperty("--sway-duration", (3 + Math.random() * 1.4).toFixed(2) + "s");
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

  // 在给定挂件集合中寻找一个不遮挡的位置（优先原位置，其次向外螺旋搜索）
  function findFreePositionAmong(xPct, yPct, list) {
    const pos = clampToTree(xPct, yPct);
    const current = list.map(function (o) { return { x: o.x_percent, y: o.y_percent }; });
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

  // 在当前树内寻找一个不遮挡已挂挂件的位置（优先原位置，其次向外螺旋搜索）
  function findFreePosition(xPct, yPct) {
    return findFreePositionAmong(xPct, yPct, treeOrnaments());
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
    // 包含「已新建但尚未挂上」的空树，保证新建的树可见、可切换
    const count = Math.max(treeCount(), currentTreeIndex + 1);
    // 单棵树：以弱化的祝福数量小胶囊替代「第 1 棵」索引标签；多棵树仍保留切换
    if (count <= 1) {
      const pill = document.createElement("span");
      pill.className = "tree-count";
      pill.textContent = "已挂 " + ornaments.length + " 个祝福";
      selector.appendChild(pill);
      return;
    }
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

  // 当前树已挂满时，切到第一个还有空位的树；若所有树都已满则新建一棵。返回是否发生了切换
  function switchToAvailableTree() {
    if (treeOrnaments().length < MAX_ORNAMENTS_PER_TREE) return false;
    let target = currentTreeIndex;
    while (ornaments.length >= (target + 1) * MAX_ORNAMENTS_PER_TREE) target++;
    if (target === currentTreeIndex) return false;
    switchTree(target);
    return true;
  }

  // ---------- 渲染 ----------
  function renderCurrentTree() {
    clearEl(layer);
    treeOrnaments().forEach(function (o) {
      const el = buildOrnament(o.ornament_type);
      placeOrnament(el, o.x_percent, o.y_percent);
      el.title = o.message ? (o.nickname + "：" + o.message) : (o.nickname || "");
      layer.appendChild(el);
    });
  }

  function formatWallTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return mm + "-" + dd + " " + hh + ":" + min;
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

      const row = document.createElement("div");
      row.className = "wall-item__row";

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

      const time = document.createElement("span");
      time.className = "wall-time";
      time.textContent = formatWallTime(o.created_at);

      row.appendChild(icon);
      row.appendChild(name);
      row.appendChild(time);
      li.appendChild(row);

      // 祝福语：公开可见（或树主）时后端会返回 message，点击卡片展开查看
      const message = (o.message || "").trim();
      if (message) {
        const text = document.createElement("p");
        text.className = "wall-message";
        text.textContent = message;
        li.appendChild(text);

        const chevron = document.createElement("span");
        chevron.className = "icon wall-chevron";
        chevron.setAttribute("aria-hidden", "true");
        chevron.textContent = "expand_more";
        row.appendChild(chevron);

        li.classList.add("is-revealable");
        li.setAttribute("role", "button");
        li.setAttribute("tabindex", "0");
        li.setAttribute("aria-expanded", "false");

        const toggle = function () {
          const open = li.classList.toggle("is-open");
          li.setAttribute("aria-expanded", open ? "true" : "false");
        };
        li.addEventListener("click", toggle);
        li.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        });
      }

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
    // 挂件网格上方的小标题「选择一个挂件」
    const heading = document.createElement("h2");
    heading.className = "composer-label";
    heading.textContent = "选择一个挂件";
    picker.before(heading);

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
    // 统一渲染树与树顶饰：字段解析与兜底逻辑由 TREE_CONFIG / TREE_RENDERER 统一处理
    window.TREE_RENDERER.applyVisual({
      treeImg: $("tree-img"),
      topperImg: $("tree-topper"),
      treeType: treeType,
      topperType: topperType
    });
    applyBackground(backgroundType);
  }

  // ---------- 全屏背景预加载与淡入 ----------
  function applyBackground(backgroundType) {
    const CONFIG = window.TREE_CONFIG;
    const CHRISTMAS = window.CHRISTMAS;
    const scene = $("tree-scene");
    if (!CONFIG || !CHRISTMAS || !scene) return;

    const type = CONFIG.resolveBackgroundType(backgroundType);
    if (!type) {
      scene.classList.remove("is-visible");
      scene.style.backgroundImage = "";
      delete scene.dataset.bgUrl;
      return;
    }

    const url = CHRISTMAS.backgroundSrc(type);
    if (scene.dataset.bgUrl === url) return;

    const probe = new Image();
    probe.onload = function () {
      scene.dataset.bgUrl = url;
      scene.style.backgroundImage = 'url("' + url + '")';
      scene.classList.add("is-visible");
    };
    probe.onerror = function () {
      scene.classList.remove("is-visible");
      delete scene.dataset.bgUrl;
    };
    probe.src = url;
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
    const nickname = isAnon ? "匿名" : nicknameEl.value.trim();
    const message = messageEl.value.trim();
    if (!isAnon && !nickname) {
      toast("请填写昵称");
      nicknameEl.focus();
      return;
    }
    // 本棵树上已存在该昵称时提示换一个（隐藏挂件不计入，名字已释放）；匿名送出不限重名
    if (!isAnon && treeOrnaments().some(function (o) { return o.nickname === nickname; })) {
      toast("这个名字已经有人用了，换一个吧");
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
    $("tree-page").classList.toggle("is-owner", isOwner);
    if (isOwner) {
      composer.hidden = true;
      ownerHint.hidden = false;
      btnManage.hidden = false;
      stage.style.cursor = "default";
      subtitleEl.textContent = "装点独属你的星河，收下满枝温暖祝愿";
    } else {
      composer.hidden = false;
      ownerHint.hidden = true;
      btnManage.hidden = true;
      stage.style.cursor = "";
      subtitleEl.textContent = "写下想说的话，把这份祝福轻轻挂在树上。";
    }
  }

  function fillSelect(selectEl, items) {
    clearEl(selectEl);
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
      const patch = { status: next };
      if (next === "visible") {
        // 同名已被占用时，恢复后加「(恢复)」后缀
        if (ornaments.some(function (v) { return v.nickname === o.nickname; })) {
          const suffix = "(恢复)";
          let base = o.nickname;
          if (base.length + suffix.length > 20) {
            base = base.slice(0, 20 - suffix.length);
          }
          patch.nickname = base + suffix;
        }
        // 原位置已被新的可见挂件占用时，迁移到不重叠的空位
        if (anyOverlap(
          { x: o.x_percent, y: o.y_percent },
          ornaments.map(function (v) { return { x: v.x_percent, y: v.y_percent }; })
        )) {
          const free = findFreePositionAmong(o.x_percent, o.y_percent, ornaments);
          patch.x_percent = free.x;
          patch.y_percent = free.y;
        }
      }
      await api("/api/ornaments/" + o.id, {
        method: "PATCH",
        headers: ownerHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(patch)
      });
      if (patch.nickname != null) {
        o.nickname = patch.nickname;
      }
      if (patch.x_percent != null) {
        o.x_percent = patch.x_percent;
        o.y_percent = patch.y_percent;
      }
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
    ownerSaveBtn.disabled = true;
    ownerSaveBtn.textContent = "保存中…";
    try {
      const updated = await api("/api/trees/" + encodeURIComponent(slug), {
        method: "PATCH",
        headers: ownerHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          owner_token: getOwnerToken(),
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
    fillSelect(ownerTreeType, CHRISTMAS ? CHRISTMAS.TREES : []);
    fillSelect(ownerTopperType, CHRISTMAS ? CHRISTMAS.TOPPERS : []);
    fillSelect(ownerBgType, CHRISTMAS ? CHRISTMAS.BACKGROUNDS : []);
    ownerTitleInput.textContent = treeData.title || "";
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
    // 当前树已挂满：自动切到有空位的树（必要时新建），并提示访客
    if (switchToAvailableTree()) {
      toast("上一棵树的装饰物已经挂满了，在新的树上挂吧");
    }
    const rect = frame.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width * 100;
    const yPct = (e.clientY - rect.top) / rect.height * 100;
    const pos = findFreePosition(xPct, yPct);
    selectPosition(pos.x, pos.y);
  }

  function showError(msg) {
    // 圣诞树不存在：弹窗告知链接有误后跳回首页
    if (msg === "圣诞树不存在") {
      alert("您的链接存在错误");
      location.replace("https://christmas-message.ykdx.us.ci");
      return;
    }
    titleEl.textContent = "圣诞树不存在";
    subtitleEl.textContent = msg && msg !== "圣诞树不存在" ? msg : "";
    $("composer").hidden = true;
    $("wall").hidden = true;
    $("tree-page").classList.add("is-missing");
  }

  function createPageUrl() {
    var h = (location.hostname || "").toLowerCase();
    var local = location.protocol === "file:" ||
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "0.0.0.0";
    return local ? "./create.html" : "/create";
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
    anonBtn.addEventListener("click", function () {
      isAnon = !isAnon;
      anonBtn.setAttribute("aria-pressed", String(isAnon));
      nicknameEl.disabled = isAnon;
      nicknameWrap.classList.toggle("is-anon", isAnon);
      if (isAnon) {
        savedNickname = nicknameEl.value;
        nicknameEl.value = "";
        nicknameEl.placeholder = "无需填写名称";
      } else {
        nicknameEl.value = savedNickname;
        nicknameEl.placeholder = "你的名字（1-20 字）";
      }
    });
    nicknameMask.addEventListener("click", function () {
      toast("匿名状态下不能输入名称哦");
    });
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
    btnCreateMyTree.addEventListener("click", function () {
      location.href = createPageUrl();
    });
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