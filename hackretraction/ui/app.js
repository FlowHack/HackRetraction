/* HackRetraction UI — логика: форма, превью, генерация, настройки. */
"use strict";

var state = {
  params: {},
  settings: {},
  ui: null,
  gcode: "",
  defaultStartGcode: "",
  defaultEndGcode: ""
};

/* --- Мост с Python --- */
function post(msg) {
  if (typeof orca !== "undefined" && orca.postMessage) {
    orca.postMessage(msg);
  }
}

/* --- Локализация --- */
function text(key) {
  if (state.ui && state.ui.texts && state.ui.texts[key]) {
    return state.ui.texts[key];
  }
  return key;
}

function applyTexts() {
  var nodes = document.querySelectorAll("[data-text]");
  for (var i = 0; i < nodes.length; i++) {
    nodes[i].textContent = text(nodes[i].getAttribute("data-text"));
  }
  var sourceButton = document.getElementById("btn-source");
  sourceButton.title = text("source.title");
  sourceButton.setAttribute("aria-label", text("source.title"));
  document.title = text("window_title");
}

/* --- Тема и шрифт --- */
function applyTheme(settings) {
  var theme = (settings && settings.theme) || "auto";
  document.body.setAttribute("data-theme", theme);
}

function applyFont(settings) {
  var size = (settings && settings.font_size) || 14;
  var style = (settings && settings.font_style) || "system";
  document.body.style.fontSize = size + "px";
  document.body.style.fontFamily =
    style === "mono" ? "var(--font-mono)" : "var(--font)";
}

/* --- Форма параметров --- */
function buildForm(ui, params) {
  var panel = document.getElementById("param-fields");
  var html = "";
  var sections = ui.sections || [];
  for (var s = 0; s < sections.length; s++) {
    var secKey = sections[s][0];
    var keys = sections[s][1];
    html += '<div class="sec" data-sec="' + secKey + '">';
    html += '<div class="sec-head"><span class="chevron">&#9660;</span><span>' +
      text(secKey) + "</span></div>";
    html += '<div class="sec-body">';
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      var label = ui.labels["p." + key] || key;
      var tipText = ui.tips["t." + key] || "";
      var unit = ui.units[key] || "";
      var type = ui.types[key] || "number";
      /* None (не подтянуто) → пустое поле, а не "null". */
      var value = params[key] !== undefined && params[key] !== null ? params[key] : "";
      html += '<div class="field">';
      /* Кнопка сброса к рекомендуемому значению — первой в строке (видна при отличии). */
      html += '<button type="button" class="btn-reset-param" data-reset-param="' +
        key + '" title="' + esc(tip("t.reset_param")) + '">&#10227;</button>';
      html += '<label title="' + esc(label) + '">' + esc(label) + "</label>";
      /* «Вопросик» рендерится всегда (занимает колонку сетки), но пустой data-tip
         тултип не показывает — так поля выровнены по колонкам. */
      html += '<span class="tip" title="' + esc(tipText) + '">' +
        (tipText ? "?" : "") + "</span>";
      if (type === "textarea") {
        /* Полям стартового/конечного gcode — увеличенная высота (см. .gcode-field). */
        var taClass = (key === "startGcode" || key === "endGcode") ? ' class="gcode-field"' : "";
        html += '<textarea' + taClass + ' data-param="' + key + '">' + esc(value) + "</textarea>";
        /* Кнопки для стартового/конечного gcode: «Рекомендованный» (дефолтный
           рассчитанный gcode) и загрузка соответствующего макроса профиля. */
        if (key === "startGcode" || key === "endGcode") {
          html += '<div class="gcode-btns">';
          html += '<button type="button" class="btn btn-default-gcode" ' +
            'data-default-gcode="' + key + '" title="' + esc(tip("t.default_gcode")) + '">' +
            esc(text("btn.default_gcode")) + "</button>";
          html += '<button type="button" class="btn btn-pull-gcode" ' +
            'data-pull-gcode="' + key + '" title="' + esc(tip("t.pull_gcode")) + '">' +
            esc(text(key === "startGcode" ? "btn.pull_start" : "btn.pull_end")) + "</button>";
          html += "</div>";
        }
      } else {
        /* Шаги инкрементальных параметров не могут быть отрицательными. */
        var min = STEP_KEYS.indexOf(key) >= 0 ? ' min="0"' : "";
        /* Явный шаг стрелочек из ui.steps (иначе "any"). */
        var step = (ui.steps && ui.steps[key]) || "any";
        html += '<span class="input-wrap">';
        html += '<input type="number" step="' + step + '" data-param="' + key +
          '" value="' + esc(value) + '"' + min + ">";
        if (unit) {
          html += '<span class="unit">' + esc(unit) + "</span>";
        }
        html += "</span>";
      }
      html += "</div>";
    }
    html += "</div></div>";
  }
  panel.innerHTML = html;
  bindSections();
  bindLivePreview();
  bindDefaultGcodeButtons();
  bindPullGcodeButtons();
  applyStepLock(params);
  bindResetParamButtons();
  updateResetButtons();
}

function updateProfiles(msg) {
  state.profileSources = msg.profile_sources || {};
  state.profileOptions = msg.profile_options || {};
  state.imported = !!msg.imported_params;
  renderProfileSummary();
}

