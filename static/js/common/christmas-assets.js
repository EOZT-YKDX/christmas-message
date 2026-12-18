/**
 * 圣诞树资源目录（挂件 / 树顶饰 / 树型）
 * 统一维护资源 key、中文名、Emoji 兜底与 CDN 直链，供首页与留言页共用。
 * 资源根：https://fileassets.us.ci/file/christmas/
 */
(function () {
  "use strict";

  var BASE = "https://fileassets.us.ci/file/christmas/";

  // 20 款挂件（与 ornaments/ 目录一致）
  var ORNAMENTS = [
    { key: "red-bauble", name: "红色球球", emoji: "🔴" },
    { key: "blue-bauble", name: "蓝色球球", emoji: "🔵" },
    { key: "bell", name: "铃铛", emoji: "🔔" },
    { key: "candy-cane", name: "拐杖糖", emoji: "🍭" },
    { key: "snowflake", name: "雪花", emoji: "❄️" },
    { key: "gingerbread", name: "姜饼人", emoji: "🍪" },
    { key: "snowman", name: "雪人", emoji: "⛄" },
    { key: "santa", name: "圣诞老人", emoji: "🎅" },
    { key: "reindeer", name: "驯鹿", emoji: "🦌" },
    { key: "penguin", name: "企鹅", emoji: "🐧" },
    { key: "stocking", name: "圣诞袜", emoji: "🧦" },
    { key: "gift", name: "礼物盒", emoji: "🎁" },
    { key: "envelope", name: "信封", emoji: "✉️" },
    { key: "mittens", name: "手套", emoji: "🧤" },
    { key: "bow", name: "蝴蝶结", emoji: "🎀" },
    { key: "holly", name: "冬青", emoji: "🌿" },
    { key: "pinecone", name: "松果", emoji: "🌰" },
    { key: "house", name: "姜饼屋", emoji: "🏠" },
    { key: "cocoa", name: "热可可", emoji: "☕" },
    { key: "horse", name: "摇马", emoji: "🎠" }
  ];

  // 12 款树顶饰（与 toppers/ 目录一致）
  var TOPPERS = [
    { key: "star", name: "星星", emoji: "⭐" },
    { key: "angel", name: "天使", emoji: "😇" },
    { key: "bell", name: "铃铛", emoji: "🔔" },
    { key: "bow", name: "蝴蝶结", emoji: "🎀" },
    { key: "crown", name: "皇冠", emoji: "👑" },
    { key: "globe", name: "雪花球", emoji: "🌐" },
    { key: "heart", name: "爱心", emoji: "❤️" },
    { key: "moon", name: "月亮", emoji: "🌙" },
    { key: "northstar", name: "北极星", emoji: "🌟" },
    { key: "poinsettia", name: "一品红", emoji: "🌺" },
    { key: "santa-hat", name: "圣诞帽", emoji: "🎅" },
    { key: "snowflake", name: "雪花", emoji: "❄️" }
  ];

  // 16 款树型（与 trees/ 目录一致）
  var TREES = [
    { key: "snow", name: "雪白" },
    { key: "aurora", name: "极光" },
    { key: "candy", name: "糖果" },
    { key: "forest", name: "森林" },
    { key: "gold", name: "金色" },
    { key: "ice", name: "冰霜" },
    { key: "lavender", name: "薰衣草" },
    { key: "midnight", name: "午夜" },
    { key: "mint", name: "薄荷" },
    { key: "nordic", name: "北欧" },
    { key: "rainbow", name: "彩虹" },
    { key: "retro", name: "复古" },
    { key: "rose", name: "玫瑰" },
    { key: "sakura", name: "樱花" },
    { key: "shortcake", name: "草莓蛋糕" },
    { key: "velvet", name: "天鹅绒" }
  ];

  // 6 款场景背景（与 advent/themes/ 目录一致）
  var BACKGROUNDS = [
    { key: "snow-village", name: "雪村" },
    { key: "fireplace", name: "壁炉" },
    { key: "gingerbread", name: "姜饼" },
    { key: "midnight-gold", name: "午夜金" },
    { key: "aurora-globe", name: "极光球" },
    { key: "nutcracker-theatre", name: "胡桃夹子剧院" }
  ];

  function ornamentSrc(key) { return BASE + "ornaments/ornament-" + key + ".webp"; }
  function topperSrc(key) { return BASE + "toppers/topper-" + key + ".webp"; }
  function treeSrc(key) { return BASE + "trees/tree-" + key + ".webp"; }
  function backgroundSrc(key) { return BASE + "advent/themes/" + key + ".webp"; }
  function backgroundThumbSrc(key) { return BASE + "advent/themes/" + key + "-thumb.webp"; }

  function findByKey(list, key) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return list[i];
    }
    return null;
  }

  function ornamentEmoji(key) {
    var o = findByKey(ORNAMENTS, key);
    return o ? o.emoji : "🎄";
  }

  window.CHRISTMAS = {
    ORNAMENTS: ORNAMENTS,
    TOPPERS: TOPPERS,
    TREES: TREES,
    BACKGROUNDS: BACKGROUNDS,
    ornamentSrc: ornamentSrc,
    topperSrc: topperSrc,
    treeSrc: treeSrc,
    backgroundSrc: backgroundSrc,
    backgroundThumbSrc: backgroundThumbSrc,
    ornamentEmoji: ornamentEmoji
  };
})();