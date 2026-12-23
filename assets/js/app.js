/* 合格电台 GOKAKU FM — all interactions, no dependencies. */
(function () {
  "use strict";

  var DATA = window.GOKAKU_DATA;
  if (!DATA) {
    console.error("GOKAKU_DATA is missing. Check assets/js/data.js.");
    return;
  }

  var words = DATA.words;
  var intro = DATA.intro;
  var nameOptions = DATA.nameOptions;
  var tagLabels = DATA.tagLabels;
  var wordById = new Map(words.map(function (w) { return [w.id, w]; }));
  var wordNumber = new Map(words.map(function (w, i) { return [w.id, i + 1]; }));
  var CIRCLED = ["⓪", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];
  var STORAGE_KEY = "gokaku-fm-v1";

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function escapeAttr(value) { return escapeHtml(value); }
  function icon(name) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>'; }
  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  var PLAY_ICO = '<span class="play-ico" aria-hidden="true">' + icon("play") + "</span>";
  var EQ = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';

  /* ------------------------------------------------------------------------
     state + persistence
     ------------------------------------------------------------------------ */
  var DEFAULTS = {
    mastered: {},
    introDone: {},
    clinicDone: false,
    speed: "normal",
    introMode: "full",
    nameValue: "えんきん",
    nameSlug: "enkin",
    nameKanji: "燕鑫",
    nameRomaji: "Enkin",
    nameChosen: false,
    lastExam: null,
    examAttempts: 0
  };
  var storageWarned = false;

  function readState() {
    var parsed = null;
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) parsed = JSON.parse(raw);
    } catch (err) {
      storageWarned = true;
    }
    var s = Object.assign({}, DEFAULTS, parsed && typeof parsed === "object" ? parsed : {});
    s.mastered = (s.mastered && typeof s.mastered === "object") ? s.mastered : {};
    s.introDone = (s.introDone && typeof s.introDone === "object") ? s.introDone : {};
    var validWordIds = new Set(words.map(function (w) { return w.id; }));
    var validIntroIds = new Set(intro.map(function (l) { return l.id; }));
    s.mastered = Object.fromEntries(Object.keys(s.mastered).filter(function (id) { return validWordIds.has(id) && s.mastered[id]; }).map(function (id) { return [id, true]; }));
    s.introDone = Object.fromEntries(Object.keys(s.introDone).filter(function (id) { return validIntroIds.has(id) && s.introDone[id]; }).map(function (id) { return [id, true]; }));
    s.clinicDone = !!s.clinicDone;
    s.speed = s.speed === "slow" ? "slow" : "normal";
    s.introMode = s.introMode === "core" ? "core" : "full";
    /* v1 shipped with 李 as a placeholder. Move untouched old saves to the
       owner's name, while keeping any explicit later choice. */
    if (parsed && parsed.nameChosen !== true && s.nameValue === "り") {
      s.nameValue = DEFAULTS.nameValue;
    }
    s.nameChosen = s.nameChosen === true;
    if (typeof s.nameValue !== "string" || !/^[ぁ-ゖー]{1,6}$/.test(s.nameValue)) {
      s.nameValue = DEFAULTS.nameValue;
    }
    var option = nameOptions.find(function (o) { return o.value === s.nameValue; });
    if (option) {
      s.nameSlug = option.slug;
      s.nameKanji = option.kanji;
      s.nameRomaji = option.romaji;
    } else {
      s.nameSlug = null;
      s.nameKanji = null;
      s.nameRomaji = s.nameValue;
    }
    if (!s.lastExam || typeof s.lastExam.score !== "number" || typeof s.lastExam.total !== "number") s.lastExam = null;
    s.examAttempts = (typeof s.examAttempts === "number" && isFinite(s.examAttempts)) ? s.examAttempts : 0;
    return s;
  }
  var state = readState();

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      if (!storageWarned) {
        storageWarned = true;
        showToast("浏览器未允许本地保存进度，本次打开仍可正常使用。", true);
      }
    }
  }

  var toastTimer = null;
  function showToast(message, isError) {
    var toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle("is-error", !!isError);
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.classList.remove("is-visible"); }, 3200);
  }

  /* ------------------------------------------------------------------------
     accent + markup helpers
     ------------------------------------------------------------------------ */
  function accentSymbol(a) { return a === null || a === undefined ? "–" : (CIRCLED[a] || String(a)); }
  function accentKind(a) {
    if (a === null || a === undefined) return "未标声调";
    if (a === 0) return "平板型";
    if (a === 1) return "头高型";
    return "声调";
  }
  function accentTitle(a) {
    if (a === null || a === undefined) return "资料未标声调，请跟课堂示范。";
    if (a === 0) return "声调 ⓪ 平板型：第一拍低，之后保持高；后接助词也不下降。";
    if (a === 1) return "声调 ① 头高型：第一拍高，第二拍起降下来。";
    return "声调 " + accentSymbol(a) + "：第一拍低，高音持续到第 " + a + " 拍，下一拍降下来。";
  }
  function pitchOf(w, i) {
    if (w.accent === null || w.accent === undefined) return "none";
    if (w.mora[i] === "ッ") return "pause";
    if (w.accent === 0) return i === 0 ? "low" : "high";
    if (w.accent === 1) return i === 0 ? "high" : "low";
    return (i > 0 && i < w.accent) ? "high" : "low";
  }
  function pitchLabel(p) {
    return p === "high" ? "高" : p === "low" ? "低" : p === "pause" ? "停1拍" : "按示范";
  }
  function accentBadge(error, a) {
    var cls = "accent-badge" + (a === null ? " is-unmarked" : "");
    return '<span class="' + cls + '" title="' + escapeAttr(accentTitle(a)) + '"><span class="accent-symbol">' + accentSymbol(a) + "</span>" + accentKind(a) + "</span>";
  }
  function audioButton(opts) {
    var cls = opts.className || "btn btn-soft";
    var speed = opts.speed ? ' data-audio-speed="' + opts.speed + '"' : "";
    var pressed = opts.pressed ? "true" : "false";
    return '<button type="button" class="' + cls + ' audio-btn" data-audio-kind="' + opts.kind + '" data-audio-id="' + opts.id + '"' + speed +
      ' data-audio-label="' + escapeAttr(opts.label || "") + '" data-audio-sub="' + escapeAttr(opts.sub || "") + '" aria-pressed="' + pressed + '">' +
      PLAY_ICO + EQ + '<span class="btn-text">' + escapeHtml(opts.text || "播放") + "</span></button>";
  }

  function moraMarkup(w) {
    return w.mora.map(function (m, i) {
      var p = pitchOf(w, i);
      var special = w.special && w.special[i];
      var cls = "mora is-" + p + (special ? " is-" + special : "");
      var badge = special ? '<span class="mora-badge">' + tagLabels[special] + "</span>" : "";
      var aria = m + "，" + (special ? tagLabels[special] + "，" : "") + pitchLabel(p) + "，点按听整个词";
      return '<button type="button" class="' + cls + '" data-audio-kind="word" data-audio-id="' + w.id + '" data-audio-speed="normal" data-audio-label="单词 · ' +
        escapeAttr(w.word) + ' · 常速" data-audio-sub="' + escapeAttr(w.kana + " " + accentSymbol(w.accent) + " · " + w.meaning) +
        '" data-mora-index="' + i + '" aria-label="' + escapeAttr(aria) + '" aria-pressed="false">' + badge +
        '<span class="mora-char">' + m + '</span><span class="mora-pitch">' + pitchLabel(p) + "</span></button>";
    }).join("");
  }
  function examMoraMarkup(w) {
    return w.mora.map(function (m, i) {
      var p = pitchOf(w, i);
      var hz = p === "high" ? "高" : p === "low" ? "低" : p === "pause" ? "停" : "读";
      return '<span class="exam-mora is-' + p + '"><span class="char">' + m + '</span><span class="hz">' + hz + "</span></span>";
    }).join("");
  }
  function wrongMoraMarkup(w) {
    return w.mora.map(function (m, i) {
      var p = pitchOf(w, i);
      var hz = p === "high" ? "高" : p === "low" ? "低" : p === "pause" ? "停" : "读";
      return '<span class="wrong-mora is-' + p + '">' + m + "<small>" + hz + "</small></span>";
    }).join("");
  }
  function wordSpeakSub(w, speedLabel) {
    return w.kana + " " + accentSymbol(w.accent) + " · " + w.meaning;
  }

  /* ------------------------------------------------------------------------
     audio player + dock
     ------------------------------------------------------------------------ */
  var audioEl = new Audio();
  audioEl.preload = "auto";
  var player = { key: null, meta: null, status: "idle", queue: null };

  function readMeta(el) {
    if (!el || !el.dataset) return null;
    var kind = el.dataset.audioKind;
    var id = el.dataset.audioId;
    if (!kind || !id) return null;
    return {
      kind: kind,
      id: id,
      speed: el.dataset.audioSpeed || state.speed,
      title: el.dataset.audioLabel || "",
      sub: el.dataset.audioSub || ""
    };
  }
  function keyFor(meta) { return meta.kind + ":" + meta.id + ":" + meta.speed; }
  function srcFor(meta) {
    var folder = meta.kind === "word" ? "words" : meta.kind === "clinic" ? "clinic" : "intro";
    var file = meta.kind === "name" ? "name-" + meta.id : meta.id;
    return "assets/audio/" + folder + "/" + file + "_" + meta.speed + ".mp3";
  }
  function clipMeta(kind, id, label, sub, speed) {
    return { kind: kind, id: id, speed: speed || state.speed, title: label, sub: sub || "" };
  }
  function wordMeta(w, speed) {
    var sp = speed === "slow" ? "慢速" : "常速";
    return { kind: "word", id: w.id, speed: speed, title: "单词 · " + w.word + " · " + sp, sub: w.kana + " " + accentSymbol(w.accent) + " · " + w.meaning };
  }
  function introLineMeta(line) {
    if (line.isName) {
      var opt = nameOptions.find(function (o) { return o.slug === state.nameSlug; });
      if (!opt) return null;
      return clipMeta("name", opt.slug, "自我介绍 · " + line.role, state.nameValue + "です。");
    }
    return clipMeta("intro", line.id, "自我介绍 · " + line.role, line.romaji + " · " + line.zh);
  }
  function syncSpeedUI() {
    $$("[data-set-speed]").forEach(function (btn) {
      var on = btn.dataset.setSpeed === state.speed;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function syncPlayerUI() {
    $$("[data-audio-kind]").forEach(function (btn) {
      var key = btn.dataset.audioKind + ":" + btn.dataset.audioId + ":" + (btn.dataset.audioSpeed || state.speed);
      var active = player.key === key && (player.status === "playing" || player.status === "paused" || player.status === "loading");
      var playing = active && player.status === "playing";
      var paused = active && player.status === "paused";
      btn.classList.toggle("is-playing", playing);
      btn.classList.toggle("is-paused", paused);
      btn.setAttribute("aria-pressed", playing ? "true" : "false");
    });

    $$("#introLines .script-line").forEach(function (line) {
      var key = null;
      if (line.dataset.lineId === "intro-02") {
        var nameBtn = $('[data-audio-kind="name"]', line);
        if (nameBtn) key = "name:" + nameBtn.dataset.audioId + ":" + (nameBtn.dataset.audioSpeed || state.speed);
      } else {
        key = "intro:" + line.dataset.lineId + ":" + state.speed;
      }
      var active = !!key && key === player.key && (player.status === "playing" || player.status === "paused" || player.status === "loading");
      line.classList.toggle("is-speaking", active);
    });

    var allBtn = $("#introPlayAllBtn");
    if (allBtn) {
      var queueActive = !!(player.queue && player.queue.id === "intro");
      var qPlaying = queueActive && player.status === "playing";
      var qPaused = queueActive && player.status === "paused";
      allBtn.classList.toggle("is-playing", qPlaying);
      allBtn.classList.toggle("is-paused", qPaused);
      allBtn.setAttribute("aria-pressed", qPlaying ? "true" : "false");
      var allLabel = $("#introPlayAllLabel");
      if (allLabel) allLabel.textContent = qPlaying ? "暂停连播" : qPaused ? "继续连播" : "整段连播";
    }

    var dock = $("#audioDock");
    if (dock) {
      var dockActive = !!player.meta && (player.status === "playing" || player.status === "paused" || player.status === "loading");
      dock.hidden = !dockActive;
      document.body.classList.toggle("audio-active", dockActive);
      dock.classList.toggle("is-paused", player.status === "paused");
      if (dockActive) {
        var label = player.queue
          ? player.queue.label + " · " + (player.queue.index + 1) + "/" + player.queue.items.length
          : (player.meta.title || "正在播放");
        if (player.status === "paused") label = "已暂停 · " + label;
        if (player.status === "loading") label = "正在准备 · " + label;
        var dl = $("#dockLabel"); var ds = $("#dockSub"); var dt = $("#dockToggle");
        if (dl) dl.textContent = label;
        if (ds) ds.textContent = player.meta.sub || "";
        if (dt) {
          dt.title = player.status === "paused" ? "点击继续播放" : "点击暂停";
          dt.setAttribute("aria-label", player.status === "paused" ? "继续播放当前音频" : "暂停当前音频");
        }
      }
    }
  }

  function playFailure(meta, key) {
    if (player.key !== key) return;
    player.status = "idle";
    player.queue = null;
    syncPlayerUI();
    showToast("这段音频没播出来。请确认 assets/audio 文件夹完整，再点一次试试。", true);
  }

  function startMeta(meta) {
    var key = keyFor(meta);
    player.key = key;
    player.meta = meta;
    player.status = "loading";
    try { audioEl.pause(); } catch (err) { /* noop */ }
    audioEl.src = srcFor(meta);
    try { audioEl.currentTime = 0; } catch (err) { /* noop */ }
    syncPlayerUI();
    var promise = audioEl.play();
    if (promise && typeof promise.then === "function") {
      promise.then(function () {
        if (player.key === key && player.status === "loading") {
          player.status = "playing";
          syncPlayerUI();
        }
      }).catch(function (err) {
        if (player.key === key && player.status === "loading") {
          if (err && (err.name === "AbortError" || err.name === "NotAllowedError")) {
            // A new clip was requested, or autoplay policy stopped it. A fresh click is needed.
            if (err.name === "NotAllowedError") {
              player.status = "idle";
              player.queue = null;
              syncPlayerUI();
              showToast("浏览器拦住了这次播放，请再点一次播放按钮。", true);
            }
          } else {
            playFailure(meta, key);
          }
        }
      });
    }
  }

  function togglePlayback() {
    if (player.status === "playing") {
      audioEl.pause();
      player.status = "paused";
      syncPlayerUI();
    } else if (player.status === "paused" && player.key) {
      var key = player.key;
      var promise = audioEl.play();
      if (promise && typeof promise.then === "function") {
        promise.then(function () {
          if (player.key === key && player.status === "paused") {
            player.status = "playing";
            syncPlayerUI();
          }
        }).catch(function () { playFailure(player.meta, key); });
      }
    }
  }

  function stopClip() {
    try { audioEl.pause(); audioEl.currentTime = 0; } catch (err) { /* noop */ }
    player.status = "idle";
    player.key = null;
    player.meta = null;
    player.queue = null;
    syncPlayerUI();
  }

  function playClip(meta) {
    if (!meta) return;
    if (recorder.status === "recording") stopRecording();
    var key = keyFor(meta);
    if (player.key === key && (player.status === "playing" || player.status === "paused" || player.status === "loading")) {
      if (player.status !== "loading") togglePlayback();
      return;
    }
    player.queue = null;
    startMeta(meta);
  }

  function handleAudioEnded() {
    var queue = player.queue;
    if (queue && queue.index < queue.items.length - 1) {
      queue.index += 1;
      startMeta(queue.items[queue.index]);
      return;
    }
    player.status = "idle";
    player.queue = null;
    syncPlayerUI();
  }
  audioEl.addEventListener("ended", handleAudioEnded);

  function stopIntroAudioIfAny() {
    if ((player.queue && player.queue.id === "intro") ||
        (player.meta && (player.meta.kind === "intro" || player.meta.kind === "name"))) {
      stopClip();
    }
  }

  /* ------------------------------------------------------------------------
     WORD STATION
     ------------------------------------------------------------------------ */
  var wordFilter = "all";
  var wordQuery = "";
  var filterLabels = { all: "全部", unmastered: "待掌握", long: "长音", sokuon: "促音", yoon: "拗音" };
  var wordGrid = $("#wordGrid");
  var wordEmpty = $("#wordEmpty");
  var wordSearch = $("#wordSearch");

  function wordMatchesFilter(w) {
    if (wordFilter === "all") return true;
    if (wordFilter === "unmastered") return !state.mastered[w.id];
    return w.tags.indexOf(wordFilter) !== -1;
  }
  function wordMatchesQuery(w) {
    var q = wordQuery.trim().toLowerCase();
    if (!q) return true;
    return (w.word + " " + w.kana + " " + w.romaji + " " + w.meaning).toLowerCase().indexOf(q) !== -1;
  }
  function wordCardMarkup(w) {
    var done = !!state.mastered[w.id];
    var tags = w.tags.length
      ? w.tags.map(function (t) { return '<span class="tag tag-' + t + '">' + tagLabels[t] + "</span>"; }).join("")
      : '<span class="tag tag-plain">无特殊音拍</span>';
    var number = pad2(wordNumber.get(w.id));
    return '<article class="word-card' + (done ? " is-mastered" : "") + '" data-word-card="' + w.id + '" aria-labelledby="wordTitle-' + w.id + '">' +
      '<div class="word-card-top"><div class="word-head-meta" style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">' +
      '<span class="word-index">WORD ' + number + "</span>" + accentBadge(null, w.accent) + "</div>" +
      '<button type="button" class="master-btn' + (done ? " is-mastered" : "") + '" data-master-toggle="' + w.id + '" aria-pressed="' + (done ? "true" : "false") + '" title="' + (done ? "点击改回待掌握" : "我听会了，标为已掌握") + '"><span class="master-box">' + icon("check") + "</span><span>" + (done ? "已掌握" : "会了") + "</span></button></div>" +
      '<div class="word-core"><h3 class="word-kanji" id="wordTitle-' + w.id + '" lang="ja">' + w.word + '</h3><p class="word-kana" lang="ja">' + w.kana + "</p>" +
      '<p class="word-romaji"><span>' + w.romaji + '</span><span class="rp-dot" aria-hidden="true">●</span><span class="zh">' + w.meaning + "</span></p></div>" +
      '<div class="tag-row">' + tags + "</div>" +
      '<div class="mora-panel"><div class="mora-label"><strong>分拍跟读</strong><span>点任一拍 · 听整个词的常速</span></div><div class="mora-row">' + moraMarkup(w) + "</div></div>" +
      '<p class="word-tip"><span class="tip-label">老师说</span><span>' + w.tip + "</span></p>" +
      '<div class="card-actions">' +
      audioButton({ kind: "word", id: w.id, speed: "normal", label: "单词 · " + w.word + " · 常速", sub: wordSpeakSub(w), text: "常速", className: "btn btn-primary" }) +
      audioButton({ kind: "word", id: w.id, speed: "slow", label: "单词 · " + w.word + " · 慢速", sub: wordSpeakSub(w), text: "慢速", className: "btn btn-soft" }) +
      '<span class="card-actions-hint">先听 → 再跟 → 再自评</span></div></article>';
  }

  function updateWordStats() {
    var mastered = words.filter(function (w) { return !!state.mastered[w.id]; }).length;
    var el = $("#wordsMasteredCount"); if (el) el.textContent = String(mastered);
    var note = $("#wordsStatNote");
    if (note) {
      if (mastered === 0) note.textContent = "先听，再开口，再点「会了」";
      else if (mastered < words.length) note.textContent = "一次只拿下一个词，别贪多";
      else note.textContent = "20 个词都拿下了，去随机口试验一验";
    }
    var un = $("#filterUnmasteredCount"); if (un) un.textContent = String(words.length - mastered);
  }

  function renderWordGrid() {
    var filtered = words.filter(function (w) { return wordMatchesFilter(w) && wordMatchesQuery(w); });
    wordGrid.innerHTML = filtered.map(wordCardMarkup).join("");
    wordGrid.hidden = filtered.length === 0;
    wordEmpty.hidden = filtered.length !== 0;

    $$("[data-word-filter]").forEach(function (btn) {
      var on = btn.dataset.wordFilter === wordFilter;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var count = $("#wordResultCount");
    if (count) {
      var q = wordQuery.trim();
      if (wordFilter === "all" && !q) count.textContent = "显示全部 20 个词";
      else count.textContent = "筛选「" + filterLabels[wordFilter] + "」" + (q ? " · 搜索「" + q + "」" : "") + " · " + filtered.length + " 个词";
    }
    if (filtered.length === 0) {
      var msg = $("#wordEmptyText");
      var qq = wordQuery.trim();
      if (msg) {
        if (qq) msg.textContent = "没有找到包含「" + qq + "」的词。试试输入汉字、假名或中文释义。";
        else if (wordFilter === "unmastered") msg.textContent = "20 个词都已经被你标成「已掌握」了。去随机口试抽 10 题验一验吧。";
        else msg.textContent = "这个筛选下暂时没有词，换一个筛选条件再看看。";
      }
    }
    updateWordStats();
    syncPlayerUI();
  }

  function toggleMaster(id) {
    var w = wordById.get(id);
    if (!w) return;
    var wasDone = !!state.mastered[id];
    if (wasDone) delete state.mastered[id]; else state.mastered[id] = true;
    saveState();
    renderWordGrid();
    updateProgressUI();
    showToast(wasDone ? "「" + w.word + "」已改回待掌握。" : "「" + w.word + "」会了！待掌握还剩 " + (words.length - Object.keys(state.mastered).length) + " 个。");
    var next = wordGrid.querySelector('[data-master-toggle="' + id + '"]');
    if (next) next.focus({ preventScroll: true });
    else {
      var first = wordGrid.querySelector("[data-master-toggle]");
      if (first) first.focus({ preventScroll: true });
      else if (wordSearch) wordSearch.focus({ preventScroll: true });
    }
  }
  function clearWordFilters() {
    wordFilter = "all";
    wordQuery = "";
    if (wordSearch) wordSearch.value = "";
    renderWordGrid();
  }

  /* ------------------------------------------------------------------------
     PRONUNCIATION CLINIC
     ------------------------------------------------------------------------ */
  var PITCH_SAMPLES = [
    { accent: 0, id: "shashin", kind: "平板型" },
    { accent: 1, id: "eki", kind: "头高型" },
    { accent: 2, id: "arigatou", kind: "中高型" },
    { accent: 3, id: "pasupooto", kind: "中高型" },
    { accent: 4, id: "chuugokujin", kind: "中高型" }
  ];
  function renderPitchPatterns() {
    var wrap = $("#pitchPatterns");
    if (!wrap) return;
    wrap.innerHTML = PITCH_SAMPLES.map(function (s) {
      var w = wordById.get(s.id);
      var dots = w.mora.map(function (_, i) {
        return '<span class="pattern-dot ' + (pitchOf(w, i) === "high" ? "high" : "low") + '"></span>';
      }).join("");
      var desc = s.accent === 0
        ? "第一拍低，之后都高；接助词也不降。"
        : s.accent === 1
          ? "第一拍高，从第二拍开始降。"
          : "首拍低，高到第 " + s.accent + " 拍，下一拍降。";
      return '<div class="pattern-card" data-accent="' + s.accent + '">' +
        '<div class="pattern-head"><span class="pattern-num">' + s.accent + '</span><span>' + s.kind + "</span></div>" +
        '<div class="pattern-dots" role="img" aria-label="' + w.kana + " 的声调：" + w.mora.map(function (_, i) { return pitchLabel(pitchOf(w, i)); }).join("、") + '">' + dots + "</div>" +
        '<p class="pattern-desc">' + desc + "</p>" +
        '<button type="button" class="pattern-example" data-audio-kind="word" data-audio-id="' + w.id + '" data-audio-label="声调示例 · ' + w.word + "（" + accentSymbol(s.accent) + '）" data-audio-sub="' + escapeAttr(w.kana + " · " + w.meaning) + '" aria-pressed="false">' +
        '<span class="example-jp" lang="ja">' + w.word + '</span><span class="example-kana" lang="ja">' + w.kana + "</span>" + PLAY_ICO + EQ + "</button></div>";
    }).join("");
  }

  function updateClinicDoneUI() {
    var btn = $("#clinicDoneBtn");
    if (!btn) return;
    var done = !!state.clinicDone;
    btn.classList.toggle("is-done", done);
    btn.setAttribute("aria-pressed", done ? "true" : "false");
    var label = $("#clinicDoneLabel");
    if (label) label.textContent = done ? "已打卡 · 点此撤销" : "我分清这些陷阱了";
  }
  function toggleClinicDone() {
    state.clinicDone = !state.clinicDone;
    saveState();
    updateProgressUI();
    showToast(state.clinicDone ? "发音诊所打卡成功。下一站：二十词电台。" : "已撤销发音诊所打卡。");
  }

  function setSpeed(speed) {
    if (speed !== "normal" && speed !== "slow") return;
    if (state.speed === speed) { syncSpeedUI(); return; }
    state.speed = speed;
    saveState();
    stopClip();
    syncSpeedUI();
    syncPlayerUI();
  }

  /* ------------------------------------------------------------------------
     INTRO STUDIO
     ------------------------------------------------------------------------ */
  var introLines = $("#introLines");

  function normalizeKanaInput(raw) {
    return (raw || "").trim();
  }
  function shownIntroLines() {
    return state.introMode === "core" ? intro.filter(function (l) { return l.required; }) : intro;
  }
  function nameEditorMarkup() {
    var active = state.nameSlug;
    var chips = nameOptions.map(function (o) {
      var on = o.slug === active;
      return '<button type="button" class="name-chip' + (on ? " is-active" : "") + '" data-name-slug="' + o.slug + '" aria-pressed="' + (on ? "true" : "false") + '" title="' + o.kanji + " · " + o.value + '"><span aria-hidden="true">' + o.value + "</span><small>" + o.kanji + "</small></button>";
    }).join("");
    return '<div class="name-editor">' +
      '<div class="name-editor-title">你的姓名读音 <small>燕鑫或只姓燕，点选即可 · 都有范读</small></div>' +
      '<div class="name-quick" role="group" aria-label="日语姓名与姓氏读音">' + chips + "</div>" +
      '<form class="name-form" novalidate>' +
      '<label for="nameReadingInput">或输入平假名读音</label>' +
      '<input id="nameReadingInput" class="name-input" type="text" lang="ja" inputmode="text" maxlength="6" placeholder="例：えん、たなか" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="nameReadingNote nameReadingError">' +
      '<button type="submit" class="name-apply">换上去</button>' +
      '<p class="name-error" id="nameReadingError" role="alert" hidden></p>' +
      "</form>" +
      '<p class="name-note" id="nameReadingNote">输入 1–6 个平假名，例如 えん、たなか。自定义读音只显示、无范读；不确定时先问老师，别把中文拼音当日语读。</p>' +
      "</div>";
  }

  function introLineMarkup(line, displayIndex) {
    var done = !!state.introDone[line.id];
    var isName = !!line.isName;
    var jpHtml = line.jpHtml || "";
    var romaji = line.romaji || "";
    var zh = line.zh || "";
    var listen = "";
    var editor = "";
    var audioMeta = null;
    if (isName) {
      var opt = nameOptions.find(function (o) { return o.slug === state.nameSlug; });
      if (opt) {
        jpHtml = (opt.rubyHtml || ("<ruby>" + escapeHtml(opt.kanji) + "<rt>" + escapeHtml(state.nameValue) + "</rt></ruby>")) + "です。";
        romaji = opt.romaji + " desu.";
        zh = "我是" + opt.kanji + "（" + state.nameValue + "）。";
        audioMeta = introLineMeta(line);
        listen = audioButton({ kind: "name", id: opt.slug, label: audioMeta.title, sub: audioMeta.sub, text: "听这句", className: "btn btn-primary" });
      } else {
        jpHtml = '<span lang="ja">' + escapeHtml(state.nameValue) + "</span>です。";
        romaji = "";
        zh = "我是「" + state.nameValue + "」。";
        listen = '<span class="audio-unavailable">自定义读音暂无范读 · 请按课堂示范</span>';
      }
      editor = nameEditorMarkup();
    } else {
      audioMeta = introLineMeta(line);
      listen = audioButton({ kind: "intro", id: line.id, label: audioMeta.title, sub: audioMeta.sub, text: "听这句", className: "btn btn-primary" });
    }
    var kindBadge = line.required ? '<span class="line-kind is-required">必说</span>' : '<span class="line-kind is-bonus">加分</span>';
    return '<article class="script-line ' + (line.required ? "is-required" : "is-optional") + (done ? " is-done" : "") + '" data-line-id="' + line.id + '">' +
      '<div class="line-rail"><span class="line-no">' + pad2(displayIndex + 1) + '</span><span class="line-role">' + line.role + "</span>" + kindBadge + "</div>" +
      '<div class="line-main">' +
      '<p class="line-jp" lang="ja">' + jpHtml + "</p>" +
      '<div class="line-aux">' + (romaji ? '<span class="line-romaji">' + escapeHtml(romaji) + "</span>" : "") + '<span class="line-zh">' + escapeHtml(zh) + "</span></div>" +
      '<p class="line-tip"><span class="tip-label">发音提示</span><span>' + escapeHtml(line.tip) + "</span></p>" +
      editor +
      '<div class="line-controls">' + listen +
      '<button type="button" class="done-btn' + (done ? " is-done" : "") + '" data-intro-check="' + line.id + '" aria-pressed="' + (done ? "true" : "false") + '"><span class="done-box">' + icon("check") + '</span><span class="done-text">' + (done ? "已打卡" : "我能说了") + "</span></button>" +
      "</div></div></article>";
  }

  function renderIntro() {
    var shown = shownIntroLines();
    introLines.innerHTML = shown.map(function (line) { return introLineMarkup(line, shown.indexOf(line)); }).join("");
    $$("[data-intro-mode]").forEach(function (btn) {
      var on = btn.dataset.introMode === state.introMode;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var hint = $("#introModeHint");
    if (hint) {
      hint.textContent = state.introMode === "core"
        ? "急救版：只显示必说三句（问候、姓名、收尾）。先把它们练到不卡壳。"
        : "完整版：必说的三句是保底，加分句按你的经历定制；时间紧就先背保底三句。";
    }
    syncPlayerUI();
  }

  function updateIntroStats() {
    var required = intro.filter(function (l) { return l.required; });
    var done = required.filter(function (l) { return !!state.introDone[l.id]; }).length;
    var el = $("#introMasteredCount"); if (el) el.textContent = String(done);
  }
  function updateIntroCheckUI(btn, done) {
    btn.classList.toggle("is-done", done);
    btn.setAttribute("aria-pressed", done ? "true" : "false");
    var text = $(".done-text", btn); if (text) text.textContent = done ? "已打卡" : "我能说了";
    var line = btn.closest(".script-line"); if (line) line.classList.toggle("is-done", done);
  }
  function toggleIntroCheck(btn) {
    var id = btn.dataset.introCheck;
    if (!id) return;
    var next = !state.introDone[id];
    if (next) state.introDone[id] = true; else delete state.introDone[id];
    saveState();
    updateIntroCheckUI(btn, next);
    updateProgressUI();
  }
  function setIntroMode(mode) {
    if (mode !== "core" && mode !== "full") return;
    if (state.introMode === mode) return;
    stopIntroAudioIfAny();
    state.introMode = mode;
    saveState();
    renderIntro();
    updateProgressUI();
  }
  function chooseName(slug, focusAfter) {
    var opt = nameOptions.find(function (o) { return o.slug === slug; });
    if (!opt) return;
    stopIntroAudioIfAny();
    state.nameValue = opt.value;
    state.nameSlug = opt.slug;
    state.nameKanji = opt.kanji;
    state.nameRomaji = opt.romaji;
    state.nameChosen = true;
    saveState();
    renderIntro();
    updateProgressUI();
    if (focusAfter !== false) {
      var chip = introLines.querySelector('[data-name-slug="' + slug + '"]');
      if (chip) chip.focus({ preventScroll: true });
    }
    showToast("好了，现在是「" + opt.value + "です。」");
  }
  function handleNameSubmit(event) {
    var form = event.target.closest(".name-form");
    if (!form) return;
    event.preventDefault();
    var input = $(".name-input", form);
    var error = $(".name-error", form);
    var raw = normalizeKanaInput(input.value);
    function fail(message) {
      error.hidden = false;
      error.textContent = message;
      input.classList.add("is-invalid");
      input.setAttribute("aria-invalid", "true");
      input.focus();
    }
    if (!raw) { fail("先输入你的姓氏平假名读音，例如：り。"); return; }
    if (!/^[ぁ-ゖー]{1,6}$/.test(raw)) { fail("请只输入平假名读音（1–6 个假名），例如：り、たなか。不要输入汉字或拉丁字母。"); return; }
    var opt = nameOptions.find(function (o) { return o.value === raw; });
    stopIntroAudioIfAny();
    state.nameValue = raw;
    state.nameSlug = opt ? opt.slug : null;
    state.nameKanji = opt ? opt.kanji : null;
    state.nameRomaji = opt ? opt.romaji : raw;
    state.nameChosen = true;
    saveState();
    renderIntro();
    updateProgressUI();
    if (opt) {
      var chip = introLines.querySelector('[data-name-slug="' + opt.slug + '"]');
      if (chip) chip.focus({ preventScroll: true });
    } else {
      var newInput = $(".name-input", introLines);
      if (newInput) newInput.focus({ preventScroll: true });
      showToast("已换成「" + raw + "です。」自定义读音暂无范读。");
    }
  }
  function playIntroSequence() {
    if (player.queue && player.queue.id === "intro" && (player.status === "playing" || player.status === "paused" || player.status === "loading")) {
      if (player.status !== "loading") togglePlayback();
      return;
    }
    var items = [];
    var skippedName = false;
    shownIntroLines().forEach(function (line) {
      var meta = introLineMeta(line);
      if (meta) items.push(meta); else if (line.isName) skippedName = true;
    });
    if (!items.length) { showToast("没有可以连播的范读。", true); return; }
    if (recorder.status === "recording") stopRecording();
    player.queue = {
      id: "intro",
      label: state.introMode === "core" ? "自我介绍 · 保底连播" : "自我介绍 · 整段连播",
      items: items,
      index: 0
    };
    if (skippedName) showToast("自定义姓氏暂无范读，连播会跳过姓名句。");
    startMeta(items[0]);
  }

  /* ------------------------------------------------------------------------
     RECORDING (memory-only; never uploaded)
     ------------------------------------------------------------------------ */
  var recordBtn = $("#recordBtn");
  var recordLabel = $("#recordLabel");
  var recordTimer = $("#recordTimer");
  var recordHelp = $("#recordHelp");
  var recordPlayback = $("#recordPlayback");
  var recordFallback = $("#recordFallback");
  var recorder = {
    mediaRecorder: null,
    stream: null,
    chunks: [],
    status: "idle",
    startedAt: 0,
    tickId: null,
    requestSeq: 0,
    objectUrl: null,
    supported: !!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function" && window.MediaRecorder)
  };

  function resetRecordButtonUI() {
    recordBtn.disabled = false;
    recordBtn.classList.remove("is-recording");
    recordBtn.setAttribute("aria-pressed", "false");
    recordBtn.removeAttribute("aria-label");
  }
  function releaseRecorderStream() {
    if (recorder.stream) {
      try { recorder.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (err) { /* noop */ }
    }
    recorder.stream = null;
  }
  function stopRecorderTick() {
    if (recorder.tickId) { window.clearInterval(recorder.tickId); recorder.tickId = null; }
  }
  function recordFailure(message) {
    releaseRecorderStream();
    recorder.mediaRecorder = null;
    recorder.status = "idle";
    recorder.chunks = [];
    stopRecorderTick();
    resetRecordButtonUI();
    recordLabel.textContent = "开始录音";
    recordHelp.classList.add("is-error");
    recordHelp.textContent = message;
  }

  async function startRecording() {
    if (recorder.status === "recording") { stopRecording(); return; }
    if (recorder.status !== "idle") return;
    if (!recorder.supported) {
      recordHelp.classList.add("is-error");
      recordHelp.textContent = "这个打开方式不支持录音。可以改用「启动网站.cmd」打开，或直接拿手机录音机跟读。";
      return;
    }
    stopClip();
    try { recordPlayback.pause(); } catch (err) { /* noop */ }
    recordHelp.classList.remove("is-error");
    recordPlayback.hidden = true;
    recorder.status = "starting";
    recordBtn.disabled = true;
    recordLabel.textContent = "正在准备…";
    recordHelp.textContent = "正在请求麦克风权限，请在浏览器里点「允许」。";
    var requestId = ++recorder.requestSeq;
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (requestId !== recorder.requestSeq) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        return;
      }
      var mr = new MediaRecorder(stream);
      recorder.stream = stream;
      recorder.mediaRecorder = mr;
      recorder.chunks = [];
      mr.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) recorder.chunks.push(ev.data);
      };
      mr.onstop = finalizeRecording;
      mr.onerror = function () {
        stopRecorderTick();
        recordFailure("录音时出了点问题，再试一次；也可以直接用手机录音机跟读。");
      };
      mr.start();
      recorder.startedAt = Date.now();
      recorder.status = "recording";
      resetRecordButtonUI();
      recordBtn.classList.add("is-recording");
      recordBtn.setAttribute("aria-pressed", "true");
      recordBtn.setAttribute("aria-label", "停止录音");
      recordLabel.textContent = "停止录音";
      recordTimer.textContent = "00:00";
      recordHelp.textContent = "正在录音…自然地说完一段。最多 60 秒，点一下停止。";
      stopRecorderTick();
      recorder.tickId = window.setInterval(function () {
        var sec = Math.floor((Date.now() - recorder.startedAt) / 1000);
        recordTimer.textContent = formatTime(sec);
        if (sec >= 60) stopRecording();
      }, 250);
    } catch (err) {
      if (requestId !== recorder.requestSeq) return;
      var denied = err && (err.name === "NotAllowedError" || err.name === "SecurityError" || err.name === "PermissionDeniedError");
      recordFailure(denied
        ? "麦克风没打开。请检查地址栏的麦克风权限，或直接用手机录音机跟读。"
        : "没有找到可用的麦克风，或页面不是安全来源。跳过录音也可以，用手机录音机跟读同样有效。");
      showToast("这次没有录上音，但开口跟读仍然有效。", true);
    }
  }

  function stopRecording() {
    if (recorder.status !== "recording") return;
    var mr = recorder.mediaRecorder;
    var elapsed = Math.max(1, Math.round((Date.now() - recorder.startedAt) / 1000));
    if (mr && mr.state !== "inactive") {
      try { mr.stop(); } catch (err) { /* onstop or error handles UI */ }
    }
    stopRecorderTick();
    recorder.elapsed = elapsed;
    recorder.status = "processing";
    recordBtn.disabled = true;
    recordLabel.textContent = "正在整理录音…";
    recordTimer.textContent = formatTime(elapsed);
  }

  function finalizeRecording() {
    var mr = recorder.mediaRecorder;
    var mime = (mr && mr.mimeType) || (recorder.chunks[0] && recorder.chunks[0].type) || "audio/webm";
    var blob = new Blob(recorder.chunks, { type: mime });
    var duration = recorder.elapsed || Math.max(1, Math.round((Date.now() - recorder.startedAt) / 1000));
    releaseRecorderStream();
    recorder.mediaRecorder = null;
    recorder.chunks = [];
    recorder.status = "idle";
    resetRecordButtonUI();
    if (!blob.size) {
      recordLabel.textContent = "开始录音";
      recordHelp.classList.add("is-error");
      recordHelp.textContent = "这次没有录到声音，再点一次录音试试。";
      return;
    }
    if (recorder.objectUrl) URL.revokeObjectURL(recorder.objectUrl);
    recorder.objectUrl = URL.createObjectURL(blob);
    recordPlayback.src = recorder.objectUrl;
    recordPlayback.hidden = false;
    try { recordPlayback.load(); } catch (err) { /* noop */ }
    recordLabel.textContent = "重新录音";
    recordBtn.setAttribute("aria-label", "重新录音");
    recordTimer.textContent = formatTime(duration);
    recordHelp.classList.remove("is-error");
    recordHelp.textContent = "已录好 " + formatTime(duration) + "。点下面播放器回听，找一个最明显的问题，再录一遍。录音只在当前页面，刷新即清除。";
  }

  function cancelStartingRecording() {
    if (recorder.status === "starting") {
      recorder.requestSeq += 1;
      recorder.status = "idle";
      resetRecordButtonUI();
      recordLabel.textContent = "开始录音";
      recordHelp.textContent = "第一次用会请求麦克风权限，请点「允许」。";
    }
  }
  function setupRecording() {
    if (!recorder.supported) {
      recordBtn.disabled = true;
      recordBtn.setAttribute("aria-label", "当前页面环境不支持录音");
      recordLabel.textContent = "当前环境无法录音";
      recordHelp.hidden = true;
      recordFallback.hidden = false;
      return;
    }
    recordBtn.addEventListener("click", function () {
      if (recorder.status === "recording") stopRecording();
      else if (recorder.status === "idle") startRecording();
    });
    recordPlayback.addEventListener("play", function () { stopClip(); });
    window.addEventListener("pagehide", function () {
      releaseRecorderStream();
      if (recorder.objectUrl) { try { URL.revokeObjectURL(recorder.objectUrl); } catch (err) { /* noop */ } }
    });
  }

  /* ------------------------------------------------------------------------
     MOCK EXAM
     ------------------------------------------------------------------------ */
  var examStage = $("#examStage");
  var exam = { phase: "idle", items: [], index: 0, revealed: false, results: [] };
  var examFocus = null;

  function updateExamLive(text) {
    var live = $("#examLive"); if (live) live.textContent = text;
  }
  function formatExamDate(ts) {
    try {
      var d = new Date(ts);
      if (isNaN(d.getTime())) return "";
      return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
    } catch (err) { return ""; }
  }
  function updateExamLastStat() {
    var scoreEl = $("#examLastScore"); var noteEl = $("#examLastNote");
    if (!scoreEl || !noteEl) return;
    if (state.lastExam) {
      scoreEl.textContent = String(state.lastExam.score);
      noteEl.textContent = "已自评 " + state.examAttempts + " 轮 · " + formatExamDate(state.lastExam.date);
    } else {
      scoreEl.textContent = "—";
      noteEl.textContent = "还没抽过题";
    }
  }
  function examIdleMarkup() {
    var nextNo = pad2((state.examAttempts || 0) + 1);
    return '<div class="exam-intro paper-card">' +
      '<div class="exam-intro-left">' +
      '<span class="overline">ADMISSION TICKET · 单词朗读</span>' +
      "<h2>准备好，就抽 10 个词。</h2>" +
      "<p>按老师的范围：从 <strong>20 个必考词</strong>里随机抽 <strong>10 个</strong>。不复制真考场的紧张，只复制它的流程。</p>" +
      '<ol class="exam-steps">' +
      '<li><span class="step-n">1</span><div><strong>看词就读</strong><p>不要先翻假名。犹豫也没关系，先大声读出来。</p></div></li>' +
      '<li><span class="step-n">2</span><div><strong>点「揭晓答案」</strong><p>看假名、声调和分拍，再听常速 / 慢速范读。</p></div></li>' +
      '<li><span class="step-n">3</span><div><strong>诚实自评</strong><p>读对选绿色，读错选红色。错词自动回到「待掌握」。</p></div></li>' +
      "</ol>" +
      '<div class="exam-start-row"><button type="button" class="btn btn-coral btn-lg" id="examStartBtn">' + icon("play") + '开始抽 10 题</button><span class="exam-start-note">不计时也能练 · 自评结果不会离开本机</span></div>' +
      "</div>" +
      '<div class="exam-ticket" aria-label="模拟口试票面信息">' +
      "<div>" +
      '<div class="exam-ticket-top"><span>GOKAKU FM · MOCK EXAM</span><span>NO. ' + nextNo + "</span></div>" +
      '<h3 class="exam-ticket-title">口试模拟券</h3>' +
      '<p class="exam-ticket-sub">看词 · 出声 · 揭晓 · 自评</p>' +
      "</div><div>" +
      '<div class="exam-ticket-rows">' +
      '<div class="exam-ticket-row"><span>范围</span><strong>老师给的 20 个词</strong></div>' +
      '<div class="exam-ticket-row"><span>抽题</span><strong>10 个 · 不重复</strong></div>' +
      '<div class="exam-ticket-row"><span>建议用时</span><strong>约 4 分钟</strong></div>' +
      '<div class="exam-ticket-row"><span>评分</span><strong>你给自己打</strong></div>' +
      "</div>" +
      '<div class="exam-ticket-barcode" aria-hidden="true"></div>' +
      '<div class="exam-ticket-bottom"><span>ADMIT ONE · 合格电台</span><strong>GOKAKU</strong></div>' +
      "</div></div></div>";
  }

  function examActiveMarkup() {
    var w = exam.items[exam.index];
    var n = exam.index + 1;
    var total = exam.items.length;
    var correct = exam.results.filter(function (r) { return r.correct; }).length;
    var segments = exam.items.map(function (_, i) {
      var r = exam.results[i];
      var cls = "exam-seg";
      if (r) cls += r.correct ? " is-correct" : " is-wrong";
      else if (i === exam.index) cls += " is-current";
      return '<span class="' + cls + '"></span>';
    }).join("");
    var answer = "";
    var controls = "";
    if (exam.revealed) {
      answer = '<div class="exam-answer">' +
        '<div class="exam-answer-top"><span class="exam-kana" lang="ja">' + w.kana + '</span><span class="exam-answer-accent" title="' + escapeAttr(accentTitle(w.accent)) + '"><span class="accent-symbol">' + accentSymbol(w.accent) + "</span>" + accentKind(w.accent) + "</span></div>" +
        '<p class="exam-romaji">' + w.romaji + "</p>" +
        '<p class="exam-meaning">' + w.meaning + "</p>" +
        '<div class="exam-mora-row" role="img" aria-label="分拍：' + escapeAttr(w.mora.map(function (_, i) { return w.mora[i] + pitchLabel(pitchOf(w, i)); }).join("、")) + '">' + examMoraMarkup(w) + "</div>" +
        '<p class="exam-tip">' + icon("spark") + "<span>" + w.tip + "</span></p>" +
        "</div>";
      controls = '<div class="exam-answer-controls">' +
        '<div class="exam-audio-buttons">' +
        audioButton({ kind: "word", id: w.id, speed: "normal", label: "口试范读 · " + w.word + " · 常速", sub: wordSpeakSub(w), text: "听常速", className: "btn btn-primary" }) +
        audioButton({ kind: "word", id: w.id, speed: "slow", label: "口试范读 · " + w.word + " · 慢速", sub: wordSpeakSub(w), text: "听慢速", className: "btn btn-soft" }) +
        "</div>" +
        '<div class="exam-self-grade" id="examSelfGrade" tabindex="-1"><span>你刚才是：</span>' +
        '<button type="button" class="grade-btn grade-ok" data-grade="correct">' + icon("check") + "读对了</button>" +
        '<button type="button" class="grade-btn grade-no" data-grade="wrong">' + icon("refresh") + "读错了</button></div></div>";
    } else {
      answer = '<div class="exam-answer" hidden></div>';
      controls = '<div class="exam-controls"><button type="button" class="btn btn-primary btn-lg" id="examRevealBtn">' + icon("eye") + '揭晓答案</button><span class="exam-controls-hint">揭晓后先听范读，再给自己打分。</span></div>';
    }
    return '<div class="exam-active">' +
      '<div class="exam-progress">' +
      '<div class="exam-progress-top"><span>模拟口试 · 单词朗读</span><strong>第 <span>' + pad2(n) + "</span> / " + total + " 题</strong></div>" +
      '<div class="exam-segments" role="img" aria-label="已答 ' + exam.results.length + " 题，共 " + total + ' 题">' + segments + "</div>" +
      '<div class="exam-progress-bottom"><span>已答 ' + exam.results.length + " / " + total + " · 读对 " + correct + ' 题</span><button type="button" class="text-btn" data-exam-quit>结束本轮</button></div>' +
      "</div>" +
      '<article class="exam-card paper-card">' +
      '<div class="exam-card-top"><span class="exam-label">请大声读出这个词</span><span class="exam-reading-hint">' + icon("clock") + "先看词读，再揭晓</span></div>" +
      '<div class="exam-word" lang="ja">' + w.word + "</div>" +
      '<p class="exam-instruction">给自己 3 秒读出声；不会也先读，别偷看假名。</p>' +
      answer + controls +
      "</article>" +
      '<p class="exam-footnote">' + icon("spark") + "<span>这是自评练习，不是真实成绩。错了就停一下，把正确读音读两遍。</span></p>" +
      "</div>";
  }

  function wrongCardMarkup(w) {
    var tags = w.tags.length ? w.tags.map(function (t) { return tagLabels[t]; }).join(" / ") : "无特殊音拍";
    return '<article class="wrong-item" data-wrong-word="' + w.id + '">' +
      '<div class="wrong-head"><span class="wrong-kanji" lang="ja">' + w.word + '</span><span class="wrong-kana" lang="ja">' + w.kana + "</span>" + accentBadge(null, w.accent) + "</div>" +
      '<p class="wrong-meta"><strong>' + w.romaji + "</strong> · " + w.meaning + " · " + tags + " · 声调 " + accentSymbol(w.accent) + "</p>" +
      '<div class="wrong-mora-row" role="img" aria-label="分拍：' + escapeAttr(w.mora.map(function (m, i) { return m + pitchLabel(pitchOf(w, i)); }).join("、")) + '">' + wrongMoraMarkup(w) + "</div>" +
      '<p class="wrong-tip">' + w.tip + "</p>" +
      '<div class="wrong-actions">' +
      audioButton({ kind: "word", id: w.id, speed: "normal", label: "错词重听 · " + w.word + " · 常速", sub: wordSpeakSub(w), text: "听常速", className: "btn btn-primary" }) +
      audioButton({ kind: "word", id: w.id, speed: "slow", label: "错词重听 · " + w.word + " · 慢速", sub: wordSpeakSub(w), text: "听慢速", className: "btn btn-soft" }) +
      "</div></article>";
  }

  function examResultMarkup() {
    var total = exam.items.length;
    var score = exam.results.filter(function (r) { return r.correct; }).length;
    var wrongIds = [];
    exam.results.forEach(function (r) { if (!r.correct && wrongIds.indexOf(r.wordId) === -1) wrongIds.push(r.wordId); });
    var wrongs = wrongIds.map(function (id) { return wordById.get(id); }).filter(Boolean);
    var message, desc;
    if (score === total) {
      message = "满分，收工！";
      desc = "10 个词全部自评读对。明早再快速听一遍，把今晚的节奏带上考场。";
    } else if (score >= 8) {
      message = "状态在线，差一点满格。";
      desc = "大部分词已经过关。把下面少数的错词读顺、读清，耳朵和嘴都记住就够了。";
    } else if (score >= 6) {
      message = "再救一下错词，就稳了。";
      desc = "底子在。先别刷新题，把下面的错词逐个听清、跟一遍慢速、自己再读两遍。";
    } else {
      message = "别急，先救错词。";
      desc = "现在错比明天错好。把下面的词听三遍、跟三遍，再抽一轮；也可以先回单词电台把慢速听清。";
    }
    var ringColor = score >= 8 ? "var(--teal)" : score >= 6 ? "#d39b32" : "var(--coral)";
    var review;
    if (wrongs.length) {
      review = '<div class="result-review paper-card"><div class="result-review-head"><h3>错词回到这里，逐个拿下</h3><p>读错的词已经自动放回「待掌握」。先听常速，再用慢速跟一遍，最后自己读给手机听。</p></div><div class="wrong-list">' +
        wrongs.map(wrongCardMarkup).join("") + "</div></div>";
    } else {
      review = '<div class="result-review paper-card"><div class="perfect-card"><span class="perfect-mark">' + icon("check") + '</span><h3>这一轮没有错词</h3><p>别只会认词：明早起来再听一遍，把声音也带上考场。也别忘了把自我介绍完整说一遍。</p></div></div>';
    }
    return '<div class="exam-result">' +
      '<div class="result-card paper-card">' +
      '<div class="result-copy"><span class="overline">ROUND COMPLETE · 自评结果</span>' +
      '<h2 id="examResultHeading" tabindex="-1">' + message + "</h2>" +
      "<p>" + desc + "</p>" +
      '<div class="result-facts"><span class="result-fact">读对 <strong>' + score + '</strong> 个</span><span class="result-fact">要再看 <strong>' + wrongs.length + '</strong> 个</span><span class="result-fact">第 <strong>' + Math.max(1, state.examAttempts) + '</strong> 轮自评</span></div>' +
      '<div class="result-actions"><button type="button" class="btn btn-coral btn-lg" id="examRetryBtn">' + icon("refresh") + '再抽 10 题</button><a class="btn btn-soft btn-lg" href="#words">去单词卡补漏洞</a></div></div>' +
      '<div class="result-score-box"><div class="score-ring" style="--score:' + (score / total * 100) + "; --ring-color:" + ringColor + '" role="img" aria-label="自评 ' + score + " 分，满分 " + total + ' 分"><div class="score-ring-inner"><strong>' + score + '</strong><span>/ ' + total + '</span></div></div><span class="stat-note">你的自评 · 错了不扣分</span></div>' +
      "</div>" + review + "</div>";
  }

  function renderExam(focusFor) {
    examFocus = focusFor || null;
    if (exam.phase === "idle") examStage.innerHTML = examIdleMarkup();
    else if (exam.phase === "active") examStage.innerHTML = examActiveMarkup();
    else examStage.innerHTML = examResultMarkup();
    syncPlayerUI();

    var first = examStage.firstElementChild;
    if (examFocus === "start" || examFocus === "result") {
      if (examFocus === "start") {
        var reveal = $("#examRevealBtn"); if (reveal) reveal.focus({ preventScroll: true });
      } else {
        var heading = $("#examResultHeading"); if (heading) heading.focus({ preventScroll: true });
      }
      if (first && typeof first.scrollIntoView === "function") {
        window.requestAnimationFrame(function () {
          first.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
        });
      }
    } else if (examFocus === "grade") {
      var grade = $("#examSelfGrade");
      if (grade) {
        grade.focus({ preventScroll: true });
        if (typeof grade.scrollIntoView === "function") {
          window.requestAnimationFrame(function () {
            grade.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "nearest" });
          });
        }
      }
    }
    examFocus = null;
  }

  function newExamBatch() {
    var arr = words.slice();
    for (var i = arr.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr.slice(0, 10);
  }
  function startExam() {
    if (recorder.status === "recording") stopRecording();
    stopClip();
    exam = { phase: "active", items: newExamBatch(), index: 0, revealed: false, results: [] };
    renderExam("start");
    updateExamLive("第 1 题，共 10 题。请先看词大声读出来。");
  }
  function revealExam() {
    if (exam.phase !== "active" || exam.revealed) return;
    exam.revealed = true;
    var w = exam.items[exam.index];
    renderExam("grade");
    updateExamLive("答案已揭晓：" + w.kana + "。" + w.tip + " 请选择读对了或读错了。");
  }
  function finishExam() {
    var score = exam.results.filter(function (r) { return r.correct; }).length;
    exam.phase = "result";
    exam.revealed = true;
    state.lastExam = { score: score, total: exam.items.length, date: Date.now() };
    state.examAttempts = (state.examAttempts || 0) + 1;
    saveState();
    stopClip();
    renderWordGrid();
    updateExamLastStat();
    updateProgressUI();
    renderExam("result");
    updateExamLive("本轮自评完成，读对 " + score + " 个，共 " + exam.items.length + " 个。");
  }
  function gradeExam(correct) {
    if (exam.phase !== "active" || !exam.revealed) return;
    var w = exam.items[exam.index];
    exam.results.push({ wordId: w.id, correct: correct });
    if (!correct && state.mastered[w.id]) {
      delete state.mastered[w.id];
      saveState();
    }
    var answered = exam.results.length;
    if (answered >= exam.items.length) {
      finishExam();
    } else {
      exam.index = answered;
      exam.revealed = false;
      renderExam("start");
      updateExamLive("第 " + (exam.index + 1) + " 题，共 " + exam.items.length + " 题。请先看词大声读出来。");
    }
  }
  function quitExam() {
    if (exam.phase !== "active") return;
    stopClip();
    exam = { phase: "idle", items: [], index: 0, revealed: false, results: [] };
    renderExam();
    updateExamLive("本轮已结束，不计分。");
    showToast("本轮练习已结束，不计分。");
  }
  function handleExamClick(event) {
    var btn = event.target instanceof Element ? event.target.closest("button") : null;
    if (!btn) return;
    if (btn.id === "examStartBtn" || btn.id === "examRetryBtn") { startExam(); return; }
    if (btn.id === "examRevealBtn") { revealExam(); return; }
    if (btn.hasAttribute("data-grade")) { gradeExam(btn.dataset.grade === "correct"); return; }
    if (btn.hasAttribute("data-exam-quit")) quitExam();
  }

  /* ------------------------------------------------------------------------
     FOCUS TIMER
     ------------------------------------------------------------------------ */
  var timer = { preset: 25, duration: 25 * 60, remaining: 25 * 60, running: false, endAt: 0, intervalId: null };
  var timerCard = $("#timerCard");
  function formatTime(totalSeconds) {
    var safe = Math.max(0, Math.floor(totalSeconds || 0));
    return pad2(Math.floor(safe / 60)) + ":" + pad2(safe % 60);
  }
  function updateTimerClock() {
    var disp = $("#timerDisplay"); if (disp) disp.textContent = formatTime(timer.remaining);
    var bar = $("#timerBar"); if (bar) bar.style.width = Math.min(100, Math.max(0, ((timer.duration - timer.remaining) / timer.duration) * 100)) + "%";
  }
  function renderTimerState() {
    if (!timerCard) return;
    timerCard.classList.toggle("is-running", timer.running);
    timerCard.classList.toggle("is-finished", !timer.running && timer.remaining === 0);
    var label = $("#timerStartText");
    if (label) {
      if (timer.running) label.textContent = "暂停一下";
      else if (timer.remaining === 0) label.textContent = "再来一轮";
      else if (timer.remaining < timer.duration) label.textContent = "继续专注";
      else label.textContent = "开始专注";
    }
    $$("[data-timer-preset]").forEach(function (btn) {
      var on = Number(btn.dataset.timerPreset) === timer.preset;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var note = $("#timerNote");
    if (note) {
      if (timer.running) note.textContent = "这一轮只做一件小事：跟着耳机开口读。";
      else if (timer.remaining === 0) note.textContent = "铃响啦！合上笔记，站起来喝口水。";
      else if (timer.remaining < timer.duration) note.textContent = "已暂停。准备好就按「继续专注」，把这一轮走完。";
      else note.textContent = "一轮只做一件事。铃响就停，站起来喝口水。";
    }
    updateTimerClock();
  }
  function timerTick() {
    if (!timer.running) return;
    timer.remaining = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
    updateTimerClock();
    if (timer.remaining <= 0) finishTimer();
  }
  function clearTimerInterval() {
    if (timer.intervalId) { window.clearInterval(timer.intervalId); timer.intervalId = null; }
  }
  function finishTimer() {
    if (!timer.running) return;
    timer.running = false;
    timer.remaining = 0;
    clearTimerInterval();
    renderTimerState();
    playChime();
    showToast("专注 " + timer.preset + " 分钟完成。站起来，休息一下。");
  }
  function startTimer() {
    if (timer.running) return;
    if (timer.remaining <= 0) timer.remaining = timer.duration;
    timer.endAt = Date.now() + timer.remaining * 1000;
    timer.running = true;
    clearTimerInterval();
    timer.intervalId = window.setInterval(timerTick, 250);
    renderTimerState();
  }
  function pauseTimer() {
    if (!timer.running) return;
    timer.remaining = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
    timer.running = false;
    clearTimerInterval();
    renderTimerState();
    if (timer.remaining > 0) showToast("已暂停，计时器等你回来。");
  }
  function resetTimer() {
    timer.running = false;
    clearTimerInterval();
    timer.duration = timer.preset * 60;
    timer.remaining = timer.duration;
    renderTimerState();
  }
  function selectTimerPreset(minutes) {
    if ([25, 10, 5].indexOf(minutes) === -1) return;
    timer.running = false;
    clearTimerInterval();
    timer.preset = minutes;
    timer.duration = minutes * 60;
    timer.remaining = timer.duration;
    renderTimerState();
  }
  function playChime() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!playChime.ctx) playChime.ctx = new Ctx();
      var ctx = playChime.ctx;
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      var now = ctx.currentTime + 0.04;
      [[660, 0], [880, 0.17], [990, 0.34]].forEach(function (pair) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = pair[0];
        gain.gain.setValueAtTime(0.0001, now + pair[1]);
        gain.gain.exponentialRampToValueAtTime(0.11, now + pair[1] + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + pair[1] + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + pair[1]);
        osc.stop(now + pair[1] + 0.46);
      });
    } catch (err) { /* chime is a nice-to-have */ }
  }

  /* ------------------------------------------------------------------------
     PROGRESS + NAVIGATION
     ------------------------------------------------------------------------ */
  function getProgress() {
    var masteredCount = words.filter(function (w) { return !!state.mastered[w.id]; }).length;
    var required = intro.filter(function (l) { return l.required; });
    var introRequiredDone = required.filter(function (l) { return !!state.introDone[l.id]; }).length;
    var steps = {
      clinic: !!state.clinicDone,
      words: masteredCount === words.length,
      intro: introRequiredDone === required.length,
      exam: !!state.lastExam
    };
    var order = ["clinic", "words", "intro", "exam"];
    var doneCount = order.filter(function (k) { return steps[k]; }).length;
    return { masteredCount: masteredCount, introRequiredDone: introRequiredDone, introRequiredTotal: required.length, steps: steps, doneCount: doneCount, order: order };
  }
  function updateProgressUI() {
    var p = getProgress();
    var count = $("#sideProgressCount"); if (count) count.textContent = p.doneCount + " / 4";
    var bar = $("#sideProgressBar"); if (bar) bar.style.width = (p.doneCount / 4 * 100) + "%";
    var track = $("#sideProgressTrack"); if (track) track.setAttribute("aria-valuenow", String(p.doneCount));
    var hintText = "四站都走完了。早点睡，明早再读一遍。";
    if (!p.steps.clinic) hintText = "从 01 发音诊所开始，四站走完再睡。";
    else if (!p.steps.words) hintText = "诊所打卡了？去 02 二十词电台，把词听会。";
    else if (!p.steps.intro) hintText = "词都拿下了？去 03 自我介绍间，开口录一遍。";
    else if (!p.steps.exam) hintText = "最后去 04 随机口试，抽 10 题验一下。";
    var hint = $("#sideProgressHint"); if (hint) hint.textContent = hintText;
    p.order.forEach(function (k) {
      var done = p.steps[k];
      var nav = document.querySelector('.nav-link[data-nav="' + k + '"]'); if (nav) nav.classList.toggle("is-done", done);
      var card = document.querySelector('[data-route-card="' + k + '"]'); if (card) card.classList.toggle("is-done", done);
      var side = document.querySelector('[data-side-step="' + k + '"]'); if (side) side.classList.toggle("is-done", done);
    });
    var sClinic = $('[data-route-status="clinic"]'); if (sClinic) sClinic.textContent = state.clinicDone ? "已打卡" : "待打卡";
    var sWords = $('[data-route-status="words"]');
    if (sWords) sWords.textContent = p.masteredCount === 0 ? "20 词待过" : p.masteredCount === words.length ? "20 词全过" : "已掌握 " + p.masteredCount + " / 20";
    var sIntro = $('[data-route-status="intro"]');
    if (sIntro) sIntro.textContent = p.introRequiredDone === p.introRequiredTotal ? "保底三句已过" : "保底 " + p.introRequiredDone + " / " + p.introRequiredTotal;
    var sExam = $('[data-route-status="exam"]');
    if (sExam) sExam.textContent = state.lastExam ? "上次自评 " + state.lastExam.score + " / " + state.lastExam.total : "还没抽题";
    updateWordStats();
    updateIntroStats();
    updateExamLastStat();
    updateClinicDoneUI();
  }

  var ROUTE_TITLES = { home: "今晚电台", words: "二十词电台", clinic: "发音诊所", intro: "自我介绍间", exam: "随机口试" };
  var VALID_VIEWS = Object.keys(ROUTE_TITLES);
  var currentView = null;
  var sidebar = $("#sidebar");
  var menuBtn = $("#menuBtn");
  var navScrim = $("#navScrim");
  var main = $("#main");
  var mobileQuery = window.matchMedia("(max-width: 1100px)");

  function isMobileNav() { return mobileQuery.matches; }
  function setSidebarInert() {
    if (!sidebar) return;
    sidebar.inert = isMobileNav() && !document.body.classList.contains("nav-open");
  }
  function openMobileNav() {
    if (!isMobileNav()) return;
    document.body.classList.add("nav-open");
    setSidebarInert();
    if (menuBtn) { menuBtn.setAttribute("aria-expanded", "true"); menuBtn.setAttribute("aria-label", "关闭导航菜单"); }
    window.setTimeout(function () {
      var active = sidebar.querySelector(".nav-link.is-active") || sidebar.querySelector(".nav-link");
      if (active) active.focus({ preventScroll: true });
    }, 40);
  }
  function closeMobileNav(restoreFocus) {
    var wasOpen = document.body.classList.contains("nav-open");
    document.body.classList.remove("nav-open");
    setSidebarInert();
    if (menuBtn) { menuBtn.setAttribute("aria-expanded", "false"); menuBtn.setAttribute("aria-label", "打开导航菜单"); }
    if (wasOpen && restoreFocus && menuBtn) menuBtn.focus({ preventScroll: true });
  }
  function trapMobileNavFocus(event) {
    if (event.key !== "Tab" || !document.body.classList.contains("nav-open")) return;
    var focusable = $$('a[href], button:not([disabled])', sidebar).filter(function (el) { return el.offsetWidth > 0 || el.offsetHeight > 0; });
    if (!focusable.length) return;
    var first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  function setView(view) {
    $$("section.view[data-view]").forEach(function (sec) { sec.hidden = sec.dataset.view !== view; });
    $$(".nav-link").forEach(function (link) {
      var active = link.dataset.nav === view;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    document.title = ROUTE_TITLES[view] + " · 合格电台 GOKAKU FM";
    document.body.dataset.view = view;
  }
  function renderRoute(options) {
    var opts = options || {};
    var view = location.hash.replace(/^#/, "");
    if (VALID_VIEWS.indexOf(view) === -1) {
      view = "home";
      try { history.replaceState(null, "", "#home"); } catch (err) { /* file URLs can still show home */ }
    }
    var changed = currentView !== view;
    currentView = view;
    setView(view);
    if (changed && !opts.initial) {
      if (recorder.status === "recording") stopRecording();
      else if (recorder.status === "starting") cancelStartingRecording();
      closeMobileNav();
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      if (main) main.focus({ preventScroll: true });
    }
  }

  /* ------------------------------------------------------------------------
     RESET + GLOBAL EVENTS + INIT
     ------------------------------------------------------------------------ */
  function resetEverything() {
    var ok = window.confirm("要清除今晚的所有练习记录吗？\n包括：单词「会了」、诊所和自我介绍打卡、随机口试成绩，以及姓名设置。录音不会保存。");
    if (!ok) return;
    if (recorder.status === "recording") stopRecording();
    stopClip();
    state = Object.assign({}, DEFAULTS, { mastered: {}, introDone: {} });
    saveState();
    exam = { phase: "idle", items: [], index: 0, revealed: false, results: [] };
    resetTimer();
    syncSpeedUI();
    renderWordGrid();
    renderIntro();
    renderExam();
    updateProgressUI();
    closeMobileNav();
    if (currentView !== "home") {
      location.hash = "#home";
    } else if (main) {
      main.focus({ preventScroll: true });
    }
    showToast("记录已重置。今晚重新开播。");
  }

  function handleDocumentClick(event) {
    if (!(event.target instanceof Element)) return;
    var target = event.target;

    var audioBtn = target.closest("[data-audio-kind]");
    if (audioBtn) {
      var meta = readMeta(audioBtn);
      if (meta) playClip(meta);
      return;
    }
    var speedBtn = target.closest("[data-set-speed]");
    if (speedBtn) { setSpeed(speedBtn.dataset.setSpeed); return; }

    var filterBtn = target.closest("[data-word-filter]");
    if (filterBtn) {
      wordFilter = filterBtn.dataset.wordFilter || "all";
      renderWordGrid();
      return;
    }
    var masterBtn = target.closest("[data-master-toggle]");
    if (masterBtn) { toggleMaster(masterBtn.dataset.masterToggle); return; }

    var introModeBtn = target.closest("[data-intro-mode]");
    if (introModeBtn) { setIntroMode(introModeBtn.dataset.introMode); return; }
    var checkBtn = target.closest("[data-intro-check]");
    if (checkBtn) { toggleIntroCheck(checkBtn); return; }
    var nameChip = target.closest("[data-name-slug]");
    if (nameChip) { chooseName(nameChip.dataset.nameSlug); return; }

    var timerPreset = target.closest("[data-timer-preset]");
    if (timerPreset) { selectTimerPreset(Number(timerPreset.dataset.timerPreset)); return; }
  }

  function handleDocumentKeydown(event) {
    if (event.key === "Escape" && document.body.classList.contains("nav-open")) {
      closeMobileNav(true);
      return;
    }
    trapMobileNavFocus(event);
    var tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : "";
    var typing = tag === "input" || tag === "textarea" || (event.target && event.target.isContentEditable);
    if (event.key === "/" && !typing && currentView === "words" && wordSearch) {
      event.preventDefault();
      wordSearch.focus();
    }
    if (event.key === "Escape" && event.target === wordSearch && wordQuery) {
      wordQuery = "";
      wordSearch.value = "";
      renderWordGrid();
    }
  }

  function init() {
    var dateEl = $("#todayLabel");
    if (dateEl) {
      try {
        dateEl.textContent = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", weekday: "short" }).format(new Date());
      } catch (err) { dateEl.textContent = "今晚"; }
    }

    if (menuBtn) {
      menuBtn.addEventListener("click", function () {
        if (document.body.classList.contains("nav-open")) closeMobileNav(true);
        else openMobileNav();
      });
    }
    if (navScrim) navScrim.addEventListener("click", function () { closeMobileNav(true); });
    var onMobileChange = function () { closeMobileNav(); setSidebarInert(); };
    if (mobileQuery.addEventListener) mobileQuery.addEventListener("change", onMobileChange);
    else if (mobileQuery.addListener) mobileQuery.addListener(onMobileChange);
    setSidebarInert();

    if (wordSearch) {
      wordSearch.addEventListener("input", function () {
        wordQuery = wordSearch.value;
        renderWordGrid();
      });
    }
    var clearBtn = $("#clearWordFilters");
    if (clearBtn) clearBtn.addEventListener("click", function () { clearWordFilters(); wordSearch.focus({ preventScroll: true }); });

    introLines.addEventListener("submit", handleNameSubmit);
    introLines.addEventListener("input", function (event) {
      if (event.target && event.target.classList && event.target.classList.contains("name-input")) {
        event.target.classList.remove("is-invalid");
        event.target.removeAttribute("aria-invalid");
        var err = event.target.closest(".name-form").querySelector(".name-error");
        if (err) err.hidden = true;
      }
    });
    var playAllBtn = $("#introPlayAllBtn");
    if (playAllBtn) playAllBtn.addEventListener("click", playIntroSequence);
    var clinicBtn = $("#clinicDoneBtn");
    if (clinicBtn) clinicBtn.addEventListener("click", toggleClinicDone);

    examStage.addEventListener("click", handleExamClick);

    var timerStart = $("#timerStartBtn");
    if (timerStart) timerStart.addEventListener("click", function () { if (timer.running) pauseTimer(); else startTimer(); });
    var timerReset = $("#timerResetBtn");
    if (timerReset) timerReset.addEventListener("click", resetTimer);
    document.addEventListener("visibilitychange", function () { if (!document.hidden && timer.running) timerTick(); });

    var dockToggle = $("#dockToggle");
    if (dockToggle) dockToggle.addEventListener("click", function () { if (player.status !== "loading") togglePlayback(); });
    var dockStop = $("#dockStop");
    if (dockStop) dockStop.addEventListener("click", stopClip);
    var resetBtn = $("#resetProgressBtn");
    if (resetBtn) resetBtn.addEventListener("click", resetEverything);

    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("keydown", handleDocumentKeydown);
    window.addEventListener("hashchange", function () { renderRoute(); });

    setupRecording();
    syncSpeedUI();
    renderPitchPatterns();
    renderWordGrid();
    renderIntro();
    renderExam();
    renderTimerState();
    updateProgressUI();
    renderRoute({ initial: true });
    if (storageWarned) showToast("浏览器没有允许本地保存，本次学习记录只保留到关闭页面。", true);
  }

  init();
})();