function renderProfileSummary() {
  var box = document.getElementById("profile-summary");
  box.textContent = "";
  ["printer", "filament", "process"].forEach(function (key) {
    var source = state.profileSources[key];
    var choices = state.profileOptions[key] || [];
    var editable = choices.length > 1;
    var hint = text(editable ? "profile.choose" : choices.length ? "profile.single" : "profile.unknown");
    var row = document.createElement("div");
    row.className = "field";
    var label = document.createElement("label");
    label.htmlFor = "profile-" + key;
    label.textContent = text("profile." + key);
    row.appendChild(label);
    var tip = document.createElement("span");
    tip.className = editable ? "tip" : "tip locked";
    tip.title = hint;
    tip.textContent = "?";
    row.appendChild(tip);
    var field = document.createElement(editable ? "select" : "input");
    field.id = label.htmlFor;
    if (editable) {
      if (!source) field.add(new Option(text("profile.unknown"), "", true, true));
      choices.forEach(function (name) { field.add(new Option(name, name)); });
      field.value = source || "";
      field.title = source || hint;
      field.addEventListener("change", function () {
        if (!field.value || field.value === source) return;
        box.querySelectorAll("select").forEach(function (select) { select.disabled = true; });
        post({ type: "select_profile", kind: key, name: field.value, params: collectParams() });
      });
    } else {
      field.readOnly = true;
      field.value = source || choices[0] || text("profile.unknown");
      field.title = field.value + "\n" + hint;
    }
    row.appendChild(field);
    box.appendChild(row);
  });
  if (state.imported) {
    var note = document.createElement("div");
    note.textContent = text("profile.imported");
    box.appendChild(note);
  }
}

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function collectParams() {
  var params = {};
  var inputs = document.querySelectorAll("[data-param]");
  for (var i = 0; i < inputs.length; i++) {
    var el = inputs[i];
    var key = el.getAttribute("data-param");
    /* Запятая как десятичный разделитель (русская раскладка) → точка,
       иначе Number("1,5") = NaN и поле очистится. */
    var raw = el.value.trim().replace(",", ".");
    if (el.tagName === "TEXTAREA" || el.tagName === "textarea") {
      params[key] = el.value;
    } else if (raw !== "") {
      params[key] = Number(raw);
    } else if (key === "bottomLayerSpeed") {
      params[key] = null;
    } else if (STEP_KEYS.indexOf(key) >= 0) {
      /* Поля тройки всегда присутствуют: пустое → 0, иначе Python сохранит
         устаревшее значение из прошлой генерации (валидация пропускает их). */
      params[key] = 0;
    }
  }
  return params;
}

/* --- Валидация пустых числовых полей --- */
function fieldLabel(key) {
  var lbl = label("p." + key);
  return lbl === "p." + key ? key : lbl;
}

function markFieldError(key) {
  var el = document.querySelector('[data-param="' + key + '"]');
  if (!el) return;
  el.classList.add("field-error");
  var field = el.closest ? el.closest(".field") : null;
  if (field) field.classList.add("field-error");
}

function clearFieldError(key) {
  var el = document.querySelector('[data-param="' + key + '"]');
  if (!el) return;
  el.classList.remove("field-error");
  var field = el.closest ? el.closest(".field") : null;
  if (field) field.classList.remove("field-error");
}

/* --- Кнопки сброса полей к рекомендуемым значениям --- */
function updateResetButtons() {
  var rec = state.recommended || {};
  var inputs = document.querySelectorAll("[data-param]");
  for (var i = 0; i < inputs.length; i++) {
    var el = inputs[i];
    var key = el.getAttribute("data-param");
    /* Кнопка — сосед .input-wrap в .field (label | tip/wrap | button). */
    var field = el.closest ? el.closest(".field") : el.parentElement.parentElement;
    var btn = field ? field.querySelector(".btn-reset-param") : null;
    if (!btn) continue;
    var rv;
    if (el.tagName === "TEXTAREA" || el.tagName === "textarea") {
      /* Для gcode-полей рекомендуемое — рассчитанный дефолтный gcode. */
      rv = key === "startGcode" ? state.defaultStartGcode : state.defaultEndGcode;
    } else {
      rv = rec[key];
    }
    var show;
    if (el.tagName === "TEXTAREA" || el.tagName === "textarea") {
      show = rv !== undefined && rv !== null && String(el.value) !== String(rv);
    } else {
      show = rv !== undefined && rv !== null && num(el.value, NaN) !== num(rv, NaN);
    }
    btn.classList.toggle("visible", show);
  }
}

function bindResetParamButtons() {
  var btns = document.querySelectorAll(".btn-reset-param");
  for (var i = 0; i < btns.length; i++) {
    btns[i].addEventListener("click", function () {
      var key = this.getAttribute("data-reset-param");
      var el = document.querySelector('[data-param="' + key + '"]');
      if (!el) return;
      var rv;
      if (el.tagName === "TEXTAREA" || el.tagName === "textarea") {
        /* gcode-поле: возврат к рекомендованному (рассчитанному) gcode. */
        rv = key === "startGcode" ? state.defaultStartGcode : state.defaultEndGcode;
      } else {
        rv = (state.recommended || {})[key];
      }
      if (rv === undefined || rv === null) return;
      el.value = rv;
      state.params[key] = rv;
      updateResetButtons();
      applyStepLock(state.params);
      renderPreview(state.params);
      clearFieldError(key);
    });
  }
}

