/* All exam content lives here. The word list and accent numbers follow the
   teacher's PDF exactly (20 words; accent marks as printed). */
(function () {
  const words = [
    {
      id: "ryokou",
      word: "旅行",
      kana: "りょこう",
      mora: ["りょ", "こ", "う"],
      special: { 0: "yoon", 2: "long" },
      tags: ["yoon", "long"],
      accent: 0,
      romaji: "ryokō",
      meaning: "旅行；旅游",
      tip: "「りょ」挤成一拍，こ→う 再把长音拖一拍。"
    },
    {
      id: "eki",
      word: "駅",
      kana: "えき",
      mora: ["え", "き"],
      special: {},
      tags: [],
      accent: 1,
      romaji: "eki",
      meaning: "车站",
      tip: "第一拍「え」高，第二拍「き」马上落下来。"
    },
    {
      id: "chuugokujin",
      word: "中国人",
      kana: "ちゅうごくじん",
      mora: ["ちゅ", "う", "ご", "く", "じ", "ん"],
      special: { 0: "yoon", 1: "long" },
      tags: ["yoon", "long"],
      accent: 4,
      romaji: "chūgokujin",
      meaning: "中国人",
      tip: "「ちゅ」一拍，う 拖一拍；第 4 拍「く」后音高往下掉。"
    },
    {
      id: "shashin",
      word: "写真",
      kana: "しゃしん",
      mora: ["しゃ", "し", "ん"],
      special: { 0: "yoon" },
      tags: ["yoon"],
      accent: 0,
      romaji: "shashin",
      meaning: "照片",
      tip: "「しゃ」是一拍，别拆成 し＋や；最后的 ん 用鼻子收住。"
    },
    {
      id: "toire",
      word: "トイレ",
      kana: "トイレ",
      mora: ["ト", "イ", "レ"],
      special: {},
      tags: [],
      accent: 1,
      romaji: "toire",
      meaning: "厕所；洗手间",
      tip: "三个音都要短促清楚；第一拍高，后两拍低。"
    },
    {
      id: "namae",
      word: "名前",
      kana: "なまえ",
      mora: ["な", "ま", "え"],
      special: {},
      tags: [],
      accent: 0,
      romaji: "namae",
      meaning: "名字；姓名",
      tip: "な低、ま高、え继续高；不要吞掉最后的 え。"
    },
    {
      id: "pasupooto",
      word: "パスポート",
      kana: "パスポート",
      mora: ["パ", "ス", "ポ", "ー", "ト"],
      special: { 3: "long" },
      tags: ["long"],
      accent: 3,
      romaji: "pasupōto",
      meaning: "护照",
      tip: "ポ→ー 拖满一拍；按②→③拍，第 3 拍「ポ」后下降。"
    },
    {
      id: "kore",
      word: "これ",
      kana: "これ",
      mora: ["こ", "れ"],
      special: {},
      tags: [],
      accent: 0,
      romaji: "kore",
      meaning: "这；这个",
      tip: "こ低、れ高；后面接助词时也保持高。"
    },
    {
      id: "konbini",
      word: "コンビニ",
      kana: "コンビニ",
      mora: ["コ", "ン", "ビ", "ニ"],
      special: {},
      tags: [],
      accent: 0,
      romaji: "konbini",
      meaning: "便利店",
      tip: "ン 要单独占一拍；别读成「空比你」。"
    },
    {
      id: "arigatou",
      word: "ありがとう",
      kana: "ありがとう",
      mora: ["あ", "り", "が", "と", "う"],
      special: { 4: "long" },
      tags: ["long"],
      accent: 2,
      romaji: "arigatō",
      meaning: "谢谢",
      tip: "と→う 拖满一拍；按资料②，あ低→り高→が低→と低→う低。"
    },
    {
      id: "guzzu",
      word: "グッズ",
      kana: "グッズ",
      mora: ["グ", "ッ", "ズ"],
      special: { 1: "sokuon" },
      tags: ["sokuon"],
      accent: 1,
      romaji: "guzzu",
      meaning: "周边商品；纪念品",
      tip: "发完「グ」先停一拍，再放出「ズ」；不是「グズ」。"
    },
    {
      id: "denwa",
      word: "電話",
      kana: "でんわ",
      mora: ["で", "ん", "わ"],
      special: {},
      tags: [],
      accent: 0,
      romaji: "denwa",
      meaning: "电话",
      tip: "で低、ん高、わ高；ん 是一整拍，不能吞。"
    },
    {
      id: "sumaho",
      word: "スマホ",
      kana: "スマホ",
      mora: ["ス", "マ", "ホ"],
      special: {},
      tags: [],
      accent: 0,
      romaji: "sumaho",
      meaning: "智能手机",
      tip: "スマホ 是 smartphone 的缩写，三个音读利落，ス低、マ高、ホ高。"
    },
    {
      id: "byouin",
      word: "病院",
      kana: "びょういん",
      mora: ["びょ", "う", "い", "ん"],
      special: { 0: "yoon", 1: "long" },
      tags: ["yoon", "long"],
      accent: 0,
      romaji: "byōin",
      meaning: "医院",
      tip: "びょ 一拍、う 拖一拍；い 和 ん 还要各占一拍，共 4 拍。"
    },
    {
      id: "sumimasen",
      word: "すみません",
      kana: "すみません",
      mora: ["す", "み", "ま", "せ", "ん"],
      special: {},
      tags: [],
      accent: null,
      romaji: "sumimasen",
      meaning: "不好意思；劳驾；对不起",
      tip: "资料没有标声调：先把 5 拍读顺、读清楚，声调跟老师课堂示范。"
    },
    {
      id: "hoteru",
      word: "ホテル",
      kana: "ホテル",
      mora: ["ホ", "テ", "ル"],
      special: {},
      tags: [],
      accent: 1,
      romaji: "hoteru",
      meaning: "酒店；旅馆",
      tip: "第一拍「ホ」高，后两拍低；不要受英语 hotel 的重音影响。"
    },
    {
      id: "samui",
      word: "寒い",
      kana: "さむい",
      mora: ["さ", "む", "い"],
      special: {},
      tags: [],
      accent: 2,
      romaji: "samui",
      meaning: "冷；寒冷",
      tip: "さ低→む高→い低；第 2 拍后马上落下来。"
    },
    {
      id: "chikatetsu",
      word: "地下鉄",
      kana: "ちかてつ",
      mora: ["ち", "か", "て", "つ"],
      special: {},
      tags: [],
      accent: 0,
      romaji: "chikatetsu",
      meaning: "地铁",
      tip: "四个音一拍都不能省；つ 轻弹舌尖，不要读成「cu」。"
    },
    {
      id: "nigate",
      word: "苦手",
      kana: "にがて",
      mora: ["に", "が", "て"],
      special: {},
      tags: [],
      accent: 0,
      romaji: "nigate",
      meaning: "不擅长；不喜欢；棘手",
      tip: "这是「懒得/不擅长」的意思，读 にがて，不是 くるて。"
    },
    {
      id: "mizu",
      word: "水",
      kana: "みず",
      mora: ["み", "ず"],
      special: {},
      tags: [],
      accent: 2,
      romaji: "mizu",
      meaning: "水",
      tip: "み低、ず高；后面接助词时立刻变低（按资料②）。"
    }
  ];

  const intro = [
    {
      id: "intro-01",
      role: "开场问候",
      required: true,
      jpHtml: "はじめまして。",
      romaji: "Hajimemashite.",
      zh: "初次见面，你好。",
      tip: "第一句就要说。尾音「て」轻轻收住，不要顺手加上「です」。"
    },
    {
      id: "intro-02",
      role: "你的姓名",
      required: true,
      isName: true,
      zh: "我是○○。",
      tip: "燕鑫按日语汉字音读：燕 えん＋鑫 きん → えんきん。想更稳可以只用姓，点「燕」读 えんです。以课堂教的读法为准。"
    },
    {
      id: "intro-03",
      role: "学校 · 年级",
      required: false,
      jpHtml:
        "<ruby>長沙<rt>ちょうさ</rt></ruby><ruby>理工<rt>りこう</rt></ruby><ruby>大学<rt>だいがく</rt></ruby>の<ruby>二年生<rt>にねんせい</rt></ruby>です。",
      romaji: "Chōsa rikō daigaku no ninensei desu.",
      zh: "我是长沙理工大学的大二学生。",
      tip: "长名字别慌，切成块读：ちょうさ｜りこう｜だいがく｜の｜にねんせい｜です。"
    },
    {
      id: "intro-04",
      role: "故乡",
      required: false,
      jpHtml:
        "<ruby>故郷<rt>こきょう</rt></ruby>は<ruby>湖南<rt>こなん</rt></ruby>の<ruby>常徳<rt>じょうとく</rt></ruby>です。",
      romaji: "Kokyō wa Konan no Jōtoku desu.",
      zh: "我的故乡是湖南常德。",
      tip: "按块读：こきょう｜は｜こなん｜の｜じょうとく｜です。「湖南」读 こなん。"
    },
    {
      id: "intro-05",
      role: "你的爱好",
      required: false,
      jpHtml:
        "<ruby>電子工作<rt>でんしこうさく</rt></ruby>と<ruby>筋トレ<rt>きんトレ</rt></ruby>が<ruby>好き<rt>すき</rt></ruby>です。",
      romaji: "Denshi kōsaku to kintore ga suki desu.",
      zh: "我喜欢电子制作和健身。",
      tip: "按块读：でんしこうさく｜と｜きんトレ｜が｜すき｜です。这就是你的个人加分项。"
    },
    {
      id: "intro-06",
      role: "收尾",
      required: true,
      jpHtml:
        '<span class="chunk">どうぞ</span><span class="chunk">よろしく</span><span class="chunk"><ruby>お願い<rt>おねがい</rt></ruby>します</span>。',
      romaji: "Dōzo yoroshiku onegaishimasu.",
      zh: "请多关照，谢谢！",
      tip: "分三段：どうぞ｜よろしく｜おねがいします。就算前面卡住，最后这句也要完整说完。"
    }
  ];

  const nameOptions = [
    { value: "えんきん", slug: "enkin", kanji: "燕鑫", romaji: "Enkin", rubyHtml: "<ruby>燕<rt>えん</rt></ruby><ruby>鑫<rt>きん</rt></ruby>" },
    { value: "えん", slug: "en", kanji: "燕", romaji: "En" },
    { value: "り", slug: "ri", kanji: "李", romaji: "Ri" },
    { value: "おう", slug: "ou", kanji: "王", romaji: "Ō" },
    { value: "ちょう", slug: "chou", kanji: "張", romaji: "Chō" },
    { value: "りゅう", slug: "ryuu", kanji: "劉", romaji: "Ryū" },
    { value: "ちん", slug: "chin", kanji: "陳", romaji: "Chin" },
    { value: "よう", slug: "you", kanji: "楊", romaji: "Yō" },
    { value: "こう", slug: "kou", kanji: "黄", romaji: "Kō" },
    { value: "しゅう", slug: "shuu", kanji: "周", romaji: "Shū" },
    { value: "ご", slug: "go", kanji: "呉", romaji: "Go" },
    { value: "そん", slug: "son", kanji: "孫", romaji: "Son" }
  ];

  const tagLabels = {
    long: "长音",
    sokuon: "促音",
    yoon: "拗音"
  };

  window.GOKAKU_DATA = { words, intro, nameOptions, tagLabels };
})();
