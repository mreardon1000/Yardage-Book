/**
 * Yardage Book UI. All storage stays in localStorage. Network calls are limited
 * to Open-Meteo for elevation, place search, and forecast.
 */
(function () {
  const L = window.YardageLogic;
  const PDF = window.YardagePDF;
  const APP_BUILD = "2026-12-07-v5";
  const EDITABLE_FIELDS = ["club", "tee", "full", "contact", "flighted"];
  const SHOT_LABEL = { tee: "Tee", full: "Full", contact: "Contact", flighted: "Flighted" };
  const PLUS_SVG = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path stroke-linecap="round" d="M12 4v16m8-8H4"/></svg>';
  const X_SVG = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path stroke-linecap="round" d="M6 18L18 6M6 6l12 12"/></svg>';
  const STAR_PATH = "M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z";
  const GAP_CLASS = {
    good: "gap-badge gap-good inline-flex flex-col items-center justify-center px-1 py-0.5 rounded-md text-xs font-mono font-semibold bg-fairway-950/80 text-fairway-300 border border-fairway-700/60",
    tight: "gap-badge gap-tight inline-flex flex-col items-center justify-center px-1 py-0.5 rounded-md text-xs font-mono font-semibold bg-amber-950/70 text-amber-300 border border-amber-700/60",
    wide: "gap-badge gap-wide inline-flex flex-col items-center justify-center px-1 py-0.5 rounded-md text-xs font-mono font-semibold bg-amber-950/70 text-amber-200 border border-amber-600/80",
    overlap: "gap-badge gap-overlap inline-flex flex-col items-center justify-center px-1 py-0.5 rounded-md text-xs font-mono font-semibold bg-rose-950/70 text-rose-300 border border-rose-700/60"
  };
  const BADGE_IDLE = "inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-mono font-medium bg-slate-950/60 text-slate-400 border border-slate-800";
  const BADGE_UP = "inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold bg-fairway-950/80 text-fairway-300 border border-fairway-700/60";
  const BADGE_DOWN = "inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold bg-amber-950/80 text-amber-300 border border-amber-700/60";

  const $ = (id) => document.getElementById(id);
  const tbody = $("yardage-tbody");
  const saveDot = $("save-dot");
  const saveText = $("save-text");
  const statConfigured = $("stat-configured");
  const statAvgGap = $("stat-avg-gap");
  const confirmModal = $("confirm-modal");
  const confirmTitle = $("confirm-title");
  const confirmBody = $("confirm-body");
  const confirmOk = $("confirm-ok");
  const confirmCancel = $("confirm-cancel");
  const presetsModal = $("presets-modal");
  const presetsEditorList = $("presets-editor-list");
  const coursePresetSelect = $("course-preset-select");
  const toastEl = $("toast");
  const toastMsg = $("toast-message");
  const profileTabsList = $("profile-tabs-list");
  const btnAddProfile = $("btn-add-profile");
  const btnDeleteProfile = $("btn-delete-profile");
  const profileNameInput = $("profile-name-input");
  const cardMainTitle = $("card-main-title");
  const cardProfileBadge = $("card-profile-badge");
  const printConditionsLine1 = $("print-conditions-line1");
  const printConditionsLine2 = $("print-conditions-line2");
  const tempSlider = $("temp-slider");
  const tempValueDisplay = $("temp-value-display");
  const btnResetTemp = $("btn-reset-temp");
  const conditionsBoostBadge = $("conditions-boost-badge");
  const conditionsModel = $("conditions-model");
  const elevationInput = $("elevation-input");
  const tripPlaceLabel = $("trip-place-label");
  const placeResults = $("place-results");
  const placeSearch = $("place-search");
  const lookupResult = $("lookup-result");
  const lookupYards = $("lookup-yards");
  const forecastDate = $("forecast-date");
  const locationModal = $("location-modal");
  const locationBody = $("location-body");
  const btnLocationApply = $("btn-location-apply");
  const btnLocationCourse = $("btn-location-course");
  const forecastModal = $("forecast-modal");
  const forecastBody = $("forecast-body");
  const btnForecastAfternoon = $("btn-forecast-afternoon");
  const btnForecastHigh = $("btn-forecast-high");

  let appState = L.defaultState();
  let yardageData = appState.profiles[0].clubs;
  let saveTimeout = null;
  let toastTimer = null;
  let modalDepth = 0;
  let confirmSeq = 0;
  let draftPresets = [];
  let lookupTarget = null;
  let lookupScroll = false;
  let placeSeq = 0;

  function current() {
    return appState.profiles[appState.activeProfile];
  }

  function getActiveElevation() {
    const elev = current() && current().elevation;
    return typeof elev === "number" && !Number.isNaN(elev) ? elev : 0;
  }

  function getActiveTemperature() {
    const temp = current() && current().temperature;
    return typeof temp === "number" && !Number.isNaN(temp) ? temp : L.BASE_TEMP_F;
  }

  function rawUsage() {
    const has = (key) => yardageData.some((row) => String(row[key] ?? "").trim() !== "");
    return { tee: has("tee"), full: has("full"), contact: has("contact"), flighted: has("flighted") };
  }

  function showToast(message) {
    if (!toastEl || !toastMsg) return;
    toastMsg.textContent = message;
    toastEl.classList.remove("translate-y-16", "opacity-0");
    toastEl.classList.add("translate-y-0", "opacity-100");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add("translate-y-16", "opacity-0");
      toastEl.classList.remove("translate-y-0", "opacity-100");
    }, 3200);
  }

  function openModal(modal) {
    modal._previouslyFocused = document.activeElement;
    modal.classList.remove("is-hidden");
    modalDepth += 1;
    document.body.classList.add("overflow-hidden");
    const app = $("app");
    if (app) app.inert = true;
    modal._onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (typeof modal._onDismiss === "function") modal._onDismiss();
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = [...modal.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])')]
        .filter((node) => !node.closest(".is-hidden") && node.offsetParent !== null);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", modal._onKey);
    const initial = modal.querySelector("[data-initial-focus]") || modal.querySelector(".modal-panel");
    if (initial) initial.focus();
  }

  function closeModal(modal) {
    if (!modal || modal.classList.contains("is-hidden")) return;
    modal.classList.add("is-hidden");
    document.removeEventListener("keydown", modal._onKey);
    modalDepth = Math.max(0, modalDepth - 1);
    if (modalDepth === 0) {
      document.body.classList.remove("overflow-hidden");
      const app = $("app");
      if (app) app.inert = false;
    }
    const prev = modal._previouslyFocused;
    if (prev && typeof prev.focus === "function") prev.focus();
  }

  function bindBackdrop(modal) {
    modal.addEventListener("click", (event) => {
      if (event.target === modal && typeof modal._onDismiss === "function") modal._onDismiss();
    });
  }

  function askConfirm(opts) {
    const seq = ++confirmSeq;
    confirmTitle.textContent = opts.title;
    confirmBody.textContent = opts.body;
    confirmOk.textContent = opts.confirmLabel || "Confirm";
    confirmOk.className = opts.danger
      ? "touch-target px-4 rounded-xl text-sm font-medium bg-rose-600 hover:bg-rose-500 text-white"
      : "touch-target px-4 rounded-xl text-sm font-medium bg-fairway-600 hover:bg-fairway-500 text-white";
    return new Promise((resolve) => {
      let done = false;
      const finish = (value) => {
        if (done || seq !== confirmSeq) return;
        done = true;
        closeModal(confirmModal);
        resolve(value);
      };
      confirmModal._onDismiss = () => finish(false);
      confirmOk.onclick = () => finish(true);
      confirmCancel.onclick = () => finish(false);
      openModal(confirmModal);
    });
  }

  function saveData() {
    if (saveDot && saveText) {
      saveDot.className = "w-1.5 h-1.5 rounded-full bg-amber-400";
      saveText.textContent = "Saving...";
    }
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      try {
        localStorage.setItem(L.STORAGE_KEY, JSON.stringify(appState));
        if (saveDot && saveText) {
          saveDot.className = "w-1.5 h-1.5 rounded-full bg-emerald-400";
          saveText.textContent = "Saved";
        }
      } catch (err) {
        console.error("Failed to save yardage data:", err);
        if (saveDot && saveText) {
          saveDot.className = "w-1.5 h-1.5 rounded-full bg-rose-400";
          saveText.textContent = "Save error";
        }
      }
    }, 150);
  }

  function loadData() {
    try {
      const rawV2 = localStorage.getItem(L.STORAGE_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2);
        if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
          appState = L.migrateV2(parsed);
          return;
        }
      }
    } catch (err) {
      console.error("Failed to load saved yardage data:", err);
    }
    try {
      const rawV1 = localStorage.getItem(L.LEGACY_STORAGE_KEY);
      if (rawV1) {
        appState = L.migrateV1(JSON.parse(rawV1));
        return;
      }
    } catch (err) {
      console.error("Failed to load legacy yardage data:", err);
    }
    appState = L.defaultState();
  }

  function fitCourseSelectToText() {
    if (!coursePresetSelect) return;
    const selected = coursePresetSelect.options[coursePresetSelect.selectedIndex];
    const label = selected ? selected.textContent : "Course";
    const canvas = fitCourseSelectToText.canvas || (fitCourseSelectToText.canvas = document.createElement("canvas"));
    const context = canvas.getContext("2d");
    context.font = window.getComputedStyle(coursePresetSelect).font;
    const textWidth = context.measureText(label).width;
    const maxWidth = Math.max(160, Math.min(420, window.innerWidth - 48));
    coursePresetSelect.style.width = `${Math.min(maxWidth, Math.ceil(textWidth + 48))}px`;
  }

  function renderCoursePresets() {
    const profile = current();
    const presets = L.normalizeCoursePresets(appState.coursePresets);
    appState.coursePresets = presets;
    coursePresetSelect.replaceChildren();
    presets.forEach((preset) => {
      const option = document.createElement("option");
      option.value = preset.id;
      const elev = preset.id === L.SEA_LEVEL_ID ? 0 : (Number(preset.elevation) || 0);
      option.textContent = `${preset.favorite ? "★ " : ""}${preset.name} (${L.formatFeet(elev)} ft)`;
      coursePresetSelect.appendChild(option);
    });
    if (profile.selectedCourseId && presets.some((preset) => preset.id === profile.selectedCourseId)) {
      coursePresetSelect.value = profile.selectedCourseId;
    } else {
      const custom = document.createElement("option");
      custom.value = "custom";
      custom.textContent = `Custom (${L.formatFeet(profile.elevation)} ft)`;
      coursePresetSelect.appendChild(custom);
      coursePresetSelect.value = "custom";
    }
    fitCourseSelectToText();
  }

  function renderTripLabel() {
    const trip = appState.settings && appState.settings.tripLocation;
    if (!trip) {
      tripPlaceLabel.textContent = "Trip place: not set. Search for a course or town, or use your location.";
      return;
    }
    tripPlaceLabel.textContent = `Trip place: ${trip.label} · ${L.formatFeet(trip.elevationFt)} ft. Forecast uses this place.`;
  }

  function syncConditionsUI() {
    const profile = current();
    const elev = getActiveElevation();
    const temp = getActiveTemperature();
    tempSlider.min = String(Math.min(20, Math.round(temp)));
    tempSlider.max = String(Math.max(120, Math.round(temp)));
    tempSlider.value = String(Math.round(temp));
    tempValueDisplay.textContent = `${Math.round(temp)}°F`;
    const atBase = Math.round(temp) === L.BASE_TEMP_F;
    btnResetTemp.classList.toggle("invisible", atBase);
    btnResetTemp.disabled = atBase;
    btnResetTemp.setAttribute("aria-hidden", atBase ? "true" : "false");
    tempValueDisplay.className = atBase
      ? "tabular-nums font-mono text-sm font-semibold text-slate-200 w-14 text-right"
      : (temp > L.BASE_TEMP_F
        ? "tabular-nums font-mono text-sm font-semibold text-amber-300 w-14 text-right"
        : "tabular-nums font-mono text-sm font-semibold text-sky-300 w-14 text-right");
    if (document.activeElement !== elevationInput) elevationInput.value = String(Math.round(elev));
    const parts = L.conditionsBreakdown(elev, temp);
    const net = parts.netPct;
    conditionsModel.textContent = L.modelDetail(elev, temp);
    conditionsBoostBadge.textContent = `${L.formatSignedPercent(net)} net carry`;
    conditionsBoostBadge.className = elev === 0 && Math.round(temp) === L.BASE_TEMP_F ? BADGE_IDLE : (net >= 0 ? BADGE_UP : BADGE_DOWN);
    cardMainTitle.textContent = L.courseTitle({
      elevation: elev,
      selectedCourseId: profile.selectedCourseId,
      presets: appState.coursePresets,
      tripLocation: appState.settings.tripLocation
    });
    printConditionsLine1.textContent = `${L.formatFeet(elev)} ft · ${Math.round(temp)}°F`;
    printConditionsLine2.textContent = `${L.formatSignedPercent(net)} carry`;
    renderTripLabel();
    renderCoursePresets();
  }

  function syncProfileUI() {
    if (!Array.isArray(appState.profiles) || appState.profiles.length === 0) {
      appState = L.defaultState();
    }
    if (appState.activeProfile < 0 || appState.activeProfile >= appState.profiles.length) appState.activeProfile = 0;
    const idx = appState.activeProfile;
    yardageData = appState.profiles[idx].clubs;
    profileTabsList.replaceChildren();
    appState.profiles.forEach((profile, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("role", "tab");
      btn.dataset.profileIdx = String(i);
      const name = (profile.name || "").trim() || `Golfer ${i + 1}`;
      btn.textContent = name;
      const isActive = i === idx;
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
      btn.className = isActive
        ? "min-h-[44px] px-3 rounded-lg text-xs font-semibold bg-fairway-600 text-white border border-fairway-500/60"
        : "min-h-[44px] px-3 rounded-lg text-xs font-medium bg-slate-950/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-slate-800";
      btn.addEventListener("click", () => {
        if (appState.activeProfile === i) return;
        appState.activeProfile = i;
        syncProfileUI();
        saveData();
        renderTable();
        showToast(`Switched to ${appState.profiles[i].name || `Golfer ${i + 1}`}`);
      });
      profileTabsList.appendChild(btn);
    });
    const activeName = appState.profiles[idx].name || `Golfer ${idx + 1}`;
    profileNameInput.value = activeName;
    cardProfileBadge.textContent = activeName.trim() || `Golfer ${idx + 1}`;
    btnDeleteProfile.classList.toggle("is-hidden", appState.profiles.length < 2);
    syncConditionsUI();
  }

  function focusCell(rowIdx, field, caret) {
    if (rowIdx < 0 || rowIdx >= yardageData.length) return;
    const input = tbody.querySelector(`input[data-row="${rowIdx}"][data-field="${field}"]`);
    if (!input) return;
    input.focus();
    try {
      if (caret === "start") input.setSelectionRange(0, 0);
      else if (caret === "end") input.setSelectionRange(input.value.length, input.value.length);
      else input.select();
    } catch (err) {
      /* Some browsers omit selection on number inputs. */
    }
  }

  function setGapCell(cell, diff) {
    cell.replaceChildren();
    if (!Number.isFinite(diff)) {
      const dash = document.createElement("span");
      dash.className = "text-slate-600 font-mono text-xs";
      dash.textContent = "—";
      cell.appendChild(dash);
      return;
    }
    const tone = L.gapTone(diff);
    const badge = document.createElement("span");
    badge.className = GAP_CLASS[tone] || GAP_CLASS.overlap;
    badge.setAttribute("aria-label", `${diff} yard gap, ${L.gapLabel(tone)}`);
    const num = document.createElement("span");
    num.textContent = `${diff}y`;
    const word = document.createElement("span");
    word.className = "block font-sans font-semibold normal-case tracking-normal text-[10px] leading-tight";
    word.textContent = L.gapLabel(tone);
    badge.append(num, word);
    cell.appendChild(badge);
  }

  function updateGapsAndStats() {
    const elev = getActiveElevation();
    const temp = getActiveTemperature();
    let configured = 0;
    yardageData.forEach((row, idx) => {
      if (["tee", "full", "contact", "flighted"].some((key) => String(row[key] ?? "").trim() !== "")) configured += 1;
      const gapCell = tbody.querySelector(`[data-gap-row="${idx}"]`);
      if (!gapCell) return;
      const curr = parseInt(L.toDisplayYardage(row.full, elev, temp), 10);
      const next = yardageData[idx + 1];
      const nextVal = next ? parseInt(L.toDisplayYardage(next.full, elev, temp), 10) : NaN;
      setGapCell(gapCell, Number.isFinite(curr) && Number.isFinite(nextVal) ? curr - nextVal : NaN);
    });
    const gaps = L.ironWedgeGaps(yardageData, elev, temp);
    statConfigured.textContent = `${configured} / ${yardageData.length}`;
    statAvgGap.textContent = gaps.length ? `${(gaps.reduce((sum, value) => sum + value, 0) / gaps.length).toFixed(1)} yds` : "—";
  }

  function syncPrintColumnVisibility() {
    const usage = rawUsage();
    const any = usage.tee || usage.full || usage.contact || usage.flighted;
    ["tee", "full", "contact", "flighted"].forEach((key) => {
      const show = any ? usage[key] : key === "full";
      document.querySelectorAll(`[data-col-key="${key}"]`).forEach((el) => {
        el.classList.toggle("print-hide-col", !show);
      });
    });
    document.querySelectorAll('[data-col-key="gap"]').forEach((el) => el.classList.add("print-hide-col"));
  }

  function clearLookupMarks() {
    tbody.querySelectorAll(".lookup-tag").forEach((el) => el.remove());
    tbody.querySelectorAll(".cell-lookup-best, .cell-lookup-above, .cell-lookup-below").forEach((el) => {
      el.classList.remove("cell-lookup-best", "cell-lookup-above", "cell-lookup-below");
    });
    tbody.querySelectorAll("input[data-base-label]").forEach((input) => {
      input.setAttribute("aria-label", input.dataset.baseLabel);
    });
  }

  function markLookup(option, className, tag, scroll) {
    if (!option) return;
    const input = tbody.querySelector(`input[data-row="${option.index}"][data-field="${option.shot}"]`);
    if (!input) return;
    const td = input.closest("td");
    td.classList.add(className);
    const label = document.createElement("span");
    label.className = "lookup-tag no-print";
    label.textContent = tag;
    td.appendChild(label);
    input.setAttribute("aria-label", `${tag}. ${input.dataset.baseLabel || ""}`);
    if (scroll) input.scrollIntoView({ block: "center", inline: "nearest" });
  }

  function sameCell(a, b) {
    return Boolean(a && b && a.index === b.index && a.shot === b.shot);
  }

  function paintLookup() {
    clearLookupMarks();
    if (lookupTarget == null) {
      lookupResult.textContent = "";
      return;
    }
    const result = L.lookupDistance(yardageData, lookupTarget, getActiveElevation(), getActiveTemperature());
    lookupResult.textContent = L.describeLookup(result);
    if (!result.best) return;
    const scroll = lookupScroll;
    lookupScroll = false;
    markLookup(result.best, "cell-lookup-best", "Best", scroll);
    if (!sameCell(result.above, result.best)) markLookup(result.above, "cell-lookup-above", "Longer", false);
    if (!sameCell(result.below, result.best) && !sameCell(result.below, result.above)) {
      markLookup(result.below, "cell-lookup-below", "Shorter", false);
    }
  }

  function renderTable() {
    tbody.replaceChildren();
    const elev = getActiveElevation();
    const temp = getActiveTemperature();
    yardageData.forEach((row, rowIdx) => {
      const tr = document.createElement("tr");
      tr.className = "hover:bg-slate-800/40";
      const tdClub = document.createElement("td");
      tdClub.dataset.colKey = "club";
      tdClub.className = "py-2 px-0.5 text-center align-top";
      const clubWrap = document.createElement("div");
      clubWrap.className = "flex flex-col items-center gap-1";
      const clubInput = document.createElement("input");
      clubInput.type = "text";
      clubInput.value = row.club || "";
      clubInput.placeholder = "Club";
      clubInput.autocomplete = "off";
      clubInput.autocapitalize = "off";
      clubInput.spellcheck = false;
      clubInput.dataset.row = String(rowIdx);
      clubInput.dataset.field = "club";
      clubInput.dataset.baseLabel = `Club name row ${rowIdx + 1}`;
      clubInput.setAttribute("aria-label", clubInput.dataset.baseLabel);
      clubInput.className = "cell-input min-h-[44px] w-full text-center bg-transparent hover:bg-slate-800/80 focus:bg-slate-950 border border-transparent focus:border-fairway-500 rounded-lg px-1 text-sm font-semibold text-white placeholder-slate-600 focus:outline-none";
      const actions = document.createElement("div");
      actions.className = "no-print flex items-center justify-center";
      const clubName = (row.club || "").trim() || `row ${rowIdx + 1}`;
      actions.append(
        iconButton("insert", rowIdx, `Insert club below ${clubName}`, PLUS_SVG),
        iconButton("delete", rowIdx, `Remove ${clubName}`, X_SVG)
      );
      clubWrap.append(clubInput, actions);
      tdClub.appendChild(clubWrap);
      tr.appendChild(tdClub);

      [
        { key: "tee", full: false },
        { key: "full", full: true },
        { key: "gap", gap: true },
        { key: "contact", full: false },
        { key: "flighted", full: false }
      ].forEach((col) => {
        const td = document.createElement("td");
        td.dataset.colKey = col.key;
        if (col.gap) {
          td.className = "py-2 px-1 text-center align-middle";
          td.dataset.gapRow = String(rowIdx);
          tr.appendChild(td);
          return;
        }
        td.className = col.full
          ? "py-2 px-1 text-center align-top bg-fairway-950/25"
          : "py-2 px-1 text-center align-top";
        const input = document.createElement("input");
        input.type = "text";
        input.inputMode = "numeric";
        input.pattern = "[0-9]*";
        input.enterKeyHint = "done";
        input.autocomplete = "off";
        input.placeholder = "—";
        input.value = L.toDisplayYardage(row[col.key], elev, temp);
        input.dataset.row = String(rowIdx);
        input.dataset.field = col.key;
        input.dataset.baseLabel = `${row.club || "Club"} ${SHOT_LABEL[col.key]} yardage`;
        input.setAttribute("aria-label", input.dataset.baseLabel);
        input.className = col.full
          ? "cell-input tabular-nums font-mono min-h-[44px] w-full text-center bg-transparent hover:bg-fairway-900/40 focus:bg-slate-950 border border-transparent focus:border-fairway-400 rounded-lg text-sm font-bold text-fairway-200 placeholder-slate-600 focus:outline-none"
          : "cell-input tabular-nums font-mono min-h-[44px] w-full text-center bg-transparent hover:bg-slate-800/80 focus:bg-slate-950 border border-transparent focus:border-fairway-500 rounded-lg text-sm font-medium text-slate-200 placeholder-slate-600 focus:outline-none";
        td.appendChild(input);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    updateGapsAndStats();
    syncPrintColumnVisibility();
    paintLookup();
  }

  function iconButton(action, rowIdx, label, svg) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "touch-target no-print inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800";
    btn.dataset.action = action;
    btn.dataset.row = String(rowIdx);
    btn.setAttribute("aria-label", label);
    btn.title = label;
    btn.innerHTML = svg;
    return btn;
  }

  function setTemperature(value, options) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return;
    current().temperature = n;
    syncConditionsUI();
    saveData();
    renderTable();
    if (options && options.toast) showToast(options.toast);
  }

  function slug(value) {
    return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "yardage";
  }

  async function shareOrDownload(blob, filename, title) {
    const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
    const payload = { files: [file], title };
    try {
      if (navigator.canShare && navigator.canShare(payload)) {
        await navigator.share(payload);
        return "shared";
      }
    } catch (err) {
      if (err && err.name === "AbortError") return "aborted";
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return "downloaded";
  }

  async function fetchJSON(url) {
    let response;
    try {
      response = await fetch(url);
    } catch (err) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error(L.offlineMessage());
      throw new Error(L.networkMessage());
    }
    if (!response.ok) throw new Error(L.networkMessage());
    return response.json();
  }

  function applyTrip(place, selectedCourseId) {
    const profile = current();
    profile.elevation = place.elevationFt;
    profile.selectedCourseId = selectedCourseId || null;
    appState.settings.tripLocation = {
      name: place.name,
      label: place.label || place.name,
      latitude: place.latitude,
      longitude: place.longitude,
      elevationFt: place.elevationFt
    };
    syncProfileUI();
    saveData();
    renderTable();
  }

  function upsertPreset(place) {
    const existing = appState.coursePresets.find((preset) => (
      preset.id !== L.SEA_LEVEL_ID && preset.name.trim().toLowerCase() === place.name.trim().toLowerCase()
    ));
    if (existing) {
      existing.elevation = place.elevationFt;
      existing.latitude = place.latitude;
      existing.longitude = place.longitude;
      appState.coursePresets = L.normalizeCoursePresets(appState.coursePresets);
      return existing.id;
    }
    const id = L.createId("course");
    appState.coursePresets.push({
      id,
      name: place.name,
      elevation: place.elevationFt,
      favorite: false,
      latitude: place.latitude,
      longitude: place.longitude
    });
    appState.coursePresets = L.normalizeCoursePresets(appState.coursePresets);
    return id;
  }

  function renderPlaceResults(results) {
    placeResults.replaceChildren();
    if (!results.length) {
      placeResults.classList.add("is-hidden");
      return;
    }
    placeResults.classList.remove("is-hidden");
    results.forEach((place) => {
      const item = document.createElement("li");
      item.className = "rounded-xl border border-slate-800 bg-slate-950/70 p-2 space-y-2";
      const name = document.createElement("p");
      name.className = "text-sm text-white";
      name.textContent = place.label;
      const elev = document.createElement("p");
      elev.className = "text-xs font-mono text-fairway-300";
      elev.textContent = place.elevationFt == null ? "Elevation unavailable" : `${L.formatFeet(place.elevationFt)} ft`;
      const actions = document.createElement("div");
      actions.className = "flex flex-wrap gap-2";
      const useBtn = document.createElement("button");
      useBtn.type = "button";
      useBtn.className = "touch-target flex-1 px-3 rounded-lg text-sm font-medium bg-fairway-600 hover:bg-fairway-500 text-white disabled:opacity-40";
      useBtn.textContent = "Use elevation";
      useBtn.disabled = place.elevationFt == null;
      useBtn.addEventListener("click", () => {
        applyTrip(place, null);
        placeResults.classList.add("is-hidden");
        showToast(`Elevation set to ${L.formatFeet(place.elevationFt)} ft for ${place.name}`);
      });
      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "touch-target flex-1 px-3 rounded-lg text-sm font-medium bg-slate-800 text-slate-100 border border-slate-700 disabled:opacity-40";
      saveBtn.textContent = "Save course";
      saveBtn.disabled = place.elevationFt == null;
      saveBtn.addEventListener("click", () => {
        const id = upsertPreset(place);
        applyTrip(place, id);
        placeResults.classList.add("is-hidden");
        showToast(`Saved ${place.name} at ${L.formatFeet(place.elevationFt)} ft`);
      });
      actions.append(useBtn, saveBtn);
      item.append(name, elev, actions);
      placeResults.appendChild(item);
    });
  }

  async function searchPlaces() {
    const query = placeSearch.value.trim();
    if (query.length < 2) {
      showToast("Enter a course or town name.");
      return;
    }
    const seq = ++placeSeq;
    $("btn-search-place").disabled = true;
    try {
      const json = await fetchJSON(L.buildGeocodingUrl(query));
      let results = L.parseGeocodingResults(json);
      if (seq !== placeSeq) return;
      if (!results.length) {
        renderPlaceResults([]);
        showToast("No places found. Try a town or a shorter name.");
        return;
      }
      for (let i = 0; i < results.length; i += 1) {
        if (results[i].elevationFt != null) continue;
        try {
          const elevJson = await fetchJSON(L.buildElevationUrl(results[i].latitude, results[i].longitude));
          results[i].elevationFt = L.parseElevationFeet(elevJson);
        } catch (err) {
          results[i].elevationFt = null;
        }
      }
      if (seq !== placeSeq) return;
      results = results.filter((place) => place.elevationFt != null);
      renderPlaceResults(results);
      if (!results.length) showToast("Places were found, but elevation was unavailable. Type it manually.");
    } catch (err) {
      if (seq === placeSeq) showToast(err.message || L.networkMessage());
    } finally {
      if (seq === placeSeq) $("btn-search-place").disabled = false;
    }
  }

  function geoMessage(err) {
    const code = err && err.code;
    if (code === 1) return "Location permission was denied. Search for the course or type the elevation.";
    if (code === 2) return "Location is unavailable. Search for the course or type the elevation.";
    if (code === 3) return "Location timed out. Try again, or type the elevation.";
    return "Location could not be read. Search for the course or type the elevation.";
  }

  function openLocationResult(info) {
    const suggestion = info.suggestion || { byDistance: null, byElevation: null };
    const lines = [`Elevation here is ${L.formatFeet(info.elevationFt)} ft.`];
    let course = null;
    let courseNote = "";
    if (suggestion.byDistance) {
      course = suggestion.byDistance.preset;
      courseNote = `${course.name} is the nearest saved course, ${suggestion.byDistance.distanceMi.toFixed(1)} mi away at ${L.formatFeet(course.elevation)} ft.`;
    } else if (suggestion.byElevation) {
      course = suggestion.byElevation.preset;
      courseNote = `${course.name} is the closest saved course by elevation (${L.formatFeet(course.elevation)} ft, ${Math.round(suggestion.byElevation.diffFt)} ft off).`;
    } else {
      courseNote = "None of the saved courses are close to this spot.";
    }
    lines.push(courseNote, "Use this elevation for the active profile, or switch to the saved course.");
    locationBody.textContent = lines.join("\n");
    btnLocationApply.onclick = () => {
      applyTrip({
        name: "Current location",
        label: "Current location",
        latitude: info.latitude,
        longitude: info.longitude,
        elevationFt: info.elevationFt
      }, null);
      closeModal(locationModal);
      showToast(`Elevation set to ${L.formatFeet(info.elevationFt)} ft from your location`);
    };
    if (course) {
      btnLocationCourse.classList.remove("is-hidden");
      btnLocationCourse.textContent = `Use ${course.name}`;
      btnLocationCourse.onclick = () => {
        current().selectedCourseId = course.id;
        current().elevation = course.id === L.SEA_LEVEL_ID ? 0 : (Number(course.elevation) || 0);
        if (course.latitude != null && course.longitude != null) {
          appState.settings.tripLocation = {
            name: course.name,
            label: course.name,
            latitude: course.latitude,
            longitude: course.longitude,
            elevationFt: current().elevation
          };
        }
        syncProfileUI();
        saveData();
        renderTable();
        closeModal(locationModal);
        showToast(`Using ${course.name}`);
      };
    } else {
      btnLocationCourse.classList.add("is-hidden");
    }
    openModal(locationModal);
  }

  async function useMyLocation() {
    const ok = await askConfirm({
      title: "Use this device’s location?",
      body: "Yardage Book will ask the browser for this device’s location, then send those coordinates to Open-Meteo to look up elevation. Nothing is sent to a Yardage Book server. You can search for a course or type the elevation instead. If you are offline, the lookup will fail and your saved yardages stay on this device.",
      confirmLabel: "Continue",
      danger: false
    });
    if (!ok) return;
    if (!navigator.geolocation) {
      showToast("This browser cannot share location. Search for a course or type the elevation.");
      return;
    }
    let position;
    try {
      position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
      });
    } catch (err) {
      showToast(geoMessage(err));
      return;
    }
    const latitude = position.coords.latitude;
    const longitude = position.coords.longitude;
    let elevationFt;
    try {
      const json = await fetchJSON(L.buildElevationUrl(latitude, longitude));
      elevationFt = L.parseElevationFeet(json);
    } catch (err) {
      showToast(err.message || L.networkMessage());
      return;
    }
    if (elevationFt == null) {
      showToast("The elevation service did not return a value. Type the elevation manually.");
      return;
    }
    openLocationResult({
      latitude,
      longitude,
      elevationFt,
      suggestion: L.nearestSavedCourse(appState.coursePresets, { latitude, longitude, elevationFt })
    });
  }

  function openForecastModal(trip, date, parsed) {
    const when = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    forecastBody.textContent = [
      `Place: ${trip.label}`,
      `Date: ${when}`,
      parsed.afternoonF == null ? "Afternoon: unavailable" : `Afternoon (noon to 3pm): ${parsed.afternoonF}°F`,
      parsed.highF == null ? "High: unavailable" : `High: ${parsed.highF}°F`,
      parsed.lowF == null ? "Low: unavailable" : `Low: ${parsed.lowF}°F`,
      "Applying a forecast sets the manual temperature. You can move the slider afterward."
    ].join("\n");
    btnForecastAfternoon.classList.toggle("is-hidden", parsed.afternoonF == null);
    btnForecastHigh.classList.toggle("is-hidden", parsed.highF == null);
    btnForecastAfternoon.onclick = () => {
      closeModal(forecastModal);
      setTemperature(parsed.afternoonF, { toast: `Temperature set to ${parsed.afternoonF}°F from the afternoon forecast.` });
    };
    btnForecastHigh.onclick = () => {
      closeModal(forecastModal);
      setTemperature(parsed.highF, { toast: `Temperature set to ${parsed.highF}°F from the daily high.` });
    };
    openModal(forecastModal);
  }

  async function useForecast() {
    const trip = appState.settings.tripLocation;
    if (!trip) {
      showToast("Search for the trip course or use your location first. The slider still sets temperature manually.");
      return;
    }
    const date = forecastDate.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      showToast("Choose a round date. You can still set temperature with the slider.");
      return;
    }
    const button = $("btn-forecast");
    button.disabled = true;
    try {
      const json = await fetchJSON(L.buildForecastUrl(trip.latitude, trip.longitude, date));
      const parsed = L.parseForecast(json, date);
      if (parsed.afternoonF == null && parsed.highF == null) {
        showToast("The forecast did not include a temperature. Enter one with the slider.");
        return;
      }
      openForecastModal(trip, date, parsed);
    } catch (err) {
      showToast(err.message || L.networkMessage());
    } finally {
      button.disabled = false;
    }
  }

  function cardModel() {
    const elev = getActiveElevation();
    const temp = getActiveTemperature();
    const profile = current();
    const usage = rawUsage();
    const any = usage.tee || usage.full || usage.contact || usage.flighted;
    const columns = [{ key: "club", label: "Club" }];
    ["tee", "full", "contact", "flighted"].forEach((key) => {
      if (any ? usage[key] : key === "full") columns.push({ key, label: SHOT_LABEL[key] });
    });
    const rows = yardageData.map((row) => {
      const out = { club: row.club || "" };
      columns.forEach((col) => {
        if (col.key !== "club") out[col.key] = L.toDisplayYardage(row[col.key], elev, temp);
      });
      return out;
    });
    const net = (L.getConditionsMultiplier(elev, temp) - 1) * 100;
    return {
      title: L.courseTitle({
        elevation: elev,
        selectedCourseId: profile.selectedCourseId,
        presets: appState.coursePresets,
        tripLocation: appState.settings.tripLocation
      }),
      profile: (profile.name || "").trim() || "Golfer",
      conditionsLine: `${L.formatFeet(elev)} ft · ${Math.round(temp)}°F · ${L.formatSignedPercent(net)}`,
      modelNote: L.modelRateLabel(),
      columns,
      rows
    };
  }

  function starButton(preset, index) {
    const btn = document.createElement("button");
    btn.type = "button";
    const fav = Boolean(preset.favorite);
    btn.dataset.toggleFav = String(index);
    btn.dataset.fav = fav ? "true" : "false";
    btn.className = fav
      ? "touch-target rounded-lg text-amber-300 bg-amber-950/40 border border-amber-700/50"
      : "touch-target rounded-lg text-slate-400 hover:text-amber-300 hover:bg-slate-800 border border-slate-700";
    btn.setAttribute("aria-pressed", fav ? "true" : "false");
    btn.setAttribute("aria-label", `${fav ? "Unfavorite" : "Favorite"} ${preset.name || "course"}`);
    btn.innerHTML = `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="${fav ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linejoin="round" d="${STAR_PATH}"/></svg>`;
    return btn;
  }

  function renderPresetsEditor(presets) {
    draftPresets = L.normalizeCoursePresets(presets, { keepBlankName: true });
    presetsEditorList.replaceChildren();
    draftPresets.forEach((preset, index) => {
      const card = document.createElement("div");
      card.dataset.presetRow = "true";
      card.dataset.presetId = preset.id;
      card.className = "rounded-xl border border-slate-800 p-2 space-y-2";
      if (index === 0 || preset.id === L.SEA_LEVEL_ID) {
        card.dataset.locked = "true";
        const title = document.createElement("p");
        title.className = "text-sm font-semibold text-fairway-200";
        title.textContent = "Sea Level";
        const meta = document.createElement("p");
        meta.className = "text-xs text-slate-400";
        meta.textContent = "Baseline · 0 ft · cannot be removed";
        card.append(title, meta);
      } else {
        const top = document.createElement("div");
        top.className = "flex items-center gap-2";
        const name = document.createElement("input");
        name.type = "text";
        name.dataset.presetName = String(index);
        name.value = preset.name || "";
        name.placeholder = "Course name";
        name.setAttribute("aria-label", "Course name");
        name.className = "min-h-[44px] flex-1 bg-slate-950 border border-slate-700 focus:border-fairway-500 focus:outline-none rounded-lg px-3 text-sm text-white";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.dataset.removePreset = String(index);
        remove.className = "touch-target rounded-lg text-slate-300 hover:text-rose-300 hover:bg-rose-950/40";
        remove.setAttribute("aria-label", `Remove ${preset.name || "course"}`);
        remove.innerHTML = X_SVG;
        top.append(starButton(preset, index), name, remove);
        const elevLabel = document.createElement("label");
        elevLabel.className = "flex items-center gap-2 text-xs text-slate-400";
        elevLabel.append(document.createTextNode("Elevation (ft)"));
        const elev = document.createElement("input");
        elev.type = "number";
        elev.step = "10";
        elev.dataset.presetElev = String(index);
        elev.value = String(Number(preset.elevation) || 0);
        elev.setAttribute("aria-label", `Elevation for ${preset.name || "course"}`);
        elev.className = "min-h-[44px] w-28 bg-slate-950 border border-slate-700 focus:border-fairway-500 focus:outline-none rounded-lg px-3 text-sm font-mono text-white";
        elevLabel.appendChild(elev);
        card.append(top, elevLabel);
      }
      presetsEditorList.appendChild(card);
    });
  }

  function collectDraft() {
    const list = [{ ...L.SEA_LEVEL_PRESET }];
    presetsEditorList.querySelectorAll("[data-preset-row]").forEach((row) => {
      if (row.dataset.locked === "true") return;
      const id = row.dataset.presetId;
      const prior = draftPresets.find((preset) => preset.id === id) || {};
      const item = {
        id,
        name: row.querySelector("[data-preset-name]").value,
        elevation: parseInt(row.querySelector("[data-preset-elev]").value, 10) || 0,
        favorite: row.querySelector("[data-toggle-fav]").dataset.fav === "true"
      };
      if (prior.latitude != null && prior.longitude != null) {
        item.latitude = prior.latitude;
        item.longitude = prior.longitude;
      }
      list.push(item);
    });
    return list;
  }

  function commitPresets(next) {
    appState.coursePresets = L.normalizeCoursePresets(next);
    appState.profiles.forEach((profile) => {
      if (!profile.selectedCourseId) return;
      const match = appState.coursePresets.find((preset) => preset.id === profile.selectedCourseId);
      if (!match) profile.selectedCourseId = null;
      else profile.elevation = match.id === L.SEA_LEVEL_ID ? 0 : (Number(match.elevation) || 0);
    });
  }

  function downloadText(filename, text, type) {
    return shareOrDownload(new Blob([text], { type }), filename, filename);
  }

  function wireEvents() {
    [confirmModal, presetsModal, locationModal, forecastModal].forEach(bindBackdrop);
    presetsModal._onDismiss = () => closeModal(presetsModal);
    locationModal._onDismiss = () => closeModal(locationModal);
    forecastModal._onDismiss = () => closeModal(forecastModal);
    $("btn-location-close").addEventListener("click", () => closeModal(locationModal));
    $("btn-forecast-cancel").addEventListener("click", () => closeModal(forecastModal));
    $("presets-modal-close").addEventListener("click", () => closeModal(presetsModal));
    $("presets-modal-cancel").addEventListener("click", () => closeModal(presetsModal));

    tbody.addEventListener("input", (event) => {
      const target = event.target;
      if (!target.matches("input[data-row][data-field]")) return;
      const rowIdx = parseInt(target.dataset.row, 10);
      const field = target.dataset.field;
      if (!yardageData[rowIdx]) return;
      if (field === "club") yardageData[rowIdx].club = target.value;
      else {
        const cleaned = target.value.replace(/[^0-9]/g, "");
        if (cleaned !== target.value) target.value = cleaned;
        yardageData[rowIdx][field] = L.toBaseYardage(cleaned, getActiveElevation(), getActiveTemperature());
      }
      updateGapsAndStats();
      syncPrintColumnVisibility();
      paintLookup();
      saveData();
    });

    tbody.addEventListener("keydown", (event) => {
      const target = event.target;
      if (!target.matches("input[data-row][data-field]")) return;
      const rowIdx = parseInt(target.dataset.row, 10);
      const field = target.dataset.field;
      const colIdx = EDITABLE_FIELDS.indexOf(field);
      if (event.key === "Enter" || event.key === "ArrowDown") {
        event.preventDefault();
        focusCell(rowIdx + 1, field, "all");
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        focusCell(rowIdx - 1, field, "all");
      } else if ((event.key === "ArrowRight" || event.key === "ArrowLeft") && field !== "club") {
        let start = null;
        let end = null;
        try {
          start = target.selectionStart;
          end = target.selectionEnd;
        } catch (err) {
          return;
        }
        if (!L.shouldLeaveNumberCell(event.key, start, end, target.value.length)) return;
        event.preventDefault();
        if (event.key === "ArrowRight" && colIdx < EDITABLE_FIELDS.length - 1) {
          focusCell(rowIdx, EDITABLE_FIELDS[colIdx + 1], "start");
        } else if (event.key === "ArrowLeft" && colIdx > 0) {
          focusCell(rowIdx, EDITABLE_FIELDS[colIdx - 1], "end");
        }
      }
    });

    tbody.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-action]");
      if (!btn) return;
      const rowIdx = parseInt(btn.dataset.row, 10);
      if (btn.dataset.action === "insert") {
        yardageData.splice(rowIdx + 1, 0, { id: L.createId("c"), club: "", tee: "", full: "", contact: "", flighted: "" });
        saveData();
        renderTable();
        focusCell(rowIdx + 1, "club", "all");
        showToast("Inserted a new club row");
      } else if (btn.dataset.action === "delete") {
        if (yardageData.length <= 1) {
          showToast("At least one club row must remain");
          return;
        }
        const removed = yardageData[rowIdx] && yardageData[rowIdx].club ? yardageData[rowIdx].club : "club";
        yardageData.splice(rowIdx, 1);
        saveData();
        renderTable();
        showToast(`Removed ${removed}`);
      }
    });

    profileNameInput.addEventListener("input", () => {
      const idx = appState.activeProfile;
      appState.profiles[idx].name = profileNameInput.value;
      const display = profileNameInput.value.trim() || `Golfer ${idx + 1}`;
      cardProfileBadge.textContent = display;
      const tab = profileTabsList.querySelector(`button[data-profile-idx="${idx}"]`);
      if (tab) tab.textContent = display;
      saveData();
    });

    btnAddProfile.addEventListener("click", () => {
      const nextNum = appState.profiles.length + 1;
      appState.profiles.push({
        name: `Golfer ${nextNum}`,
        elevation: 0,
        temperature: L.BASE_TEMP_F,
        selectedCourseId: L.SEA_LEVEL_ID,
        clubs: L.clone(L.DEFAULT_CLUBS)
      });
      appState.activeProfile = appState.profiles.length - 1;
      syncProfileUI();
      saveData();
      renderTable();
      profileNameInput.focus();
      profileNameInput.select();
      showToast(`Created Golfer ${nextNum}`);
    });

    btnDeleteProfile.addEventListener("click", async () => {
      if (appState.profiles.length <= 1) return;
      const idx = appState.activeProfile;
      const name = appState.profiles[idx].name || `Golfer ${idx + 1}`;
      const ok = await askConfirm({
        title: `Delete ${name}?`,
        body: `This removes ${name} and that bag's yardages from this device. Other profiles stay. Export a backup first if you might want this profile back.`,
        confirmLabel: "Delete profile",
        danger: true
      });
      if (!ok) return;
      appState.profiles.splice(idx, 1);
      appState.activeProfile = Math.max(0, idx - 1);
      syncProfileUI();
      saveData();
      renderTable();
      showToast(`Deleted ${name}`);
    });

    tempSlider.addEventListener("input", () => setTemperature(tempSlider.value));
    btnResetTemp.addEventListener("click", () => setTemperature(L.BASE_TEMP_F, { toast: "Temperature reset to 70°F" }));
    elevationInput.addEventListener("input", () => {
      const raw = elevationInput.value.trim();
      if (raw === "" || raw === "-") return;
      const n = Number(raw);
      if (!Number.isFinite(n)) return;
      const profile = current();
      profile.elevation = Math.round(n);
      const selected = appState.coursePresets.find((preset) => preset.id === profile.selectedCourseId);
      if (!selected || Number(selected.elevation) !== profile.elevation) profile.selectedCourseId = null;
      syncConditionsUI();
      saveData();
      renderTable();
    });
    coursePresetSelect.addEventListener("change", () => {
      const id = coursePresetSelect.value;
      if (!id || id === "custom") return;
      const chosen = appState.coursePresets.find((preset) => preset.id === id);
      if (!chosen) return;
      const profile = current();
      profile.selectedCourseId = chosen.id;
      profile.elevation = chosen.id === L.SEA_LEVEL_ID ? 0 : (Number(chosen.elevation) || 0);
      if (chosen.latitude != null && chosen.longitude != null) {
        appState.settings.tripLocation = {
          name: chosen.name,
          label: chosen.name,
          latitude: chosen.latitude,
          longitude: chosen.longitude,
          elevationFt: profile.elevation
        };
      }
      syncConditionsUI();
      saveData();
      renderTable();
      showToast(`Applied ${chosen.name} (${L.formatFeet(profile.elevation)} ft)`);
    });
    window.addEventListener("resize", fitCourseSelectToText);

    $("place-form").addEventListener("submit", (event) => {
      event.preventDefault();
      searchPlaces();
    });
    $("btn-use-location").addEventListener("click", useMyLocation);
    $("btn-forecast").addEventListener("click", useForecast);
    $("lookup-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const value = Number(lookupYards.value);
      if (!Number.isFinite(value) || value <= 0) {
        lookupTarget = null;
        paintLookup();
        showToast("Enter a target distance in yards.");
        return;
      }
      lookupTarget = value;
      lookupScroll = true;
      paintLookup();
    });

    $("btn-export").addEventListener("click", async () => {
      const elev = getActiveElevation();
      const temp = getActiveTemperature();
      const profile = current();
      const csv = L.buildYardageCSV({
        clubs: yardageData,
        elevationFt: elev,
        temperatureF: temp,
        profileName: profile.name || ""
      });
      const place = slug(L.courseTitle({
        elevation: elev,
        selectedCourseId: profile.selectedCourseId,
        presets: appState.coursePresets,
        tripLocation: appState.settings.tripLocation
      }));
      const filename = `yardages-${slug(profile.name)}-${place}-${Math.round(temp)}f.csv`;
      const result = await downloadText(filename, csv, "text/csv;charset=utf-8");
      if (result !== "aborted") showToast(result === "shared" ? "Shared yardage CSV" : "Exported yardage CSV");
    });

    $("btn-import").addEventListener("click", () => {
      $("csv-file-input").value = "";
      $("csv-file-input").click();
    });
    $("csv-file-input").addEventListener("change", () => {
      const file = $("csv-file-input").files && $("csv-file-input").files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const parsed = L.parseYardageCSV(String(reader.result || ""), {
          elevationFt: getActiveElevation(),
          temperatureF: getActiveTemperature()
        });
        if (!parsed.clubs.length) {
          showToast(parsed.warning || "No valid club rows found in CSV");
          return;
        }
        const name = (current().name || "").trim() || "this profile";
        let body = `This replaces ${name}'s bag (${yardageData.length} clubs) with ${parsed.clubs.length} clubs from ${file.name}. Other profiles stay as they are.`;
        if (parsed.warning) body += `\n\n${parsed.warning}`;
        const ok = await askConfirm({
          title: "Replace the active bag?",
          body,
          confirmLabel: "Replace bag",
          danger: true
        });
        if (!ok) {
          showToast("Import cancelled");
          return;
        }
        current().clubs = parsed.clubs;
        yardageData = current().clubs;
        saveData();
        renderTable();
        showToast(`Imported ${parsed.clubs.length} clubs from CSV`);
      };
      reader.readAsText(file);
    });

    $("btn-backup").addEventListener("click", async () => {
      const payload = JSON.stringify(L.buildBackup(appState), null, 2);
      const filename = `yardage-book-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const result = await downloadText(filename, payload, "application/json");
      if (result !== "aborted") showToast(result === "shared" ? "Shared full backup" : "Downloaded full backup");
    });
    $("btn-restore").addEventListener("click", () => {
      $("backup-file-input").value = "";
      $("backup-file-input").click();
    });
    $("backup-file-input").addEventListener("change", () => {
      const file = $("backup-file-input").files && $("backup-file-input").files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        let parsed;
        try {
          parsed = L.parseBackup(String(reader.result || ""));
        } catch (err) {
          showToast(err.message || "Could not read that backup.");
          return;
        }
        const ok = await askConfirm({
          title: "Restore this backup?",
          body: `This replaces everything stored on this device. ${appState.profiles.length} profiles and ${appState.coursePresets.length} courses will become ${parsed.profiles.length} profiles and ${parsed.coursePresets.length} courses from ${file.name}. Export a backup first if you want to keep the current data.`,
          confirmLabel: "Restore backup",
          danger: true
        });
        if (!ok) {
          showToast("Restore cancelled");
          return;
        }
        appState = parsed;
        syncProfileUI();
        saveData();
        renderTable();
        showToast("Restored backup");
      };
      reader.readAsText(file);
    });

    $("btn-pdf").addEventListener("click", async () => {
      const model = cardModel();
      const bytes = PDF.buildYardagePdf(model);
      const blob = new Blob([bytes], { type: "application/pdf" });
      const filename = `yardage-card-${slug(model.profile)}-${slug(model.title)}.pdf`;
      const result = await shareOrDownload(blob, filename, "Yardage card");
      if (result === "shared") showToast("Shared the 4×6 yardage card");
      else if (result === "downloaded") showToast("Downloaded the 4×6 yardage card");
    });
    $("btn-print").addEventListener("click", () => {
      syncConditionsUI();
      syncPrintColumnVisibility();
      window.print();
    });
    $("btn-clear").addEventListener("click", async () => {
      const name = (current().name || "").trim() || "the active profile";
      const ok = await askConfirm({
        title: "Reset the active bag?",
        body: `This clears yardages for ${name}, sets the course to Sea Level, and sets temperature to 70°F. Other profiles stay. Export a backup first if you might want these numbers back.`,
        confirmLabel: "Reset bag",
        danger: true
      });
      if (!ok) return;
      const profile = current();
      profile.clubs = L.clone(L.DEFAULT_CLUBS);
      profile.elevation = 0;
      profile.temperature = L.BASE_TEMP_F;
      profile.selectedCourseId = L.SEA_LEVEL_ID;
      yardageData = profile.clubs;
      syncProfileUI();
      saveData();
      renderTable();
      showToast("Reset the active bag");
    });

    $("btn-edit-presets").addEventListener("click", () => {
      renderPresetsEditor(appState.coursePresets);
      openModal(presetsModal);
    });
    $("btn-add-preset-row").addEventListener("click", () => {
      const next = collectDraft();
      next.push({ id: L.createId("course"), name: "", elevation: 0, favorite: false });
      renderPresetsEditor(next);
      const inputs = presetsEditorList.querySelectorAll("[data-preset-name]");
      const last = inputs[inputs.length - 1];
      if (last) last.focus();
    });
    presetsEditorList.addEventListener("click", (event) => {
      const fav = event.target.closest("[data-toggle-fav]");
      if (fav) {
        const next = collectDraft();
        const idx = parseInt(fav.dataset.toggleFav, 10);
        if (idx > 0 && next[idx]) {
          next[idx].favorite = !next[idx].favorite;
          renderPresetsEditor(next);
        }
        return;
      }
      const remove = event.target.closest("[data-remove-preset]");
      if (!remove) return;
      const next = collectDraft();
      const idx = parseInt(remove.dataset.removePreset, 10);
      if (idx > 0) next.splice(idx, 1);
      renderPresetsEditor(next);
    });
    $("btn-reset-presets").addEventListener("click", () => {
      renderPresetsEditor(L.clone(L.DEFAULT_COURSE_PRESETS));
    });
    $("btn-export-courses-csv").addEventListener("click", async () => {
      const rows = collectDraft().filter((preset) => String(preset.name || "").trim());
      if (!rows.length) {
        showToast("No courses to export");
        return;
      }
      const result = await downloadText("course-elevations.csv", L.buildCoursesCSV(rows), "text/csv;charset=utf-8");
      if (result !== "aborted") showToast(`Exported ${rows.length} courses`);
    });
    $("btn-import-courses-csv").addEventListener("click", () => {
      $("courses-csv-input").value = "";
      $("courses-csv-input").click();
    });
    $("courses-csv-input").addEventListener("change", () => {
      const file = $("courses-csv-input").files && $("courses-csv-input").files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const imported = L.parseCoursesCSV(String(reader.result || ""));
        if (!imported.length) {
          showToast("No valid courses found in that CSV");
          return;
        }
        renderPresetsEditor(imported);
        showToast(`Loaded ${imported.length} courses. Choose Save courses to keep them.`);
      };
      reader.readAsText(file);
    });
    $("presets-modal-save").addEventListener("click", () => {
      commitPresets(collectDraft());
      syncConditionsUI();
      saveData();
      closeModal(presetsModal);
      showToast("Saved course presets");
    });
  }

  function showUpdateBanner() {
    const banner = $("update-banner");
    if (banner) banner.classList.remove("is-hidden");
  }

  function initServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    let hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("message", (event) => {
      const data = event.data || {};
      if (data.type === "VERSION" && data.build !== APP_BUILD) showUpdateBanner();
    });
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      hadController = true;
      const controller = navigator.serviceWorker.controller;
      if (controller) controller.postMessage({ type: "GET_VERSION" });
    });
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").then((registration) => {
        window.__ybReg = registration;
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: "GET_VERSION" });
        }
        if (registration.waiting && hadController) showUpdateBanner();
        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              worker.postMessage({ type: "GET_VERSION" });
            }
          });
        });
      }).catch((err) => console.error("Service worker registration failed:", err));
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && window.__ybReg) {
        window.__ybReg.update().catch(() => {});
      }
    });
    $("btn-apply-update").addEventListener("click", () => {
      const registration = window.__ybReg;
      if (registration && registration.waiting) {
        registration.waiting.postMessage({ type: "SKIP_WAITING" });
      }
      setTimeout(() => window.location.reload(), 200);
    });
  }

  function init() {
    const today = new Date();
    today.setDate(today.getDate() + 7);
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    forecastDate.value = `${today.getFullYear()}-${month}-${day}`;
    loadData();
    if (!appState.settings) appState.settings = { tripLocation: null };
    wireEvents();
    syncProfileUI();
    renderTable();
    initServiceWorker();
  }

  init();
})();
