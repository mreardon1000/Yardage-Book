/**
 * Pure yardage, storage, CSV, backup, and conditions helpers.
 * No DOM and no network. Safe to run in the browser and in Node tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.YardageLogic = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const STORAGE_KEY = "golf_yardage_matrix_v2";
  const LEGACY_STORAGE_KEY = "golf_yardage_matrix_v1";
  const SCHEMA_VERSION = 3;
  const ELEVATION_GAIN_PER_1000FT = 0.0116;
  const BASE_TEMP_F = 70;
  const TEMP_GAIN_PER_10F = 0.01;
  const SEA_LEVEL_ID = "sea-level";
  const BACKUP_FORMAT = "yardage-book-backup";
  const BACKUP_VERSION = 1;

  const DEFAULT_CLUBS = [
    { id: "c0", club: "Dr", tee: "", full: "", contact: "", flighted: "" },
    { id: "c1", club: "3w", tee: "", full: "", contact: "", flighted: "" },
    { id: "c12", club: "5w", tee: "", full: "", contact: "", flighted: "" },
    { id: "c2", club: "4i", tee: "", full: "", contact: "", flighted: "" },
    { id: "c3", club: "5i", tee: "", full: "", contact: "", flighted: "" },
    { id: "c4", club: "6i", tee: "", full: "", contact: "", flighted: "" },
    { id: "c5", club: "7i", tee: "", full: "", contact: "", flighted: "" },
    { id: "c6", club: "8i", tee: "", full: "", contact: "", flighted: "" },
    { id: "c7", club: "9i", tee: "", full: "", contact: "", flighted: "" },
    { id: "c8", club: "Pw", tee: "", full: "", contact: "", flighted: "" },
    { id: "c9", club: "50°", tee: "", full: "", contact: "", flighted: "" },
    { id: "c10", club: "54°", tee: "", full: "", contact: "", flighted: "" },
    { id: "c11", club: "58°", tee: "", full: "", contact: "", flighted: "" }
  ];

  const SEA_LEVEL_PRESET = {
    id: SEA_LEVEL_ID,
    name: "Sea Level",
    elevation: 0,
    locked: true,
    favorite: false
  };

  const DEFAULT_COURSE_PRESETS = [
    { ...SEA_LEVEL_PRESET },
    { id: "preset_pinehurst", name: "Pinehurst", elevation: 550, favorite: false },
    { id: "preset_denver", name: "Denver", elevation: 5280, favorite: false },
    { id: "preset_tahoe", name: "Tahoe", elevation: 6250, favorite: false }
  ];

  const SHOTS = [
    { key: "full", label: "Full" },
    { key: "tee", label: "Tee" },
    { key: "contact", label: "Contact" },
    { key: "flighted", label: "Flighted" }
  ];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function createId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function finiteNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function cleanCoords(latitude, longitude) {
    const lat = finiteNumber(latitude);
    const lon = finiteNumber(longitude);
    if (lat == null || lon == null) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { latitude: lat, longitude: lon };
  }

  function isSeaLevelPreset(preset) {
    if (!preset) return false;
    if (preset.id === SEA_LEVEL_ID || preset.locked === true) return true;
    return String(preset.name || "").trim().toLowerCase() === "sea level" && Number(preset.elevation) === 0;
  }

  function copyPreset(preset, keepBlankName) {
    const name = String(preset.name ?? "");
    const trimmed = name.trim();
    if (!keepBlankName && !trimmed) return null;
    let id = String(preset.id || "").trim();
    if (!id || id === SEA_LEVEL_ID) id = createId("course");
    const item = {
      id,
      name: keepBlankName ? name : trimmed,
      elevation: finiteNumber(preset.elevation) || 0,
      favorite: Boolean(preset.favorite)
    };
    const coords = cleanCoords(preset.latitude, preset.longitude);
    if (coords) {
      item.latitude = coords.latitude;
      item.longitude = coords.longitude;
    }
    return item;
  }

  function normalizeCoursePresets(presets, options) {
    const keepBlankName = Boolean(options && options.keepBlankName);
    const list = Array.isArray(presets) ? presets : [];
    const extras = [];
    const seen = new Set();
    list.forEach((preset) => {
      if (!preset || isSeaLevelPreset(preset)) return;
      const item = copyPreset(preset, keepBlankName);
      if (!item) return;
      if (seen.has(item.id)) item.id = createId("course");
      seen.add(item.id);
      extras.push(item);
    });
    const favorites = extras.filter((preset) => preset.favorite);
    const rest = extras.filter((preset) => !preset.favorite);
    return [{ ...SEA_LEVEL_PRESET }, ...favorites, ...rest];
  }

  function emptyClub(partial, index) {
    const src = partial || {};
    return {
      id: src.id ? String(src.id) : `c_${index}`,
      club: src.club == null ? "" : String(src.club),
      tee: src.tee == null ? "" : String(src.tee),
      full: src.full == null ? "" : String(src.full),
      contact: src.contact == null ? "" : String(src.contact),
      flighted: src.flighted == null ? "" : String(src.flighted)
    };
  }

  function normalizeClubs(clubs) {
    if (!Array.isArray(clubs) || clubs.length === 0) return clone(DEFAULT_CLUBS);
    return clubs.slice(0, 80).map((club, index) => emptyClub(club, index));
  }

  function normalizeTrip(trip) {
    if (!trip || typeof trip !== "object") return null;
    const coords = cleanCoords(trip.latitude, trip.longitude);
    if (!coords) return null;
    const name = String(trip.name || trip.label || "Saved place").trim() || "Saved place";
    return {
      name,
      label: String(trip.label || name),
      latitude: coords.latitude,
      longitude: coords.longitude,
      elevationFt: finiteNumber(trip.elevationFt) || 0
    };
  }

  function defaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      activeProfile: 0,
      settings: { tripLocation: null },
      coursePresets: clone(DEFAULT_COURSE_PRESETS),
      profiles: [
        {
          name: "Profile 1",
          elevation: 0,
          temperature: BASE_TEMP_F,
          selectedCourseId: SEA_LEVEL_ID,
          clubs: clone(DEFAULT_CLUBS)
        },
        {
          name: "Profile 2",
          elevation: 0,
          temperature: BASE_TEMP_F,
          selectedCourseId: SEA_LEVEL_ID,
          clubs: clone(DEFAULT_CLUBS)
        }
      ]
    };
  }

  function normalizeProfile(profile, index, presets) {
    const src = profile || {};
    const elevation = finiteNumber(src.elevation);
    const temperature = finiteNumber(src.temperature);
    const safeElevation = elevation == null ? 0 : elevation;
    const hadSelection = Object.prototype.hasOwnProperty.call(src, "selectedCourseId");
    let selectedCourseId = hadSelection && src.selectedCourseId ? String(src.selectedCourseId) : null;
    if (selectedCourseId && !presets.some((preset) => preset.id === selectedCourseId)) {
      selectedCourseId = null;
    }
    if (!hadSelection) {
      const matches = presets.filter((preset) => Number(preset.elevation) === safeElevation);
      selectedCourseId = matches.length === 1 ? matches[0].id : null;
    }
    return {
      name: String(src.name || `Golfer ${index + 1}`),
      elevation: safeElevation,
      temperature: temperature == null ? BASE_TEMP_F : temperature,
      selectedCourseId,
      clubs: normalizeClubs(src.clubs)
    };
  }

  function migrateV2(parsed) {
    const presets = normalizeCoursePresets(
      parsed && Array.isArray(parsed.coursePresets) && parsed.coursePresets.length
        ? parsed.coursePresets
        : DEFAULT_COURSE_PRESETS
    );
    const profiles = (parsed.profiles || []).slice(0, 30).map((profile, index) => normalizeProfile(profile, index, presets));
    if (!profiles.length) return defaultState();
    let active = finiteNumber(parsed.activeProfile);
    if (active == null || active < 0 || active >= profiles.length) active = 0;
    const settingsSrc = parsed.settings && typeof parsed.settings === "object" ? parsed.settings : {};
    return {
      schemaVersion: SCHEMA_VERSION,
      activeProfile: active,
      settings: { tripLocation: normalizeTrip(settingsSrc.tripLocation) },
      coursePresets: presets,
      profiles
    };
  }

  function migrateV1(clubs) {
    const state = defaultState();
    if (Array.isArray(clubs) && clubs.length > 0) {
      state.profiles[0].clubs = normalizeClubs(clubs);
    }
    return state;
  }

  function getConditionsMultiplier(elevationFt, tempF) {
    const elevDelta = (Number(elevationFt) / 1000) * ELEVATION_GAIN_PER_1000FT;
    const tempDelta = ((Number(tempF) - BASE_TEMP_F) / 10) * TEMP_GAIN_PER_10F;
    return 1 + elevDelta + tempDelta;
  }

  function conditionsBreakdown(elevationFt, tempF) {
    const elevationPct = (Number(elevationFt) / 1000) * ELEVATION_GAIN_PER_1000FT * 100;
    const temperaturePct = ((Number(tempF) - BASE_TEMP_F) / 10) * TEMP_GAIN_PER_10F * 100;
    return {
      elevationPct,
      temperaturePct,
      netPct: elevationPct + temperaturePct
    };
  }

  function formatSignedPercent(value) {
    const n = Number(value) || 0;
    const sign = n > 0 ? "+" : "";
    return `${sign}${n.toFixed(1)}%`;
  }

  function modelRateLabel() {
    const elevRate = (ELEVATION_GAIN_PER_1000FT * 100).toFixed(2);
    const tempRate = (TEMP_GAIN_PER_10F * 100).toFixed(0);
    return `+${elevRate}% carry per 1,000 ft and +${tempRate}% per 10°F from ${BASE_TEMP_F}°F`;
  }

  function modelDetail(elevationFt, tempF) {
    const parts = conditionsBreakdown(elevationFt, tempF);
    return `Carry model: ${modelRateLabel()}. This elevation ${formatSignedPercent(parts.elevationPct)}, this temperature ${formatSignedPercent(parts.temperaturePct)}, net ${formatSignedPercent(parts.netPct)}.`;
  }

  function toDisplayYardage(baseVal, elevationFt, tempF) {
    if (baseVal === "" || baseVal == null) return "";
    const num = parseFloat(baseVal);
    if (!Number.isFinite(num) || num <= 0) return "";
    return String(Math.round(num * getConditionsMultiplier(elevationFt, tempF)));
  }

  function toBaseYardage(displayVal, elevationFt, tempF) {
    if (displayVal === "" || displayVal == null) return "";
    const num = parseFloat(displayVal);
    if (!Number.isFinite(num) || num <= 0) return "";
    const mult = getConditionsMultiplier(elevationFt, tempF);
    return String(Math.round(num / (mult || 1)));
  }

  function clubCategory(name) {
    const raw = String(name || "").trim().toLowerCase();
    if (!raw) return "other";
    const compact = raw.replace(/[°º]/g, "").replace(/[^a-z0-9]+/g, "");

    if (raw.includes("wedge") || /^(pw|gw|aw|sw|lw)$/.test(compact)) return "wedge";
    const loft = compact.match(/^(\d{2})$/);
    if (loft) {
      const n = parseInt(loft[1], 10);
      if (n >= 46 && n <= 64) return "wedge";
    }
    if (/\b(4[6-9]|5\d|6[0-4])\b/.test(raw) && /degree|deg|°|wedge/.test(raw)) return "wedge";

    if (compact === "dr" || compact === "driver" || compact === "1w" || raw.includes("driver")) return "driver";
    if (raw.includes("wood") || /^\d+w$/.test(compact)) return "wood";
    if (raw.includes("hybrid") || /^\d+h$/.test(compact) || /hy$/.test(compact)) return "hybrid";
    if (raw.includes("iron") || /^\d+i$/.test(compact)) return "iron";
    return "other";
  }

  function isExcludedFromIronWedgeGap(name) {
    const category = clubCategory(name);
    return category === "driver" || category === "wood" || category === "hybrid";
  }

  function gapTone(diff) {
    if (!Number.isFinite(diff)) return "empty";
    if (diff >= 10 && diff <= 16) return "good";
    if (diff > 16) return "wide";
    if (diff > 0 && diff < 10) return "tight";
    return "overlap";
  }

  function gapLabel(tone) {
    if (tone === "good") return "good";
    if (tone === "tight") return "tight";
    if (tone === "wide") return "wide";
    if (tone === "overlap") return "overlap";
    return "";
  }

  function ironWedgeGaps(clubs, elevationFt, tempF) {
    const gaps = [];
    for (let i = 0; i < clubs.length - 1; i += 1) {
      if (isExcludedFromIronWedgeGap(clubs[i].club)) continue;
      const curr = parseInt(toDisplayYardage(clubs[i].full, elevationFt, tempF), 10);
      const next = parseInt(toDisplayYardage(clubs[i + 1].full, elevationFt, tempF), 10);
      if (!Number.isFinite(curr) || !Number.isFinite(next)) continue;
      const diff = curr - next;
      if (diff > 0) gaps.push(diff);
    }
    return gaps;
  }

  function formatFeet(value) {
    return Math.round(Number(value) || 0).toLocaleString("en-US");
  }

  function courseTitle(input) {
    const presets = Array.isArray(input.presets) ? input.presets : [];
    const selected = presets.find((preset) => preset.id === input.selectedCourseId);
    if (selected && String(selected.name || "").trim()) return String(selected.name).trim();
    const trip = input.tripLocation;
    const elevation = Number(input.elevation) || 0;
    if (trip && trip.name && Number(trip.elevationFt) === elevation) return String(trip.name).trim();
    if (elevation !== 0) return `${formatFeet(elevation)} ft`;
    return "YARDAGE CARD";
  }

  function csvCell(value) {
    const str = String(value ?? "");
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  }

  function parseCSV(text) {
    const src = String(text || "").replace(/^\uFEFF/, "");
    const lines = [];
    let row = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < src.length; i += 1) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') {
            cur += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cur.trim());
        cur = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && src[i + 1] === "\n") i += 1;
        row.push(cur.trim());
        if (row.some((cell) => cell.length > 0)) lines.push(row);
        row = [];
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.length || row.length) {
      row.push(cur.trim());
      if (row.some((cell) => cell.length > 0)) lines.push(row);
    }
    return lines;
  }

  function parseMetaLine(line) {
    const body = String(line || "").replace(/^#/, "").trim();
    if (!/yardage-book/i.test(body)) return null;
    const parts = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < body.length; i += 1) {
      const ch = body[i];
      if (ch === '"') {
        if (inQuotes && body[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
        cur += ch;
      } else if (ch === ";" && !inQuotes) {
        parts.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    parts.push(cur);
    const meta = {};
    parts.forEach((part) => {
      const eq = part.indexOf("=");
      if (eq === -1) return;
      const key = part.slice(0, eq).trim().toLowerCase();
      let value = part.slice(eq + 1).trim();
      if (value.startsWith('"') && value.endsWith('"')) {
        value = value.slice(1, -1).replace(/""/g, '"');
      }
      meta[key] = value;
    });
    return meta;
  }

  function quoteMeta(value) {
    return `"${String(value ?? "").replace(/"/g, '""')}"`;
  }

  function columnUsage(clubs) {
    const has = (key) => clubs.some((row) => String(row[key] ?? "").trim() !== "");
    const tee = has("tee");
    const full = has("full");
    const contact = has("contact");
    const flighted = has("flighted");
    const any = tee || full || contact || flighted;
    return {
      tee: !any || tee,
      full: !any || full,
      contact: !any || contact,
      flighted: !any || flighted,
      gap: !any || full
    };
  }

  function sanitizeYardageToken(value) {
    if (value == null) return "";
    const raw = String(value).trim();
    if (!raw || raw === "—" || raw === "-" || raw === "–") return "";
    const cleaned = raw.replace(/[^0-9.]/g, "");
    if (!cleaned) return "";
    const num = parseFloat(cleaned);
    if (!Number.isFinite(num) || num <= 0) return "";
    return String(Math.round(num));
  }

  function buildYardageCSV(input) {
    const clubs = input.clubs || [];
    const elevation = finiteNumber(input.elevationFt) || 0;
    const temperature = finiteNumber(input.temperatureF);
    const temp = temperature == null ? BASE_TEMP_F : temperature;
    const usage = columnUsage(clubs);
    const adjusted = [
      { key: "tee", label: "Tee" },
      { key: "full", label: "Full" },
      { key: "gap", label: "Gap" },
      { key: "contact", label: "Contact" },
      { key: "flighted", label: "Flighted" }
    ].filter((col) => usage[col.key]);
    const headers = ["Club", ...adjusted.map((col) => col.label), "Tee Baseline", "Full Baseline", "Contact Baseline", "Flighted Baseline"];
    const rows = clubs.map((row, index) => {
      const display = {
        tee: toDisplayYardage(row.tee, elevation, temp),
        full: toDisplayYardage(row.full, elevation, temp),
        contact: toDisplayYardage(row.contact, elevation, temp),
        flighted: toDisplayYardage(row.flighted, elevation, temp)
      };
      let gap = "";
      const next = clubs[index + 1];
      const currNum = parseInt(display.full, 10);
      const nextNum = next ? parseInt(toDisplayYardage(next.full, elevation, temp), 10) : NaN;
      if (Number.isFinite(currNum) && Number.isFinite(nextNum)) gap = String(currNum - nextNum);
      const values = [row.club || ""];
      adjusted.forEach((col) => {
        values.push(col.key === "gap" ? gap : (display[col.key] || ""));
      });
      values.push(row.tee || "", row.full || "", row.contact || "", row.flighted || "");
      return values.map(csvCell).join(",");
    });
    const meta = [
      "# yardage-book-export",
      "version=2",
      "values=both",
      `elevation_ft=${quoteMeta(elevation)}`,
      `temperature_f=${quoteMeta(temp)}`,
      `profile=${quoteMeta(input.profileName || "")}`
    ].join(";");
    return [meta, headers.join(","), ...rows].join("\n");
  }

  function headerIndex(headers, names) {
    const norms = headers.map((header) => header.toLowerCase().trim());
    for (let i = 0; i < names.length; i += 1) {
      const found = norms.indexOf(names[i]);
      if (found !== -1) return found;
    }
    return -1;
  }

  function looseHeader(headers, includes) {
    return headers.findIndex((header) => {
      const h = header.toLowerCase().trim();
      return h.includes(includes) && !h.includes("baseline") && !h.includes("gap");
    });
  }

  function parseYardageCSV(text, fallback) {
    const rawLines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/);
    let meta = null;
    const kept = [];
    rawLines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      if (trimmed.startsWith("#") && !meta) {
        meta = parseMetaLine(trimmed);
        return;
      }
      kept.push(line);
    });
    const table = parseCSV(kept.join("\n"));
    if (table.length < 2) {
      return { clubs: [], mode: "empty", warning: "CSV file appears empty" };
    }
    const headers = table[0];
    const idx = {
      club: headerIndex(headers, ["club"]),
      teeBase: headerIndex(headers, ["tee baseline"]),
      fullBase: headerIndex(headers, ["full baseline"]),
      contactBase: headerIndex(headers, ["contact baseline"]),
      flightedBase: headerIndex(headers, ["flighted baseline"])
    };
    if (idx.club < 0) idx.club = looseHeader(headers, "club");
    ["tee", "full", "contact", "flighted"].forEach((key) => {
      const exact = headerIndex(headers, [key]);
      idx[key] = exact >= 0 ? exact : looseHeader(headers, key === "flighted" ? "flight" : key);
    });
    const hasBaseline = ["teeBase", "fullBase", "contactBase", "flightedBase"].some((key) => idx[key] >= 0);
    const metaValues = meta && String(meta.values || "").toLowerCase();
    const fileElev = meta ? finiteNumber(meta.elevation_ft) : null;
    const fileTemp = meta ? finiteNumber(meta.temperature_f) : null;
    let mode = "current-conditions";
    let elev = finiteNumber(fallback && fallback.elevationFt) || 0;
    let temp = finiteNumber(fallback && fallback.temperatureF);
    if (temp == null) temp = BASE_TEMP_F;
    if (hasBaseline || metaValues === "baseline") {
      mode = "baseline";
    } else if (fileElev != null && fileTemp != null) {
      mode = "file-conditions";
      elev = fileElev;
      temp = fileTemp;
    }
    const clubs = [];
    for (let r = 1; r < table.length && clubs.length < 80; r += 1) {
      const cols = table[r];
      const read = (index) => (index >= 0 ? cols[index] || "" : "");
      const club = idx.club >= 0 ? read(idx.club) : read(0);
      const value = (key) => {
        const baseIndex = idx[`${key}Base`];
        if (baseIndex >= 0) return sanitizeYardageToken(read(baseIndex));
        if (mode === "baseline") return sanitizeYardageToken(read(idx[key]));
        const shown = sanitizeYardageToken(read(idx[key]));
        return shown ? toBaseYardage(shown, elev, temp) : "";
      };
      const tee = value("tee");
      const full = value("full");
      const contact = value("contact");
      const flighted = value("flighted");
      if (!club && !tee && !full && !contact && !flighted) continue;
      clubs.push({
        id: `imp_${r}`,
        club,
        tee,
        full,
        contact,
        flighted
      });
    }
    let warning = null;
    if (mode === "current-conditions" && clubs.length) {
      warning = "This CSV has no saved conditions, so yardages were converted using the elevation and temperature on screen. If it was exported under different conditions, the baselines can shift. New exports include baseline columns and are safe to re-import anywhere.";
    }
    return { clubs, mode, warning, elevationFt: elev, temperatureF: temp };
  }

  function buildCoursesCSV(presets) {
    const lines = ["Course Name,Elevation (ft),Favorite,Latitude,Longitude"];
    (presets || []).forEach((preset) => {
      lines.push([
        csvCell(preset.name || ""),
        String(Math.round(finiteNumber(preset.elevation) || 0)),
        preset.favorite ? "true" : "false",
        preset.latitude == null ? "" : String(preset.latitude),
        preset.longitude == null ? "" : String(preset.longitude)
      ].join(","));
    });
    return lines.join("\n");
  }

  function parseCoursesCSV(text) {
    const table = parseCSV(text);
    if (!table.length) return [];
    const first = table[0].map((cell) => cell.toLowerCase());
    const hasHeader = first.some((cell) => cell.includes("course") || cell.includes("name") || cell.includes("elev"));
    const start = hasHeader ? 1 : 0;
    const imported = [];
    for (let i = start; i < table.length; i += 1) {
      const cols = table[i];
      const name = (cols[0] || "").trim();
      if (!name) continue;
      const elev = parseInt(String(cols[1] || "").replace(/[^0-9.-]/g, ""), 10);
      const fav = String(cols[2] || "").trim().toLowerCase();
      const item = {
        name,
        elevation: Number.isFinite(elev) ? Math.max(-1500, Math.min(20000, elev)) : 0,
        favorite: fav === "true" || fav === "1" || fav === "yes" || fav === "fav" || fav === "★"
      };
      const coords = cleanCoords(cols[3], cols[4]);
      if (coords) {
        item.latitude = coords.latitude;
        item.longitude = coords.longitude;
      }
      imported.push(item);
    }
    return imported;
  }

  function lookupDistance(clubs, target, elevationFt, tempF) {
    const targetNum = Number(target);
    if (!Number.isFinite(targetNum) || targetNum <= 0) {
      return { error: "Enter a target distance in yards." };
    }
    const options = [];
    (clubs || []).forEach((club, index) => {
      SHOTS.forEach((shot, shotOrder) => {
        const yards = parseInt(toDisplayYardage(club[shot.key], elevationFt, tempF), 10);
        if (!Number.isFinite(yards) || yards <= 0) return;
        options.push({
          index,
          club: String(club.club || "").trim() || `Club ${index + 1}`,
          shot: shot.key,
          shotLabel: shot.label,
          yards,
          shotOrder
        });
      });
    });
    if (!options.length) {
      return { error: "Enter some yardages first, then look up a distance." };
    }
    const ranked = options.slice().sort((a, b) => {
      const diff = Math.abs(a.yards - targetNum) - Math.abs(b.yards - targetNum);
      if (diff !== 0) return diff;
      if (a.shotOrder !== b.shotOrder) return a.shotOrder - b.shotOrder;
      return a.index - b.index;
    });
    const above = options
      .filter((option) => option.yards > targetNum)
      .sort((a, b) => a.yards - b.yards || a.shotOrder - b.shotOrder || a.index - b.index)[0] || null;
    const below = options
      .filter((option) => option.yards < targetNum)
      .sort((a, b) => b.yards - a.yards || a.shotOrder - b.shotOrder || a.index - b.index)[0] || null;
    return { best: ranked[0], above, below, target: targetNum };
  }

  function describeOption(option, target) {
    if (!option) return "none";
    const delta = option.yards - target;
    let relation = "exact";
    if (delta > 0) relation = `${delta} over`;
    if (delta < 0) relation = `${Math.abs(delta)} short`;
    return `${option.club} ${option.shotLabel} · ${option.yards}y (${relation})`;
  }

  function describeLookup(result) {
    if (!result) return "";
    if (result.error) return result.error;
    return [
      `Best: ${describeOption(result.best, result.target)}`,
      `Longer: ${describeOption(result.above, result.target)}`,
      `Shorter: ${describeOption(result.below, result.target)}`
    ].join("\n");
  }

  function buildBackup(state) {
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      appState: {
        schemaVersion: SCHEMA_VERSION,
        activeProfile: state.activeProfile,
        settings: state.settings || { tripLocation: null },
        coursePresets: state.coursePresets || [],
        profiles: state.profiles || []
      }
    };
  }

  function parseBackup(input) {
    let data = input;
    if (typeof input === "string") {
      if (input.length > 2_000_000) throw new Error("That backup file is too large.");
      try {
        data = JSON.parse(input);
      } catch (err) {
        throw new Error("That file is not valid JSON.");
      }
    }
    if (!data || typeof data !== "object") throw new Error("That file is not a Yardage Book backup.");
    if (data.format !== BACKUP_FORMAT) throw new Error("That file is not a Yardage Book backup.");
    const version = Number(data.version);
    if (!version || version > BACKUP_VERSION) {
      throw new Error("This backup was made by a newer version of Yardage Book.");
    }
    const state = data.appState;
    if (!state || !Array.isArray(state.profiles) || state.profiles.length === 0) {
      throw new Error("This backup does not contain any golfer profiles.");
    }
    if (state.profiles.length > 30) throw new Error("This backup has too many profiles.");
    if (state.profiles.some((profile) => profile && Array.isArray(profile.clubs) && profile.clubs.length > 80)) {
      throw new Error("This backup has a bag with too many clubs.");
    }
    return migrateV2(state);
  }

  function metersToFeet(meters) {
    const n = finiteNumber(meters);
    if (n == null) return null;
    return Math.round(n * 3.280839895);
  }

  function buildGeocodingUrl(query) {
    return `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
  }

  function buildElevationUrl(latitude, longitude) {
    return `https://api.open-meteo.com/v1/elevation?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}`;
  }

  function buildForecastUrl(latitude, longitude, date) {
    const day = encodeURIComponent(date);
    return `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&timezone=auto&start_date=${day}&end_date=${day}`;
  }

  function parseGeocodingResults(json) {
    const list = json && Array.isArray(json.results) ? json.results : [];
    return list.map((result) => {
      const name = String(result.name || "").trim();
      const admin1 = String(result.admin1 || "").trim();
      const country = String(result.country || "").trim();
      const label = [name, admin1, country].filter(Boolean).join(", ");
      return {
        name: name || label || "Place",
        label: label || name || "Place",
        latitude: finiteNumber(result.latitude),
        longitude: finiteNumber(result.longitude),
        elevationFt: metersToFeet(result.elevation)
      };
    }).filter((result) => result.latitude != null && result.longitude != null && result.label);
  }

  function parseElevationFeet(json) {
    const meters = json && Array.isArray(json.elevation) ? json.elevation[0] : null;
    return metersToFeet(meters);
  }

  function parseForecast(json, date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) {
      throw new Error("Choose a round date.");
    }
    const daily = (json && json.daily) || {};
    const times = Array.isArray(daily.time) ? daily.time : [];
    const index = times.indexOf(date);
    if (index === -1) {
      throw new Error("No forecast for that date. Open-Meteo covers about the next 16 days, so enter the temperature manually for a later trip.");
    }
    const high = finiteNumber(daily.temperature_2m_max && daily.temperature_2m_max[index]);
    const low = finiteNumber(daily.temperature_2m_min && daily.temperature_2m_min[index]);
    const hours = json && json.hourly && Array.isArray(json.hourly.time) ? json.hourly.time : [];
    const temps = json && json.hourly && Array.isArray(json.hourly.temperature_2m) ? json.hourly.temperature_2m : [];
    const samples = [];
    hours.forEach((stamp, hourIndex) => {
      if (typeof stamp !== "string" || !stamp.startsWith(date)) return;
      if (!/T1[2-5]:/.test(stamp)) return;
      const sample = finiteNumber(temps[hourIndex]);
      if (sample != null) samples.push(sample);
    });
    const afternoon = samples.length
      ? Math.round(samples.reduce((sum, value) => sum + value, 0) / samples.length)
      : null;
    return {
      highF: high == null ? null : Math.round(high),
      lowF: low == null ? null : Math.round(low),
      afternoonF: afternoon
    };
  }

  function haversineMiles(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const earth = 3958.7613;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2
      + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * earth * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function nearestSavedCourse(presets, loc) {
    let byDistance = null;
    let byElevation = null;
    (presets || []).forEach((preset) => {
      if (!preset) return;
      if (loc && loc.latitude != null && loc.longitude != null && preset.latitude != null && preset.longitude != null) {
        const distanceMi = haversineMiles(loc.latitude, loc.longitude, preset.latitude, preset.longitude);
        if (!byDistance || distanceMi < byDistance.distanceMi) {
          byDistance = { preset, distanceMi };
        }
      }
      if (loc && loc.elevationFt != null && preset.elevation != null) {
        const diffFt = Math.abs(Number(preset.elevation) - Number(loc.elevationFt));
        if (!byElevation || diffFt < byElevation.diffFt) {
          byElevation = { preset, diffFt };
        }
      }
    });
    return {
      byDistance: byDistance && byDistance.distanceMi <= 25 ? byDistance : null,
      byElevation: byElevation && byElevation.diffFt <= 200 ? byElevation : null
    };
  }

  function shouldLeaveNumberCell(key, selectionStart, selectionEnd, valueLength) {
    if (key !== "ArrowLeft" && key !== "ArrowRight") return false;
    if (typeof selectionStart !== "number" || typeof selectionEnd !== "number") return false;
    if (selectionStart !== selectionEnd) return false;
    if (key === "ArrowRight") return selectionStart >= valueLength;
    return selectionStart <= 0;
  }

  function offlineMessage() {
    return "You appear to be offline. Enter elevation and temperature manually. Saved yardages still work on this device.";
  }

  function networkMessage() {
    return "Could not reach the weather service. Enter elevation and temperature manually.";
  }

  return {
    STORAGE_KEY,
    LEGACY_STORAGE_KEY,
    SCHEMA_VERSION,
    ELEVATION_GAIN_PER_1000FT,
    BASE_TEMP_F,
    TEMP_GAIN_PER_10F,
    SEA_LEVEL_ID,
    BACKUP_FORMAT,
    DEFAULT_CLUBS,
    DEFAULT_COURSE_PRESETS,
    SEA_LEVEL_PRESET,
    SHOTS,
    clone,
    createId,
    isSeaLevelPreset,
    normalizeCoursePresets,
    normalizeClubs,
    defaultState,
    migrateV2,
    migrateV1,
    getConditionsMultiplier,
    conditionsBreakdown,
    formatSignedPercent,
    modelRateLabel,
    modelDetail,
    toDisplayYardage,
    toBaseYardage,
    clubCategory,
    isExcludedFromIronWedgeGap,
    gapTone,
    gapLabel,
    ironWedgeGaps,
    formatFeet,
    courseTitle,
    parseCSV,
    columnUsage,
    buildYardageCSV,
    parseYardageCSV,
    buildCoursesCSV,
    parseCoursesCSV,
    lookupDistance,
    describeLookup,
    describeOption,
    buildBackup,
    parseBackup,
    metersToFeet,
    buildGeocodingUrl,
    buildElevationUrl,
    buildForecastUrl,
    parseGeocodingResults,
    parseElevationFeet,
    parseForecast,
    haversineMiles,
    nearestSavedCourse,
    shouldLeaveNumberCell,
    offlineMessage,
    networkMessage
  };
});
