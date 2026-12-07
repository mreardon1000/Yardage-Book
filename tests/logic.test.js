const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../js/logic.js");
const PDF = require("../js/pdf.js");

function bag(partials) {
  return partials.map((row, index) => ({
    id: `t${index}`,
    club: row.club,
    tee: row.tee || "",
    full: row.full || "",
    contact: row.contact || "",
    flighted: row.flighted || ""
  }));
}

test("driver, woods, and Pw/Gw/Aw classify without treating wedges as woods", () => {
  assert.equal(L.clubCategory("Dr"), "driver");
  assert.equal(L.clubCategory("DR"), "driver");
  assert.equal(L.clubCategory("Driver"), "driver");
  assert.equal(L.clubCategory("Mini Driver"), "driver");
  assert.equal(L.clubCategory("3w"), "wood");
  assert.equal(L.clubCategory("5W"), "wood");
  assert.equal(L.clubCategory("3-wood"), "wood");
  assert.equal(L.clubCategory("Pw"), "wedge");
  assert.equal(L.clubCategory("Gw"), "wedge");
  assert.equal(L.clubCategory("Aw"), "wedge");
  assert.equal(L.clubCategory("SW"), "wedge");
  assert.equal(L.clubCategory("50°"), "wedge");
  assert.equal(L.clubCategory("54"), "wedge");
  assert.equal(L.clubCategory("Gap Wedge"), "wedge");
  assert.equal(L.clubCategory("7i"), "iron");
  assert.equal(L.clubCategory("4-iron"), "iron");
  assert.equal(L.clubCategory("3h"), "hybrid");
  assert.equal(L.clubCategory("4 hybrid"), "hybrid");
  assert.equal(L.isExcludedFromIronWedgeGap("Dr"), true);
  assert.equal(L.isExcludedFromIronWedgeGap("3w"), true);
  assert.equal(L.isExcludedFromIronWedgeGap("Pw"), false);
  assert.equal(L.isExcludedFromIronWedgeGap("Gw"), false);
  assert.equal(L.isExcludedFromIronWedgeGap("Aw"), false);
  assert.equal(L.isExcludedFromIronWedgeGap("8i"), false);
});

test("iron/wedge average skips driver and fairway woods but keeps wedges", () => {
  const clubs = bag([
    { club: "Dr", full: "250" },
    { club: "3w", full: "230" },
    { club: "5w", full: "215" },
    { club: "4i", full: "190" },
    { club: "5i", full: "178" },
    { club: "Pw", full: "163" },
    { club: "Gw", full: "148" },
    { club: "Aw", full: "133" }
  ]);
  const gaps = L.ironWedgeGaps(clubs, 0, 70);
  assert.deepEqual(gaps, [12, 15, 15, 15]);
  assert.equal(L.gapTone(12), "good");
  assert.equal(L.gapTone(8), "tight");
  assert.equal(L.gapTone(20), "wide");
  assert.equal(L.gapTone(-2), "overlap");
  assert.equal(L.gapLabel("tight"), "tight");
});

test("display yardages follow the published elevation and temperature rates", () => {
  const mult = L.getConditionsMultiplier(5280, 80);
  const expected = 1 + (5280 / 1000) * 0.0116 + (10 / 10) * 0.01;
  assert.ok(Math.abs(mult - expected) < 1e-12);
  assert.equal(L.toDisplayYardage("150", 0, 70), "150");
  assert.equal(L.toDisplayYardage("150", 5280, 70), String(Math.round(150 * L.getConditionsMultiplier(5280, 70))));
  assert.match(L.modelRateLabel(), /\+1\.16% carry per 1,000 ft/);
  assert.match(L.modelRateLabel(), /\+1% per 10°F from 70°F/);
  assert.match(L.modelDetail(5280, 80), /net \+/);
});