function validateNumericFields() {
  var empty = [];
  var inputs = document.querySelectorAll("[data-param]");
  for (var i = 0; i < inputs.length; i++) {
    var el = inputs[i];
    /* Текстовые поля gcode и заблокированные поля пропускаем. */
    if (el.tagName === "TEXTAREA" || el.tagName === "textarea") continue;
    if (el.disabled) continue;
    var key = el.getAttribute("data-param");
    /* Поля тройки могут быть пустыми — их проверяет _validate_steps
       (ровно одно из трёх должно быть ненулевым). */
    if (STEP_KEYS.indexOf(key) >= 0 || key === "bottomLayerSpeed") continue;
    if (el.value.trim() === "") {
      empty.push({ key: key, label: fieldLabel(key) });
    }
  }
  return empty;
}

function requestGenerate() {
  var empty = validateNumericFields();
  if (empty.length === 0) return true;
  var names = [];
  for (var i = 0; i < empty.length; i++) {
    names.push(empty[i].label);
    markFieldError(empty[i].key);
  }
  showToast("status.field_empty", { field: names.join(", ") });
  return false;
}

function setFormValues(params) {
  var inputs = document.querySelectorAll("[data-param]");
  for (var i = 0; i < inputs.length; i++) {
    var el = inputs[i];
    var key = el.getAttribute("data-param");
    if (params[key] !== undefined) {
      /* None → очистить поле (значение не подтянуто/сброшено). */
      el.value = params[key] === null ? "" : params[key];
    }
  }
}

/* --- Live-обновление превью при изменении параметров --- */
function bindLivePreview() {
  var inputs = document.querySelectorAll("[data-param]");
  for (var i = 0; i < inputs.length; i++) {
    inputs[i].addEventListener("input", function () {
      /* Снятие подсветки ошибки при изменении поля. */
      clearFieldError(this.getAttribute("data-param"));
      var params = collectParams();
      applyStepLock(params);
      updateResetButtons();
      renderPreview(params);
      /* Пересчёт дефолтных gcode при смене зависимых значений (размеры
         стола, температуры) — только если поле gcode не редактировалось
         пользователем (равно дефолту). */
      var key = this.getAttribute("data-param");
      if (key === "dimensionX" || key === "dimensionY" ||
          key === "tempBed" || key === "tempStarthotend") {
        recalcDefaultsIfUnmodified(params);
      }
    });
    /* Снятие подсветки и по change (например, стрелки спиннера). */
    inputs[i].addEventListener("change", function () {
      clearFieldError(this.getAttribute("data-param"));
    });
  }
}

/* Кнопки «По умолчанию» у полей стартового/конечного gcode. */
function bindDefaultGcodeButtons() {
  var buttons = document.querySelectorAll("[data-default-gcode]");
  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener("click", function () {
      /* Передаём текущие значения формы: Python заменит ТОЛЬКО целевое
         поле, не затирая пользовательский ввод в соседнем gcode-поле. */
      post({
        type: "default_gcode",
        field: this.getAttribute("data-default-gcode"),
        params: collectParams()
      });
    });
  }
}

/* Загрузка отдельного макроса из профиля принтера. */
function bindPullGcodeButtons() {
  var buttons = document.querySelectorAll("[data-pull-gcode]");
  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener("click", function () {
      post({
        type: "pull_gcode",
        field: this.getAttribute("data-pull-gcode"),
        params: collectParams()
      });
    });
  }
}

/* Если оба поля gcode не тронуты — запрашиваем пересчёт дефолтов. */
function recalcDefaultsIfUnmodified(params) {
  var startEl = document.querySelector('[data-param="startGcode"]');
  var endEl = document.querySelector('[data-param="endGcode"]');
  if (!startEl || !endEl) return;
  var startUnmodified = startEl.value === state.defaultStartGcode;
  var endUnmodified = endEl.value === state.defaultEndGcode;
  if (startUnmodified || endUnmodified) {
    post({ type: "recalc_default_gcode", params: params });
  }
}

/* --- Тултипы через JS (fixed, не обрезаются панелью) --- */
/* --- Превью --- */
var lastPreviewParams = {};

function renderPreview(params) {
  lastPreviewParams = params || {};
  var side = document.getElementById("preview-side");
  var top = document.getElementById("preview-top");
  if (side) side.innerHTML = renderSide(params);
  if (top) top.innerHTML = renderTop(params);
  fitPreviews();
}

/* --- Масштабирование превью под размер контейнера --- */
var sideScale = 1;

function fitPreviews() {
  fitTopView();
  fitSideView();
}

/* Вид сверху: квадрат вписывается в контейнер и по ширине, и по высоте
   (пропорции сохраняются); базовый шрифт масштабируется вместе с ним —
   подписи заданы в em и тянутся за шрифтом. */
function fitTopView() {
  var wrap = document.querySelector(".preview-block.top .preview-wrap");
  var stage = document.getElementById("preview-top");
  if (!wrap || !stage) return;
  var r = wrap.getBoundingClientRect();
  var size = Math.max(140, Math.min(320, r.width - 16, r.height - 16));
  stage.style.width = size + "px";
  stage.style.height = size + "px";
  stage.style.fontSize = Math.round(size * 0.045) + "px";
}

