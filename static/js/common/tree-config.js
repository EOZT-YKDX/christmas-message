/**
 * 圣诞树统一配置源（tree_type / topper_type / background_type）
 * 创建页与详情页共用同一份选项列表、字段名、默认值与树顶定位参数，
 * 禁止各自维护不同的 id / 中文名 / 图片路径。
 *
 * 依赖：static/js/common/christmas-assets.js（先加载，提供 CHRISTMAS.TREES 等资源目录）。
 */
(function () {
  "use strict";

  var CHRISTMAS = window.CHRISTMAS || null;

  // ---------- 字段名（后端数据库列与接口字段统一使用，前后端完全一致） ----------
  // 创建提交 POST /api/trees 写入：tree_type / topper_type / background_type
  // 查询 GET /api/trees/[slug] 返回：tree_type / topper_type / background_type
  var FIELDS = {
    treeType: "tree_type",
    topperType: "topper_type",
    backgroundType: "background_type"
  };

  // ---------- 默认值（创建页初始选中，同时作为详情页字段缺失/非法时的兜底） ----------
  // 与首页默认树（tree-forest.webp）、默认星星（topper-star.webp）保持一致。
  var DEFAULTS = {
    treeType: "forest",
    topperType: "star",
    backgroundType: "" // 空字符串 = 无背景，与后端默认一致，保证历史树外观不变
  };

  // ---------- 树框比例（圣诞树原始素材 512×800，预览与详情页必须一致） ----------
  var FRAME = { width: 512, height: 800 };

  // ---------- 树顶装饰统一定位（相对树框，百分比），预览与详情页必须一致 ----------
  var TOPPER = {
    top: 7,      // 树顶中心位于树框高度 7% 处（树尖正中）
    width: 20,   // 树顶宽 = 树框宽的 20%
    transform: "translate(-50%, -50%)" // 以自身中心对齐树尖
  };

  // ---------- 兼容映射：历史「展示 id」→ 后端统一 key ----------
  // 创建页曾用展示 id（classic 等）与后端 key（forest 等）分离，提交时再做映射。
  // 数据库实际只存后端 key，此映射用于兜底解析任何可能的旧值，避免详情页显示错树。
  var TREE_ALIAS = {
    "classic": "forest",
    "light-green": "mint",
    "ice-blue": "ice",
    "pink": "rose",
    "violet": "lavender",
    "peach": "shortcake",
    "dark-red": "velvet",
    "gray-blue": "nordic",
    "cream": "candy",
    "dark-green": "retro"
  };

  // ---------- 选项列表（直接复用 christmas-assets.js 的资源目录，唯一权威来源） ----------
  function getTrees() { return (CHRISTMAS && CHRISTMAS.TREES) || []; }
  function getToppers() { return (CHRISTMAS && CHRISTMAS.TOPPERS) || []; }
  function getBackgrounds() { return (CHRISTMAS && CHRISTMAS.BACKGROUNDS) || []; }

  function isValidTreeType(v) {
    var trees = getTrees();
    for (var i = 0; i < trees.length; i++) if (trees[i].key === v) return true;
    return false;
  }
  function isValidTopperType(v) {
    var toppers = getToppers();
    for (var i = 0; i < toppers.length; i++) if (toppers[i].key === v) return true;
    return false;
  }
  function isValidBackgroundType(v) {
    if (v === "" || v == null) return true; // 空 = 无背景，合法
    var bgs = getBackgrounds();
    for (var i = 0; i < bgs.length; i++) if (bgs[i].key === v) return true;
    return false;
  }

  // ---------- 解析数据库返回值：旧 id 兼容映射 → 白名单校验 → 非法回退默认 ----------
  function resolveTreeType(value) {
    var v = String(value == null ? "" : value);
    if (TREE_ALIAS[v]) v = TREE_ALIAS[v];
    return isValidTreeType(v) ? v : DEFAULTS.treeType;
  }

  function resolveTopperType(value) {
    var v = String(value == null ? "" : value);
    return isValidTopperType(v) ? v : DEFAULTS.topperType;
  }

  function resolveBackgroundType(value) {
    if (value == null) return DEFAULTS.backgroundType;
    var v = String(value);
    return isValidBackgroundType(v) ? v : DEFAULTS.backgroundType;
  }

  window.TREE_CONFIG = {
    FIELDS: FIELDS,
    DEFAULTS: DEFAULTS,
    FRAME: FRAME,
    TOPPER: TOPPER,
    getTrees: getTrees,
    getToppers: getToppers,
    getBackgrounds: getBackgrounds,
    resolveTreeType: resolveTreeType,
    resolveTopperType: resolveTopperType,
    resolveBackgroundType: resolveBackgroundType
  };
})();