test("new CSV round-trips baselines independent of the conditions on screen", () => {
  const clubs = bag([
    { club: "Dr", tee: "250", full: "230", contact: "", flighted: "" },
    { club: '7i "best"', tee: "", full: "160", contact: "148", flighted: "140" },
    { club: "Pw", full: "120" }
  ]);
  const csv = L.buildYardageCSV({
    clubs,
    elevationFt: 5280,
    temperatureF: 85,
    profileName: "Trip, bag"
  });
  assert.match(csv.split("\n")[0], /elevation_ft="5280"/);
  assert.match(csv, /Full Baseline/);
  const atSea = L.parseYardageCSV(csv, { elevationFt: 0, temperatureF: 70 });
  assert.equal(atSea.mode, "baseline");
  assert.equal(atSea.warning, null);
  assert.equal(atSea.clubs[0].full, "230");
  assert.equal(atSea.clubs[1].club, '7i "best"');
  assert.equal(atSea.clubs[1].contact, "148");
  assert.equal(atSea.clubs[2].full, "120");
  const adjusted = L.toDisplayYardage("230", 5280, 85);
  assert.notEqual(adjusted, "230");
  assert.match(csv, new RegExp(`,${adjusted},`));
});

test("legacy CSV without conditions converts with the conditions on screen and warns", () => {
  const legacy = "Club,Tee,Full,Contact,Flighted\nDr,280,260,240,220\n";
  const imported = L.parseYardageCSV(legacy, { elevationFt: 5280, temperatureF: 70 });
  assert.equal(imported.mode, "current-conditions");
  assert.ok(imported.warning);
  assert.equal(imported.clubs[0].full, L.toBaseYardage("260", 5280, 70));
  assert.notEqual(imported.clubs[0].full, "260");
  const sea = L.parseYardageCSV(legacy, { elevationFt: 0, temperatureF: 70 });
  assert.equal(sea.clubs[0].full, "260");
});

test("CSV that records export conditions converts with those conditions, not the current ones", () => {
  const file = [
    '# yardage-book-export;version=2;values=adjusted;elevation_ft="5280";temperature_f="70";profile="A"',
    "Club,Full",
    "7i,170"
  ].join("\n");
  const imported = L.parseYardageCSV(file, { elevationFt: 0, temperatureF: 70 });
  assert.equal(imported.mode, "file-conditions");
  assert.equal(imported.clubs[0].full, L.toBaseYardage("170", 5280, 70));
});

test("v2 data migrates in place and only auto-picks a course when the elevation is unique", () => {
  const state = L.migrateV2({
    activeProfile: 1,
    coursePresets: [
      { name: "Sea Level", elevation: 0, locked: true },
      { name: "Denver", elevation: 5280 },
      { name: "Aurora", elevation: 5280 },
      { name: "Pinehurst", elevation: 550 }
    ],
    profiles: [
      { name: "A", elevation: 550, temperature: 80, clubs: [{ club: "7i", full: "155" }] },
      { name: "B", elevation: 5280, temperature: 70, clubs: [{ club: "Pw", full: "120" }] }
    ]
  });
  assert.equal(state.schemaVersion, 3);
  assert.equal(state.activeProfile, 1);
  assert.equal(state.profiles[0].clubs[0].full, "155");
  assert.equal(state.profiles[0].selectedCourseId, "course" && state.coursePresets.find((c) => c.name === "Pinehurst").id);
  assert.equal(state.profiles[1].selectedCourseId, null);
  assert.equal(state.coursePresets[0].id, "sea-level");
  const title = L.courseTitle({
    elevation: 5280,
    selectedCourseId: state.coursePresets.find((c) => c.name === "Aurora").id,
    presets: state.coursePresets,
    tripLocation: null
  });
  assert.equal(title, "Aurora");
  const other = L.courseTitle({
    elevation: 5280,
    selectedCourseId: state.coursePresets.find((c) => c.name === "Denver").id,
    presets: state.coursePresets,
    tripLocation: null
  });
  assert.equal(other, "Denver");
});