/* Вид сбоку: масштабируется по высоте контейнера (текст и блоки в em). */
function fitSideView() {
  var wrap = document.querySelector(".preview-block.side .preview-wrap");
  var tower = document.getElementById("preview-side");
  if (!wrap || !tower) return;
  var r = wrap.getBoundingClientRect();
  var availH = Math.max(40, r.height - 24);
  var nt = Math.max(1, Math.round(num(lastPreviewParams.NumTests, 1)));
  var lt = Math.max(1, num(lastPreviewParams.layersTest, 1));
  var naturalH = nt * Math.max(6, Math.round(lt * 1.2));
  var k = Math.min(1.5, Math.max(0.3, availH / naturalH));
  /* Пол блока (6px) масштабируется вместе с k: иначе при малых
     слоях на тест башня не может сжаться и появляется скролл. */
  var blockH = Math.max(6 * k, Math.round(lt * 1.2 * k));
  if (nt * blockH > availH) {
    k = Math.max(0.3, (availH -  2) / (nt * Math.max(6, lt * 1.2)));
  }
  if (Math.abs(k - sideScale) < 0.01) return;
  sideScale = k;
  tower.style.fontSize = Math.round(14 * k) + "px";
  tower.innerHTML = renderSide(lastPreviewParams);
}

function num(v, d) {
  var n = Number(v);
  return isNaN(n) ? d : n;
}

function fmtNum(v) {
  return (Math.round(v * 100) / 100).toString();
}

/* Вид сверху: квадрат с точками дистанции ретракции по периметру. */
function renderTop(p) {
  var srd = num(p.startRetractiondistance, 0);
  var ird = num(p.incrementRetractiondistance, 0);
  var val = function (i) { return fmtNum(srd + ird * i); };

  /* Длинные значения -> класс small (мельче шрифт, чтобы не сливались). */
  var maxLen = 0;
  for (var i = 0; i < 16; i++) {
    var len = val(i).length;
    if (len > maxLen) maxLen = len;
  }
  var labelCls = maxLen > 4 ? "topview-label small" : "topview-label";

  /* Точка на линии рамки + подпись снаружи (pos — сторона квадрата). */
  var dot = function (x, y, v, pos) {
    return '<div class="topview-dot" style="left:' + x + '%;top:' + y + '%"></div>' +
      '<div class="' + labelCls + '" data-pos="' + pos + '" style="left:' + x +
      '%;top:' + y + '%">' + v + "</div>";
  };

  var h = '<div class="topview-square-wrap">';
  h += '<div class="topview-square"></div>';
  /* Низ (0-3): подписи под квадратом */
  for (var i = 0; i < 4; i++) {
    h += dot((i + 0.5) * 25, 100, val(i), "bottom");
  }
  /* Верх (11-8): подписи над квадратом */
  for (var j = 0; j < 4; j++) {
    h += dot((j + 0.5) * 25, 0, val(11 - j), "top");
  }
  /* Лево (12-15): подписи слева */
  for (var k = 0; k < 4; k++) {
    h += dot(0, (k + 0.5) * 25, val(12 + k), "left");
  }
  /* Право (7-4): подписи справа */
  for (var m = 0; m < 4; m++) {
    h += dot(100, (m + 0.5) * 25, val(7 - m), "right");
  }
  h += "</div>";
  /* Надпись «перед» под квадратом, по ширине самого вида: буквы
     распределяются по всей ширине (как бренд на передней кромке стола). */
  var front = "HACKRETRACTION";
  var letters = "";
  for (var i = 0; i < front.length; i++) {
    letters += "<span>" + front[i] + "</span>";
  }
  h += '<div class="topview-front">' + letters + "</div>";
  return h;
}

/* Вид сбоку: монолитная башня из ячеек (column-reverse), подписи справа.
   Точки на стыках ячеек — со стороны инкрементного параметра (справа). */
function renderSide(p) {
  var nt = Math.max(1, Math.round(num(p.NumTests, 1)));
  var lt = Math.max(1, num(p.layersTest, 1));
  var srs = num(p.startRetractionspeed, 0);
  var irs = num(p.incrementRetractionspeed, 0);
  var fs = num(p.speedFan, 0);
  var fsi = num(p.speedFanIncrement, 0);
  var tsh = num(p.tempStarthotend, 0);
  var tih = num(p.tempIncrementhotend, 0);

  /* Показываем только параметры с ненулевым шагом (динамические). */
  var showSpeed = irs !== 0;
  var showFan = fsi !== 0;
  var showTemp = tih !== 0;
  var hasStep = showSpeed || showFan || showTemp;

  /* Высота блока пропорциональна слоям на тест (1.2px на слой);
     sideScale — масштаб по высоте контейнера (см. fitSideView). */
  var blockH = Math.max(6 * sideScale, Math.round(lt * 1.2 * sideScale));

  var h = '<div class="tower">';
  for (var i = 0; i < nt; i++) {
    h += '<div class="tower-row" style="height:' + blockH + 'px">';
    h += '<div class="tower-block">';
    /* Точка на стыке ячеек (кроме верхнего блока), справа у параметров. */
    if (hasStep && i < nt - 1) {
      h += '<span class="tower-dot"></span>';
    }
    h += "</div>";
    h += '<div class="tower-labels">';
    if (showSpeed) {
      h += '<span class="lbl lbl-speed">' + fmtNum(srs + irs * i) + " " + text("unit.mm_s") + "</span>";
    }
    if (showFan) {
      h += '<span class="lbl lbl-fan">' + fmtNum(fs + fsi * i) + " " + text("unit.percent") + "</span>";
    }
    if (showTemp) {
      h += '<span class="lbl lbl-temp">' + fmtNum(tsh + tih * i) + " " + text("unit.celsius") + "</span>";
    }
    h += "</div></div>";
  }
  h += "</div>";
  return h;
}

