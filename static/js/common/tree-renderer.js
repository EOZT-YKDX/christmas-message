/**
 * 圣诞树统一渲染模块
 * 创建页预览与详情页共用同一渲染函数，确保树图、树顶饰、背景使用
 * 相同的资源路径、相同的兜底逻辑与相同的字段解析，避免两处渲染不一致。
 *
 * 依赖：static/js/common/christmas-assets.js、static/js/common/tree-config.js（先加载）。
 */
(function () {
  "use strict";

  var CHRISTMAS = window.CHRISTMAS || null;
  var CONFIG = window.TREE_CONFIG || null;

  // 相同 src 不重复赋值，避免切换/加载时因重复设置导致的闪烁
  function setImgSrc(img, src) {
    if (!img) return;
    if (img.getAttribute("src") !== src) {
      img.src = src;
    }
  }

  // 统一渲染树 + 树顶饰 + 场景背景
  // opts: { treeImg, topperImg, sceneEl, treeType, topperType, backgroundType }
  function applyVisual(opts) {
    if (!CHRISTMAS || !CONFIG) return;
    opts = opts || {};

    var treeType = CONFIG.resolveTreeType(opts.treeType);
    var topperType = CONFIG.resolveTopperType(opts.topperType);
    var backgroundType = CONFIG.resolveBackgroundType(opts.backgroundType);

    if (opts.treeImg) {
      setImgSrc(opts.treeImg, CHRISTMAS.treeSrc(treeType));
      // 清除历史 CSS filter 近似，统一使用真实树图
      opts.treeImg.style.filter = "";
    }
    if (opts.topperImg) {
      setImgSrc(opts.topperImg, CHRISTMAS.topperSrc(topperType));
    }
    if (opts.sceneEl) {
      if (backgroundType) {
        var url = CHRISTMAS.backgroundSrc(backgroundType);
        opts.sceneEl.dataset.bgUrl = url;
        opts.sceneEl.style.backgroundImage = 'url("' + url + '")';
        opts.sceneEl.hidden = false;
      } else {
        opts.sceneEl.hidden = true;
        opts.sceneEl.style.backgroundImage = "";
        delete opts.sceneEl.dataset.bgUrl;
      }
    }
  }

  window.TREE_RENDERER = {
    applyVisual: applyVisual
  };
})();