test("explicit null course selection is preserved and v1 clubs load into profile 1", () => {
  const kept = L.migrateV2({
    profiles: [{ name: "A", elevation: 0, selectedCourseId: null, clubs: [{ club: "8i", full: "140" }] }],
    coursePresets: L.DEFAULT_COURSE_PRESETS
  });
  assert.equal(kept.profiles[0].selectedCourseId, null);
  const v1 = L.migrateV1([{ club: "9i", full: "130", tee: "135" }]);
  assert.equal(v1.profiles[0].clubs[0].club, "9i");
  assert.equal(v1.profiles[0].clubs[0].full, "130");
  assert.equal(v1.profiles[1].name, "Profile 2");
  assert.equal(v1.profiles[0].selectedCourseId, L.SEA_LEVEL_ID);
});

test("backup rejects foreign files and restores every profile", () => {
  const state = L.defaultState();
  state.profiles[0].name = "Mike";
  state.profiles[0].clubs[0].full = "240";
  state.settings.tripLocation = {
    name: "Bandon",
    label: "Bandon, Oregon, United States",
    latitude: 43.11,
    longitude: -124.4,
    elevationFt: 80
  };
  const raw = JSON.stringify(L.buildBackup(state));
  const restored = L.parseBackup(raw);
  assert.equal(restored.profiles[0].name, "Mike");
  assert.equal(restored.profiles[0].clubs[0].full, "240");
  assert.equal(restored.profiles.length, 2);
  assert.equal(restored.settings.tripLocation.name, "Bandon");
  assert.throws(() => L.parseBackup('{"format":"nope"}'), /not a Yardage Book backup/);
  assert.throws(() => L.parseBackup("{"), /not valid JSON/);
});

test("lookup names the closest club and shot plus the neighbors", () => {
  const clubs = bag([
    { club: "7i", full: "160", contact: "148", flighted: "140" },
    { club: "8i", full: "148", contact: "136", flighted: "128" },
    { club: "9i", full: "136", contact: "124", flighted: "116" }
  ]);
  const result = L.lookupDistance(clubs, 150, 0, 70);
  assert.equal(result.best.club, "8i");
  assert.equal(result.best.shot, "full");
  assert.equal(result.above.club, "7i");
  assert.equal(result.above.yards, 160);
  assert.equal(result.below.club, "8i");
  const text = L.describeLookup(result);
  assert.match(text, /Best: 8i Full/);
  assert.match(text, /Longer: 7i Full/);
  assert.match(text, /Shorter: 8i Full/);
  const exact = L.lookupDistance(clubs, 148, 0, 70);
  assert.equal(exact.best.shot, "full");
  assert.equal(exact.best.club, "8i");
});

test("lookup uses condition-adjusted distances", () => {
  const clubs = bag([{ club: "8i", full: "140" }]);
  const shown = Number(L.toDisplayYardage("140", 5280, 70));
  const result = L.lookupDistance(clubs, shown, 5280, 70);
  assert.equal(result.best.yards, shown);
  assert.equal(result.best.shotLabel, "Full");
});

test("arrow keys leave a number cell only at the caret edges", () => {
  assert.equal(L.shouldLeaveNumberCell("ArrowRight", 0, 0, 3), false);
  assert.equal(L.shouldLeaveNumberCell("ArrowRight", 3, 3, 3), true);
  assert.equal(L.shouldLeaveNumberCell("ArrowRight", 0, 3, 3), false);
  assert.equal(L.shouldLeaveNumberCell("ArrowLeft", 0, 0, 3), true);
  assert.equal(L.shouldLeaveNumberCell("ArrowLeft", 2, 2, 3), false);
  assert.equal(L.shouldLeaveNumberCell("ArrowLeft", null, null, 3), false);
});