/* --- Блокировка шагов: только один из трёх инкрементов может быть ненулевым --- */
var STEP_KEYS = ["incrementRetractionspeed", "tempIncrementhotend", "speedFanIncrement"];

function label(key) {
  if (state.ui && state.ui.labels && state.ui.labels[key]) {
    return state.ui.labels[key];
  }
  return key;
}

function tip(key) {
  if (state.ui && state.ui.tips && state.ui.tips[key]) {
    return state.ui.tips[key];
  }
  return key;
}

/* Резолв нативных тултипов (title) для элементов с data-title.
   Вызывается после прихода state.ui (переводы из Python). */
function resolveTitles() {
  var tt = document.querySelectorAll("[data-title]");
  for (var i = 0; i < tt.length; i++) {
    var tk = tt[i].getAttribute("data-title");
    if (tk) tt[i].title = tip(tk);
  }
}


function applyStepLock(params) {
  var active = null;
  for (var i = 0; i < STEP_KEYS.length; i++) {
    if (num(params[STEP_KEYS[i]], 0) !== 0) {
      active = STEP_KEYS[i];
      break;
    }
  }
  for (var j = 0; j < STEP_KEYS.length; j++) {
    var key = STEP_KEYS[j];
    var input = document.querySelector('[data-param="' + key + '"]');
    if (!input) continue;
    var locked = active !== null && active !== key;
    input.disabled = locked;
    if (locked) {
      /* Сбрасываем заблокированное поле, чтобы не было двух ненулевых шагов. */
      input.value = "0";
      params[key] = 0;
    } else if (num(params[key], 0) < 0) {
      /* Шаг не может быть отрицательным — обнуляем (и в форме, и в превью). */
      input.value = "0";
      params[key] = 0;
    }
    var tipEl = input.parentElement.querySelector(".tip");
    if (tipEl) {
      if (locked) {
        tipEl.setAttribute(
          "data-tip",
          tip("t.locked").replace("{param}", label("p." + active))
        );
        tipEl.classList.add("locked");
      } else {
        tipEl.setAttribute("data-tip", tip("t." + key));
        tipEl.classList.remove("locked");
      }
    }
    /* Тултип и визуал на самом поле (.input-wrap) при блокировке. */
    var wrap = input.parentElement; /* .input-wrap */
    if (locked) {
      wrap.setAttribute("title", tip("t.step_locked"));
      wrap.classList.add("locked");
    } else {
      wrap.removeAttribute("title");
      wrap.classList.remove("locked");
    }
  }
}

/* --- Тосты (вместо статусбара) --- */
var TOAST_ERROR_KEYS = [
  "status.error", "status.save_failed", "status.load_failed", "status.copy_failed",
  "status.step_multiple", "status.step_none", "status.step_negative", "status.pull_fail",
  "status.field_empty"
];

function toastType(key) {
  if (TOAST_ERROR_KEYS.indexOf(key) >= 0) return "error";
  if (key === "status.generated" || key === "status.copied" || key === "status.saved" ||
      key === "status.pull_ok" || key === "status.reset_ok" || key === "status.loaded") {
    return "success";
  }
  return "info";
}

function showToast(key, params) {
  var container = document.getElementById("toast-container");
  if (!container) return;
  var t = text(key);
  if (params) {
    for (var k in params) {
      t = t.replace("{" + k + "}", String(params[k]));
    }
  }
  var toast = document.createElement("div");
  toast.className = "toast " + toastType(key);
  toast.textContent = t;
  container.appendChild(toast);
  /* Удаляем с анимацией через 4 секунды. */
  window.setTimeout(function () {
    toast.classList.add("out");
    window.setTimeout(function () {
      if (toast.parentElement) toast.parentElement.removeChild(toast);
    }, 300);
  }, 4000);
}

/* --- Копирование с fallback --- */
function copyText(value, okKey) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(value).then(function () {
      showToast(okKey);
    }, function () {
      legacyCopy(value, okKey);
    });
  } else {
    legacyCopy(value, okKey);
  }
}

function legacyCopy(value, okKey) {
  var ta = document.createElement("textarea");
  ta.value = value;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  var ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (e) {
    ok = false;
  }
  document.body.removeChild(ta);
  showToast(ok ? okKey : "status.copy_failed");
}