test("place search, elevation, and forecast parsers", () => {
  const places = L.parseGeocodingResults({
    results: [{
      name: "Pinehurst",
      admin1: "North Carolina",
      country: "United States",
      latitude: 35.19543,
      longitude: -79.46948,
      elevation: 160
    }]
  });
  assert.equal(places[0].label, "Pinehurst, North Carolina, United States");
  assert.equal(places[0].elevationFt, Math.round(160 * 3.280839895));
  assert.equal(L.parseElevationFeet({ elevation: [153] }), Math.round(153 * 3.280839895));
  const forecast = L.parseForecast({
    daily: { time: ["2026-06-16"], temperature_2m_max: [82.2], temperature_2m_min: [61.4] },
    hourly: {
      time: ["2026-06-16T12:00", "2026-06-16T13:00", "2026-06-16T14:00", "2026-06-16T15:00"],
      temperature_2m: [74, 76, 78, 80]
    }
  }, "2026-06-16");
  assert.equal(forecast.afternoonF, 77);
  assert.equal(forecast.highF, 82);
  assert.equal(forecast.lowF, 61);
  assert.throws(() => L.parseForecast({ daily: { time: [] } }, "2026-12-01"), /next 16 days/);
  assert.match(L.buildGeocodingUrl("Bandon Dunes"), /geocoding-api\.open-meteo\.com/);
  assert.match(L.buildElevationUrl(1, 2), /api\.open-meteo\.com\/v1\/elevation/);
  assert.match(L.buildForecastUrl(1, 2, "2026-06-16"), /temperature_unit=fahrenheit/);
});

test("nearest saved course uses distance when coordinates exist, otherwise elevation", () => {
  const presets = [
    { id: "sea-level", name: "Sea Level", elevation: 0 },
    { id: "denver", name: "Denver", elevation: 5280, latitude: 39.74, longitude: -104.99 },
    { id: "tahoe", name: "Tahoe", elevation: 6250, latitude: 39.09, longitude: -120.03 }
  ];
  const nearDenver = L.nearestSavedCourse(presets, { latitude: 39.75, longitude: -104.99, elevationFt: 5300 });
  assert.equal(nearDenver.byDistance.preset.name, "Denver");
  const byFeet = L.nearestSavedCourse(presets, { elevationFt: 6200 });
  assert.equal(byFeet.byDistance, null);
  assert.equal(byFeet.byElevation.preset.name, "Tahoe");
});

test("course CSV keeps coordinates and favorite flags", () => {
  const csv = L.buildCoursesCSV([
    { name: "Sea Level", elevation: 0, favorite: false },
    { name: "Pebble, Beach", elevation: 0, favorite: true, latitude: 36.56, longitude: -121.95 }
  ]);
  const rows = L.parseCoursesCSV(csv);
  assert.equal(rows[1].name, "Pebble, Beach");
  assert.equal(rows[1].favorite, true);
  assert.equal(rows[1].latitude, 36.56);
});

test("pdf is a 4 by 6 inch page containing the card text", () => {
  const pdf = PDF.buildYardagePdf({
    title: "Denver",
    profile: "Mike",
    conditionsLine: "5,280 ft · 80 F · +7.1%",
    modelNote: L.modelRateLabel(),
    columns: [
      { key: "club", label: "Club" },
      { key: "full", label: "Full" }
    ],
    rows: [{ club: "8i", full: "158" }, { club: "Pw", full: "130" }]
  });
  assert.match(pdf, /^%PDF-1\.4/);
  assert.match(pdf, /\/MediaBox \[0 0 288 432\]/);
  assert.match(pdf, /\(Denver\)/);
  assert.match(pdf, /\(8i\)/);
  assert.match(pdf, /\(158\)/);
  assert.match(pdf, /%%EOF/);
  const length = Number(pdf.match(/\/Length (\d+)/)[1]);
  const start = pdf.indexOf("stream\n") + "stream\n".length;
  const stream = pdf.slice(start, pdf.indexOf("endstream"));
  assert.equal(stream.length, length);
});