/* --- Обработка сообщений Python --- */
function onMessage(msg) {
  if (!msg) return;
  switch (msg.type) {
    case "state":
      state.ui = msg.ui;
      resolveTitles();
      state.params = msg.params || {};
      state.recommended = msg.recommended || {};
      state.settings = msg.settings || {};
      state.defaultExportPath = msg.default_export_path;
      updateProfiles(msg);
      state.defaultStartGcode = msg.default_start_gcode || "";
      state.defaultEndGcode = msg.default_end_gcode || "";
      applyTexts();
      applyTheme(state.settings);
      applyFont(state.settings);
      buildForm(state.ui, state.params);
      renderPreview(state.params);
      break;
    case "generated":
      state.gcode = msg.gcode || "";
      showToast("status.generated");
      /* Отложенное действие из меню «Сгенерировать GCODE». */
      if (pendingAction === "copy") {
        pendingAction = null;
        copyText(state.gcode, "status.copied");
      } else if (pendingAction === "save") {
        pendingAction = null;
        openSave();
      }
      break;
    case "pulled":
    case "reset":
      updateProfiles(msg);
      state.settings = msg.settings || state.settings;
      state.params = msg.params || {};
      state.recommended = msg.recommended || {};
      state.defaultStartGcode = msg.default_start_gcode || "";
      state.defaultEndGcode = msg.default_end_gcode || "";
      setFormValues(state.params);
      applyStepLock(state.params);
      updateResetButtons();
      renderPreview(state.params);
      showToast(msg.status || (msg.type === "reset" ? "status.reset_ok" : "status.pull_ok"));
      break;
    case "default_gcode_set":
      state.params = msg.params || {};
      setFormValues(state.params);
      updateResetButtons();
      break;
    case "gcode_pulled":
      if (msg.printer) showToast("profile.macro_loaded", { printer: msg.printer });
      var pulledField = document.querySelector('[data-param="' + msg.field + '"]');
      if (pulledField) pulledField.value = msg.gcode;
      state.params = collectParams();
      updateResetButtons();
      break;
    case "default_gcode_updated":
      /* Обновляем поля, только если они всё ещё равны старым дефолтам. */
      var startEl = document.querySelector('[data-param="startGcode"]');
      var endEl = document.querySelector('[data-param="endGcode"]');
      if (startEl && startEl.value === state.defaultStartGcode) {
        startEl.value = msg.start_gcode || "";
      }
      if (endEl && endEl.value === state.defaultEndGcode) {
        endEl.value = msg.end_gcode || "";
      }
      state.defaultStartGcode = msg.start_gcode || "";
      state.defaultEndGcode = msg.end_gcode || "";
      break;
    case "loaded":
      state.imported = true;
      renderProfileSummary();
      state.params = msg.params || {};
      setFormValues(state.params);
      applyStepLock(state.params);
      updateResetButtons();
      renderPreview(state.params);
      showToast("status.loaded");
      break;
    case "settings_saved":
      if (msg.settings) {
        state.settings = msg.settings;
        applyTheme(state.settings);
        applyFont(state.settings);
      }
      if (msg.ok) {
        post({ type: "get_state" });
      }
      break;
    case "confirm_overwrite":
      if (document.getElementById("save-path").value.trim() === msg.path) {
        confirmedPath = msg.path;
        document.getElementById("save-feedback").textContent = text("save.exists");
        document.getElementById("save-submit").textContent = text("save.replace");
      }
      break;
    case "status":
      if (msg.key === "status.pull_fail") renderProfileSummary();
      if (msg.key === "status.saved") closeSave();
      if (msg.key === "status.save_failed") {
        resetOverwrite();
        document.getElementById("save-feedback").textContent = msg.params.error;
      }
      if (msg.key === "status.field_empty" && msg.params && msg.params.field) {
        /* Вторая линия защиты (Python): подсветка поля по ключу из params. */
        markFieldError(msg.params.field);
        showToast(msg.key, { field: fieldLabel(msg.params.field) });
      } else {
        showToast(msg.key, msg.params);
      }
      break;
    case "error":
      if (document.querySelector("#profile-summary select:disabled")) renderProfileSummary();
      showToast("status.error", { error: msg.message });
      break;
  }
}

/* --- Кнопки --- */
var pendingAction = null;

var confirmedPath = null;

function resetOverwrite() {
  confirmedPath = null;
  document.getElementById("save-feedback").textContent = "";
  document.getElementById("save-submit").textContent = text("btn.save");
}

function openSave() {
  var input = document.getElementById("save-path");
  input.value = state.defaultExportPath || "";
  resetOverwrite();
  document.getElementById("save-modal").classList.remove("hidden");
  input.focus();
}

function closeSave() {
  document.getElementById("save-modal").classList.add("hidden");
  document.getElementById("btn-generate").focus();
}

function toggleGenerateMenu() {
  var menu = document.getElementById("generate-menu");
  if (!menu) return;
  var hidden = menu.classList.contains("hidden");
  menu.classList.toggle("hidden");
  if (hidden) {
    /* Закрытие по клику вне меню. */
    window.setTimeout(function () {
      document.addEventListener("click", closeGenerateMenu, true);
    }, 0);
  }
}

function closeGenerateMenu(e) {
  var menu = document.getElementById("generate-menu");
  if (!menu || menu.classList.contains("hidden")) return;
  var wrap = document.getElementById("btn-generate");
  if (e && wrap && (e.target === wrap || menu.contains(e.target))) return;
  menu.classList.add("hidden");
  document.removeEventListener("click", closeGenerateMenu, true);
}

function bindToolbar() {
  var map = {
    "btn-help": function () { openHelp(); },
    "btn-tower-guide": function () { openHelp(true); },
    "btn-reset": function () { post({ type: "reset" }); },
    "btn-generate": function () { toggleGenerateMenu(); },
    "gen-copy": function () {
      if (!requestGenerate()) return;
      pendingAction = "copy";
      post({ type: "generate", params: collectParams() });
    },
    "gen-save": function () {
      if (!requestGenerate()) return;
      pendingAction = "save";
      post({ type: "generate", params: collectParams() });
    },
    "btn-load": function () {
      var input = document.getElementById("file-input");
      input.click();
    },
    "btn-settings": function () { openSettings(); },
    "btn-support": function () { openSupport(); },
    "btn-source": function () { document.getElementById("source-modal").classList.remove("hidden"); }
  };
  for (var id in map) {
    var el = document.getElementById(id);
    if (el) el.addEventListener("click", map[id]);
  }
}

/* --- Загрузка gcode из файла --- */
function bindFileInput() {
  var input = document.getElementById("file-input");
  input.addEventListener("change", function () {
    var file = input.files && input.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      post({ type: "load_gcode", gcode: e.target.result });
    };
    reader.readAsText(file);
    input.value = "";
  });
}

/* --- Секции (сворачивание) --- */
function bindSections() {
  var heads = document.querySelectorAll(".sec-head");
  for (var i = 0; i < heads.length; i++) {
    heads[i].onclick = function () {
      var sec = this.parentElement;
      sec.classList.toggle("collapsed");
      this.setAttribute("aria-expanded", String(!sec.classList.contains("collapsed")));
    };
  }
}

/* --- Настройки (применение в реальном времени) --- */
function openSettings() {
  var modal = document.getElementById("settings-modal");
  var s = state.settings || {};
  setSelect("set-theme", s.theme || "auto");
  setRange("set-font-size", s.font_size || 14);
  setSelect("set-font", s.font_style || "system");
  setSelect("set-language", s.language || "en");
  setSelect("set-comment-lang", s.comment_lang || "en");
  setSelect("set-firmware", s.firmware || "marlin");
  modal.classList.remove("hidden");
}

function setSelect(id, value) {
  var el = document.getElementById(id);
  if (!el) return;
  for (var i = 0; i < el.options.length; i++) {
    if (el.options[i].value === value) {
      el.selectedIndex = i;
      return;
    }
  }
}

function setRange(id, value) {
  var el = document.getElementById(id);
  if (!el) return;
  el.value = value;
  var val = document.getElementById("set-font-size-val");
  if (val) val.textContent = value;
}

function getSelect(id) {
  var el = document.getElementById(id);
  return el ? el.value : "";
}

function getRange(id) {
  var el = document.getElementById(id);
  return el ? Number(el.value) : 14;
}

function collectSettings() {
  return {
    theme: getSelect("set-theme"),
    font_size: getRange("set-font-size"),
    font_style: getSelect("set-font"),
    language: getSelect("set-language"),
    comment_lang: getSelect("set-comment-lang"),
    firmware: getSelect("set-firmware")
  };
}

/* Применение настроек в реальном времени по смене значения. */
function bindSettingsLive() {
  var ids = ["set-theme", "set-font-size", "set-font", "set-language",
             "set-comment-lang", "set-firmware"];
  for (var i = 0; i < ids.length; i++) {
    var el = document.getElementById(ids[i]);
    if (!el) continue;
    el.addEventListener("change", function () {
      /* Текущие значения формы передаём для пересчёта рекомендуемых:
         поля, не изменённые пользователем, обновятся новыми значениями. */
      post({ type: "settings", settings: collectSettings(), params: collectParams() });
    });
    el.addEventListener("input", function () {
      post({ type: "settings", settings: collectSettings(), params: collectParams() });
    });
  }
  var fs = document.getElementById("set-font-size");
  if (fs) {
    fs.addEventListener("input", function () {
      var val = document.getElementById("set-font-size-val");
      if (val) val.textContent = fs.value;
    });
  }
}

function closeSettings() {
  var modal = document.getElementById("settings-modal");
  modal.classList.add("hidden");
  /* Настройки применяются в реальном времени (bindSettingsLive) — при закрытии
     ничего не постим, иначе поля обнулятся (reapply без params). */
}

/* --- Поддержка --- */
function renderDonate(donate) {
  var list = document.getElementById("donate-list");
  if (!list || !donate) return;
  var html = "";
  for (var i = 0; i < donate.length; i++) {
    var d = donate[i];
    html += '<div class="donate-card">';
    html += '<span class="d-title">' + esc(d.title) + "</span>";
    html += '<span class="d-value" title="' + esc(d.value) + '">' + esc(d.value) + "</span>";
    html += '<span class="d-actions">';
    html += '<button class="btn" data-copy="' + esc(d.value) + '">' +
      text("donate.copy") + "</button>";
    if (d.url) {
      html += '<a class="btn" href="' + esc(d.url) + '" target="_blank" rel="noopener">' +
        text("donate.open") + "</a>";
    }
    html += "</span></div>";
  }
  list.innerHTML = html;
  var btns = list.querySelectorAll("[data-copy]");
  for (var j = 0; j < btns.length; j++) {
    btns[j].addEventListener("click", function () {
      copyText(this.getAttribute("data-copy"), "donate.copied");
    });
  }
}

function openSupport() {
  var modal = document.getElementById("support-modal");
  renderDonate(state.ui && state.ui.donate);
  modal.classList.remove("hidden");
}

/* --- Помощь --- */
function helpNumber(value) {
  var formatted = fmtNum(value);
  return state.settings.language === "en" ? formatted : formatted.replace(".", ",");
}

function renderTestRanges() {
  var params = collectParams();
  var ranges = document.getElementById("help-ranges");
  ranges.textContent = "";
  function add(labelKey, value, unit) {
    var label = document.createElement("dt");
    label.textContent = text(labelKey);
    var description = document.createElement("dd");
    description.textContent = value + " " + text(unit);
    ranges.appendChild(label);
    ranges.appendChild(description);
  }
  function range(labelKey, start, step, count, unit) {
    if (!Number.isFinite(start) || !Number.isFinite(step) || !Number.isInteger(count) || count < 1) return;
    var last = start + step * (count - 1);
    var values = helpNumber(start);
    if (last !== start) values += " → " + helpNumber(last);
    add(labelKey, values, unit);
  }

  range("help.distance", params.startRetractiondistance, params.incrementRetractiondistance, 16, "help.mm");
  var axes = [
    ["help.speed", params.startRetractionspeed, params.incrementRetractionspeed, "unit.mm_s"],
    ["help.temperature", params.tempStarthotend, params.tempIncrementhotend, "unit.celsius"],
    ["help.fan", params.speedFan, params.speedFanIncrement, "unit.percent"]
  ];
  axes.forEach(function (axis) {
    if (axis[2] > 0) range(axis[0], axis[1], axis[2], params.NumTests, axis[3]);
  });
  if (params.layerHeight > 0 && Number.isInteger(params.layersTest) && params.layersTest > 0) {
    add("help.block", helpNumber(params.layerHeight * params.layersTest), "help.mm");
  }
  document.getElementById("help-current").hidden = !ranges.childElementCount;
}

function renderHelp() {
  renderTestRanges();
  document.querySelectorAll("[data-help-list]").forEach(function (list) {
    list.innerHTML = text(list.dataset.helpList).split("\n").map(function (line) {
      return "<li>" + esc(line) + "</li>";
    }).join("");
  });

  function startRow(name, start, step) {
    return '<tr><th scope="row">' + name + "</th><td>" + helpNumber(start) +
      "</td><td>" + helpNumber(step) + "</td><td>" + helpNumber(start + 15 * step) + "</td></tr>";
  }
  document.getElementById("help-starts").innerHTML =
    startRow("Direct Drive", 0.2, 0.1) + startRow("Bowden", 1, 0.2);

  var distances = [0.2, 0.3, 0.4, 0.5];
  document.getElementById("help-distances").innerHTML =
    '<tr><th scope="col">' + esc(text("unit.mm_s")) + "</th>" +
    distances.map(function (distance) {
      return '<th scope="col">' + helpNumber(distance) + " " + esc(text("help.mm")) + "</th>";
    }).join("") + "</tr>";

  /* Учебный отпечаток. Как в превью, верхний блок расположен первым. */
  var observations = [
    [40, "string", "string", "gap", "gap"],
    [35, "string", "string", "clear", "gap"],
    [30, "string", "string", "clear", "clear"],
    [25, "string", "string", "string", "clear"],
    [20, "string", "string", "string", "string"]
  ];
  document.getElementById("help-sample").innerHTML = observations.map(function (row) {
    return '<tr><th scope="row">' + row[0] + "</th>" + row.slice(1).map(function (result) {
      return '<td class="sample-' + result + '">' + esc(text("help." + result)) + "</td>";
    }).join("") + "</tr>";
  }).join("");
}

function showHelpPage(page) {
  document.querySelectorAll(".help-nav button").forEach(function (button) {
    var id = button.getAttribute("aria-controls");
    button.setAttribute("aria-pressed", String(id === page));
    document.getElementById(id).hidden = id !== page;
  });
  document.querySelector(".help-body").scrollTop = 0;
}

function openHelp(example) {
  renderHelp();
  document.getElementById("help-modal").classList.remove("hidden");
  showHelpPage(example ? "tower-example" : "help-setup");
  document.querySelector('.help-nav [aria-pressed="true"]').focus();
}

function bindModals() {
  document.querySelectorAll(".help-nav button").forEach(function (button) {
    button.addEventListener("click", function () {
      showHelpPage(button.getAttribute("aria-controls"));
    });
  });
  document.getElementById("save-close").addEventListener("click", closeSave);
  document.getElementById("save-path").addEventListener("input", resetOverwrite);
  document.getElementById("save-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var path = document.getElementById("save-path").value.trim();
    post({ type: "save", path: path, overwrite: path === confirmedPath });
  });
  document.getElementById("save-modal").addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeSave();
  });
  document.getElementById("source-close").addEventListener("click", function () {
    document.getElementById("source-modal").classList.add("hidden");
  });
  document.getElementById("source-modal").addEventListener("click", function (e) {
    if (e.target === this) this.classList.add("hidden");
  });
  document.getElementById("settings-close").addEventListener("click", closeSettings);
  document.getElementById("support-close").addEventListener("click", function () {
    document.getElementById("support-modal").classList.add("hidden");
  });
  document.getElementById("help-close").addEventListener("click", function () {
    document.getElementById("help-modal").classList.add("hidden");
  });
  document.getElementById("settings-modal").addEventListener("click", function (e) {
    if (e.target === this) closeSettings();
  });
  document.getElementById("support-modal").addEventListener("click", function (e) {
    if (e.target === this) this.classList.add("hidden");
  });
  document.getElementById("help-modal").addEventListener("click", function (e) {
    if (e.target === this) this.classList.add("hidden");
  });
}

/* --- Инициализация --- */
function init() {
  if (typeof orca !== "undefined" && orca.onMessage) {
    orca.onMessage(onMessage);
  }
  bindToolbar();
  bindFileInput();
  bindModals();
  bindSettingsLive();
  post({ type: "get_state" });
  /* Масштабирование превью при изменении размеров окна (debounce). */
  var resizeTimer = null;
  window.addEventListener("resize", function () {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(fitPreviews, 80);
  });
  fitPreviews();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
