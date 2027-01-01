// СГЕНЕРИРОВАННЫЙ ФАЙЛ — не редактировать. Исходники: server/, сборка: npm run build:server
// Сервер общего рейтинга URBANIST для Google Таблиц. Инструкция: docs/RATING.md
"use strict";
var UrbanistServer = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // server/gas.ts
  var gas_exports = {};
  __export(gas_exports, {
    doGet: () => doGet,
    doPost: () => doPost,
    setup: () => setup
  });

  // src/engine/geometry/rect.ts
  var rad = (deg) => deg * Math.PI / 180;
  var roundTo = (v, digits) => {
    const k = Math.pow(10, digits);
    const r = Math.round(v * k) / k;
    return Object.is(r, -0) ? 0 : r;
  };
  function normalizeAngle(deg) {
    const a = (deg % 360 + 360) % 360;
    return a >= 360 ? 0 : a;
  }
  function localToWorld(r, l) {
    const t = rad(r.rotation);
    const c = Math.cos(t);
    const s2 = Math.sin(t);
    return { x: r.center.x + l.x * c - l.y * s2, y: r.center.y + l.x * s2 + l.y * c };
  }
  function worldToLocal(r, p) {
    const t = rad(r.rotation);
    const c = Math.cos(t);
    const s2 = Math.sin(t);
    const dx = p.x - r.center.x;
    const dy = p.y - r.center.y;
    return { x: dx * c + dy * s2, y: -dx * s2 + dy * c };
  }
  function rectCorners(r) {
    const hl = r.length / 2;
    const hw = r.width / 2;
    return [
      localToWorld(r, { x: -hl, y: -hw }),
      localToWorld(r, { x: hl, y: -hw }),
      localToWorld(r, { x: hl, y: hw }),
      localToWorld(r, { x: -hl, y: hw })
    ];
  }
  function pointInRect(r, p, tolerance = 0) {
    const l = worldToLocal(r, p);
    return Math.abs(l.x) <= r.length / 2 + tolerance && Math.abs(l.y) <= r.width / 2 + tolerance;
  }

  // src/engine/geometry/polyline.ts
  var dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function dedupePoints(pts, eps = 1e-6) {
    const out = [];
    for (const p of pts) {
      if (out.length === 0 || dist(out[out.length - 1], p) > eps) out.push({ x: p.x, y: p.y });
    }
    return out;
  }
  function ring(pts) {
    const p = dedupePoints(pts);
    if (p.length > 1 && dist(p[0], p[p.length - 1]) <= 1e-6) p.pop();
    return p;
  }
  function polylineLength(pts, closed = false) {
    let len = 0;
    for (let i = 0; i + 1 < pts.length; i++) len += dist(pts[i], pts[i + 1]);
    if (closed && pts.length > 2) len += dist(pts[pts.length - 1], pts[0]);
    return len;
  }
  function smoothPolyline(pts, closed = false, perSpan = 8) {
    const p = closed ? ring(pts) : dedupePoints(pts);
    const n = p.length;
    if (n < 3) return p;
    const at = (i) => closed ? p[(i % n + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
    const spans = closed ? n : n - 1;
    const out = [];
    for (let s2 = 0; s2 < spans; s2++) {
      const p0 = at(s2 - 1);
      const p1 = at(s2);
      const p2 = at(s2 + 1);
      const p3 = at(s2 + 2);
      for (let k = 0; k < perSpan; k++) {
        const t = k / perSpan;
        const t2 = t * t;
        const t3 = t2 * t;
        const f2 = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push({ x: f2(p0.x, p1.x, p2.x, p3.x), y: f2(p0.y, p1.y, p2.y, p3.y) });
      }
    }
    if (!closed) out.push({ x: p[n - 1].x, y: p[n - 1].y });
    return out;
  }

  // src/engine/geometry/polygon.ts
  function ring2(pts) {
    const p = dedupePoints(pts);
    if (p.length > 1 && Math.hypot(p[0].x - p[p.length - 1].x, p[0].y - p[p.length - 1].y) <= 1e-6) p.pop();
    return p;
  }
  function polygonArea(pts) {
    const p = ring2(pts);
    let s2 = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      s2 += a.x * b.y - b.x * a.y;
    }
    return Math.abs(s2) / 2;
  }
  function pointInPolygon(pt, pts) {
    const p = ring2(pts);
    let inside = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[i];
      const b = p[j];
      if (a.y > pt.y !== b.y > pt.y && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  // src/modules/city/lifecycle.ts
  var YEAR_MIN = 1e3;
  var YEAR_MAX = 2200;
  var HISTORY_MAX = 5e3;
  var fin = (v) => typeof v === "number" && Number.isFinite(v);
  var year = (v) => fin(v) ? Math.min(YEAR_MAX, Math.max(YEAR_MIN, Math.round(v))) : null;
  function sanitizeLifecycle(p) {
    const out = { ...p };
    for (const k of ["yearBuilt", "yearReconstructed", "yearClosed", "yearDemolished"]) {
      if (out[k] !== void 0) out[k] = year(out[k]);
    }
    if (out.history !== void 0) out.history = String(out.history).slice(0, HISTORY_MAX);
    return out;
  }
  function parseLifecycle(raw) {
    return {
      yearBuilt: year(raw.yearBuilt),
      yearReconstructed: year(raw.yearReconstructed),
      yearClosed: year(raw.yearClosed),
      yearDemolished: year(raw.yearDemolished),
      history: typeof raw.history === "string" ? raw.history.slice(0, HISTORY_MAX) : ""
    };
  }

  // src/modules/areas/areas.ts
  var DISTRICT_TYPES = [
    "historic",
    "old-residential",
    "khrushchev",
    "modern",
    "industrial",
    "factory-zone",
    "private",
    "suburb",
    "dacha",
    "transport-hub",
    "warehouse"
  ];
  var SIGNIFICANCES = ["local", "regional", "national"];
  var AREA_LIMITS = { maxPoints: 5e3, coordMax: 1e6, countMax: 1e8, textMax: 5e3 };
  var clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  function cleanPolygon(raw) {
    const ok = raw.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)).slice(0, AREA_LIMITS.maxPoints);
    const pts = dedupePoints(ok.map((p) => ({ x: roundTo(clamp(p.x, -AREA_LIMITS.coordMax, AREA_LIMITS.coordMax), 6), y: roundTo(clamp(p.y, -AREA_LIMITS.coordMax, AREA_LIMITS.coordMax), 6) })));
    if (pts.length > 1 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <= 1e-6) pts.pop();
    return pts.length >= 3 ? pts : null;
  }
  var count = (v) => typeof v === "number" && Number.isFinite(v) ? clamp(Math.round(v), 0, AREA_LIMITS.countMax) : null;
  var text = (v) => v.slice(0, AREA_LIMITS.textMax);
  var isRec = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
  var str = (v, d) => typeof v === "string" ? v : d;
  var oneOf = (v, list, d) => list.includes(v) ? v : d;
  function readPolygon(raw) {
    if (!Array.isArray(raw)) return null;
    return cleanPolygon(raw.filter((p) => isRec(p) && typeof p.x === "number" && typeof p.y === "number"));
  }
  var meta = (raw) => {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    return {
      createdAt: str(raw.createdAt, now),
      updatedAt: str(raw.updatedAt, now),
      rev: Number.isInteger(raw.rev) && raw.rev >= 0 ? raw.rev : 0,
      deletedAt: typeof raw.deletedAt === "string" ? raw.deletedAt : null
    };
  };
  function parseDistrict(raw, projectId) {
    if (!isRec(raw) || raw.kind !== "district" || typeof raw.id !== "string" || raw.id === "" || raw.projectId !== projectId) return null;
    const points = readPolygon(raw.points);
    if (!points) return null;
    return {
      id: raw.id,
      projectId,
      kind: "district",
      name: str(raw.name, "Район") || "Район",
      districtType: oneOf(raw.districtType, DISTRICT_TYPES, "old-residential"),
      points,
      description: text(str(raw.description, "")),
      residentsOverride: count(typeof raw.residentsOverride === "number" ? raw.residentsOverride : null),
      ...parseLifecycle(raw),
      ...meta(raw)
    };
  }
  function parseEnterprise(raw, projectId) {
    if (!isRec(raw) || raw.kind !== "enterprise" || typeof raw.id !== "string" || raw.id === "" || raw.projectId !== projectId) return null;
    const points = readPolygon(raw.points);
    if (!points) return null;
    return {
      id: raw.id,
      projectId,
      kind: "enterprise",
      name: str(raw.name, "Предприятие") || "Предприятие",
      production: text(str(raw.production, "")),
      points,
      employees: count(typeof raw.employees === "number" ? raw.employees : null),
      products: text(str(raw.products, "")),
      capacity: text(str(raw.capacity, "")),
      significance: oneOf(raw.significance, SIGNIFICANCES, "local"),
      railNote: text(str(raw.railNote, "")),
      description: text(str(raw.description, "")),
      ...parseLifecycle(raw),
      ...meta(raw)
    };
  }

  // src/modules/library/templates.ts
  var tpl = (id, name, category, length, width, floors, floorHeight, sections, entrances, material, facadeColor, yearBuilt, note) => ({ id, name, category, length, width, floors, floorHeight, sections, entrances, material, facadeColor, yearBuilt, ...note ? { note } : {} });
  var SHAPE_NOTE = "Выделение и изменение размеров — по описанному прямоугольнику.";
  var HEIGHT_NOTE = "Высота задана как этажи × высота этажа (условно).";
  var BUILDING_TEMPLATES = [
    // ---- жилые ----
    tpl("khrushchevka-4", "Хрущёвка, 4 этажа", "residential", 60, 12, 4, 2.8, 4, 4, "brick", "#b9a278", 1960),
    tpl("khrushchevka-5", "Хрущёвка, 5 этажей", "residential", 60, 12, 5, 2.8, 4, 4, "panel", "#bdbcb4", 1962),
    tpl("panel-5", "Панельный дом, 5 этажей", "residential", 64, 12, 5, 2.8, 4, 4, "panel", "#c3beb0", 1968),
    tpl("panel-9", "Панельный дом, 9 этажей", "residential", 70, 12, 9, 2.8, 4, 4, "panel", "#b9bab6", 1975),
    tpl("panel-12", "Панельный дом, 12 этажей", "residential", 60, 12, 12, 2.8, 3, 3, "panel", "#c2bcae", 1980),
    tpl("panel-16", "Панельный дом, 16 этажей", "residential", 48, 12, 16, 2.8, 3, 3, "panel", "#b4b9bb", 1985),
    tpl("panel-17", "Панельный дом, 17 этажей", "residential", 48, 12, 17, 2.8, 3, 3, "panel", "#bfbdb4", 1990),
    tpl("brick-five", "Кирпичная пятиэтажка", "residential", 64, 12, 5, 2.8, 4, 4, "brick", "#d6ccb6", 1968),
    { ...tpl("brick-nine", "Кирпичная девятиэтажка", "residential", 96, 13, 9, 2.8, 5, 5, "brick", "#b9a084", 1978, "Торцы без окон; вернуть их можно в свойствах дома, в разделе «Окна и глухие стены»."), blankWalls: ["left", "right"] },
    tpl("brick-tower-17", "Кирпичная многоэтажка, 17 этажей", "residential", 66, 16, 17, 2.9, 4, 4, "brick", "#e0c68c", 2012),
    tpl("brick-residential", "Кирпичный жилой дом", "residential", 70, 14, 5, 3, 4, 5, "brick", "#a8705a", 1955),
    tpl("stalin-portico", "Сталинка с портиком и магазинами", "residential", 60, 18, 5, 3.6, 3, 4, "brick", "#8fa68a", 1953),
    tpl("brezhnevka", "Брежневка", "residential", 66, 13, 9, 2.8, 4, 4, "brick", "#c9a165", 1972),
    tpl("modern-apartment", "Современный многоквартирный дом", "residential", 80, 18, 12, 3, 4, 4, "monolith", "#d3cfc4", 2015),
    tpl("highrise", "Высотное здание", "residential", 45, 25, 25, 3, 1, 4, "monolith", "#c5c8c9", 2010),
    tpl("skyscraper", "Небоскрёб", "residential", 50, 50, 60, 3.6, 1, 6, "monolith", "#7f99ad", 2015),
    tpl("custom-rect", "Произвольное здание (прямоугольник)", "residential", 20, 10, 3, 3, 1, 1, "brick", "#b4a695", null),
    // ---- общественные ----
    tpl("school", "Школа", "public", 70, 20, 3, 3.6, 1, 2, "brick", "#c9ae86", 1975),
    tpl("kindergarten", "Детский сад", "public", 40, 14, 2, 3.3, 1, 2, "panel", "#cfc3a0", 1978),
    tpl("hospital", "Больница", "public", 90, 20, 5, 3.6, 1, 2, "brick", "#cfc8b6", 1970),
    tpl("polyclinic", "Поликлиника", "public", 60, 18, 4, 3.6, 1, 2, "brick", "#c6bda9", 1975),
    tpl("culture-house", "Дом культуры", "public", 50, 30, 2, 5, 1, 3, "other", "#d2bd8e", 1965),
    tpl("palace-empire", "Дворец культуры (ампир)", "public", 90, 32, 3, 5.5, 1, 3, "other", "#e3c46a", 1954),
    tpl("cinema", "Кинотеатр", "public", 45, 30, 2, 5.5, 1, 2, "other", "#c9bfa9", 1968),
    tpl("mall", "Торговый центр", "public", 120, 80, 3, 5, 1, 6, "monolith", "#c4c5c3", 2005),
    tpl("administration", "Здание администрации", "public", 50, 18, 4, 3.6, 1, 2, "other", "#cdb98f", 1962),
    tpl("sports-complex", "Спортивный комплекс", "public", 80, 50, 1, 10, 1, 4, "metal", "#b4bcc1", 1985),
    tpl("fire-station", "Пожарное депо", "public", 40, 20, 2, 4, 1, 1, "brick", "#a5604f", 1960),
    // ---- промышленные ----
    tpl("factory-building", "Заводской корпус", "industrial", 120, 40, 3, 6, 1, 2, "brick", "#98705c", 1955),
    tpl("workshop", "Производственный цех", "industrial", 90, 30, 1, 10, 1, 2, "metal", "#9aa0a3", 1970),
    tpl("warehouse", "Склад", "industrial", 80, 30, 1, 8, 1, 1, "metal", "#a6a8a6", 1980),
    tpl("hangar", "Ангар", "industrial", 60, 40, 1, 10, 1, 1, "metal", "#9ea4a8", 1985),
    tpl("boiler-house", "Котельная", "industrial", 24, 16, 1, 8, 1, 1, "brick", "#9c7a66", 1968),
    tpl("chp", "ТЭЦ", "industrial", 150, 60, 4, 10, 1, 2, "brick", "#99897a", 1960),
    tpl("substation", "Трансформаторная подстанция", "industrial", 8, 6, 1, 4, 1, 1, "brick", "#a98a70", 1975),
    tpl("chimney", "Заводская труба", "industrial", 6, 6, 12, 5, 1, 1, "brick", "#9a6553", 1960, `${HEIGHT_NOTE} ${SHAPE_NOTE}`),
    tpl("tank", "Резервуар", "industrial", 20, 20, 2, 6, 1, 1, "metal", "#b2b6b6", 1975, `${HEIGHT_NOTE} ${SHAPE_NOTE}`),
    tpl("pump-station", "Насосная станция", "industrial", 15, 10, 1, 5, 1, 1, "brick", "#a2907c", 1970),
    tpl("rail-warehouse", "Железнодорожный склад", "industrial", 100, 25, 1, 8, 1, 2, "brick", "#94604e", 1950),
    tpl("logistics-complex", "Логистический комплекс", "industrial", 200, 100, 2, 6, 1, 4, "metal", "#c2c5c6", 2012),
    // ---- транспортные (здания) ----
    tpl("railway-station", "Железнодорожный вокзал", "transport", 100, 30, 3, 6, 1, 4, "other", "#cdb384", 1955),
    tpl("passenger-station", "Станция (пассажирская)", "transport", 40, 14, 2, 4, 1, 2, "other", "#c9b795", 1960),
    tpl("depot", "Депо", "transport", 120, 30, 1, 10, 1, 2, "brick", "#9b6f5b", 1958),
    tpl("bus-stop", "Автобусная остановка", "transport", 6, 2.5, 1, 3, 1, 1, "metal", "#5f7686", 1980),
    tpl("platform-passenger", "Пассажирская платформа", "transport", 200, 5, 1, 1.1, 1, 1, "monolith", "#9a9b99", null, "Высота платформы 1,1 м. Ставьте рядом с путями; поворот — кнопкой или клавишей R."),
    tpl("platform-island", "Островная платформа", "transport", 200, 9, 1, 1.1, 1, 1, "monolith", "#949593", null, "Между двумя путями; поворот — кнопкой или клавишей R."),
    tpl("platform-cargo", "Грузовая платформа", "transport", 100, 12, 1, 1.2, 1, 1, "monolith", "#8f908e", null),
    tpl("bus-station", "Автовокзал", "transport", 60, 25, 2, 4.5, 1, 3, "other", "#c7bda8", 1972)
  ];

  // src/modules/buildings/facade.ts
  var FACADE_STYLES = [
    // жилые
    "khrushchev-brick",
    "khrushchev-panel",
    "brick-five",
    "brick-nine",
    "brick-tower",
    "panel-low",
    "panel-high",
    "brezhnev",
    "stalin",
    "stalin-portico",
    "modern",
    "tower",
    "skyscraper",
    "house",
    // общественные
    "school",
    "hospital",
    "civic",
    "palace",
    "palace-empire",
    "cinema",
    "mall",
    "sports",
    "fire",
    // промышленные
    "factory",
    "workshop",
    "warehouse",
    "logistics",
    "hangar",
    "chp",
    "boiler",
    "substation",
    "chimney",
    "tank",
    // транспортные
    "station",
    "bus-station",
    "depot",
    "bus-stop",
    "platform"
  ];
  var isFacadeStyle = (v) => typeof v === "string" && FACADE_STYLES.includes(v);
  var SLATE = "#8f9390";
  var RUST = "#7d4a3c";
  var BITUMEN = "#55585b";
  var LIGHT_METAL = "#8d969c";
  var spec = (roof, roofColor, window, bay, winW, winH, residential = false, balconies = "none", plinth = "#5f5a55") => ({ roof, roofColor, window, bay, winW, winH, residential, balconies, plinth });
  var STYLE_SPECS = {
    "khrushchev-brick": spec("hip", SLATE, "old", 3, 0.46, 0.52, true, "balcony", "#7a4638"),
    "khrushchev-panel": spec("flat", BITUMEN, "old", 3, 0.5, 0.52, true, "balcony", "#6a655f"),
    "brick-five": spec("hip", "#4f4a46", "plastic", 3.2, 0.44, 0.54, true, "balcony", "#8a4a40"),
    "brick-nine": spec("flat", BITUMEN, "plastic", 3.1, 0.5, 0.52, true, "none", "#7c3f36"),
    "brick-tower": spec("flat", BITUMEN, "plastic", 3.2, 0.42, 0.55, true, "loggia", "#6f4438"),
    "panel-low": spec("flat", BITUMEN, "old", 3.2, 0.52, 0.52, true, "balcony"),
    "panel-high": spec("flat", BITUMEN, "plastic", 3.2, 0.52, 0.54, true, "loggia"),
    brezhnev: spec("flat", BITUMEN, "plastic", 3.3, 0.42, 0.55, true, "loggia", "#74604d"),
    stalin: spec("hip", RUST, "tall", 3.5, 0.4, 0.62, true, "balcony", "#6d625a"),
    "stalin-portico": spec("hip", RUST, "tall", 3.6, 0.4, 0.62, true, "none", "#6d625a"),
    modern: spec("flat", BITUMEN, "wide", 3.6, 0.62, 0.66, true, "loggia", "#46494d"),
    tower: spec("flat", BITUMEN, "wide", 3.4, 0.68, 0.64, true, "none", "#4a4d52"),
    skyscraper: spec("flat", BITUMEN, "curtain", 2.4, 1, 1, false, "none", "#3c4046"),
    house: spec("hip", RUST, "old", 3.2, 0.42, 0.5, true, "none"),
    school: spec("flat", BITUMEN, "wide", 3.8, 0.74, 0.58),
    hospital: spec("flat", BITUMEN, "plastic", 3.4, 0.54, 0.56),
    civic: spec("hip", LIGHT_METAL, "tall", 3.6, 0.44, 0.62),
    "palace-empire": spec("flat", "#6b6f73", "tall", 4.4, 0.4, 0.66, false, "none", "#8a8174"),
    palace: spec("gable", RUST, "tall", 4.2, 0.42, 0.64, false, "none", "#7c746a"),
    cinema: spec("flat", BITUMEN, "ribbon", 4, 1, 0.5),
    mall: spec("flat", "#6b6f73", "ribbon", 6, 1, 0.3, false, "none", "#45484c"),
    sports: spec("arch", LIGHT_METAL, "ribbon", 4, 1, 0.22),
    fire: spec("hip", RUST, "old", 3.4, 0.44, 0.52, false, "none", "#58504b"),
    factory: spec("flat", BITUMEN, "industrial", 6, 0.62, 0.66),
    workshop: spec("gable", LIGHT_METAL, "ribbon", 6, 1, 0.2),
    warehouse: spec("gable", LIGHT_METAL, "none", 8, 0, 0),
    logistics: spec("flat", "#8b9094", "none", 8, 0, 0),
    hangar: spec("arch", LIGHT_METAL, "none", 8, 0, 0),
    chp: spec("flat", BITUMEN, "industrial", 7, 0.5, 0.8),
    boiler: spec("flat", BITUMEN, "industrial", 5, 0.5, 0.55),
    substation: spec("flat", BITUMEN, "none", 3, 0, 0),
    chimney: spec("round", "#4a4442", "none", 3, 0, 0),
    tank: spec("round", "#8e979d", "none", 3, 0, 0),
    station: spec("hip", LIGHT_METAL, "tall", 4.2, 0.46, 0.66, false, "none", "#6f675d"),
    "bus-station": spec("flat", BITUMEN, "ribbon", 4, 1, 0.55),
    depot: spec("gable", SLATE, "industrial", 6, 0.55, 0.6),
    "bus-stop": spec("canopy", "#5b6872", "none", 3, 0, 0),
    platform: spec("none", "#8d9092", "none", 5, 0, 0)
  };
  var WALL_SIDES = ["front", "back", "left", "right"];
  var MAX_BLANK_CELLS = 4e3;
  var CELL = /^(front|back|left|right):(\d{1,3}):(\d{1,3})$/;
  var cleanBlankWalls = (v) => Array.isArray(v) ? WALL_SIDES.filter((s2) => v.includes(s2)) : [];
  var cleanBlankCells = (v) => Array.isArray(v) ? [...new Set(v.filter((c) => typeof c === "string" && CELL.test(c)))].slice(0, MAX_BLANK_CELLS) : [];

  // src/modules/features/catalog.ts
  var P = { length: 4, width: 4, height: 3, spacing: 10, density: 0.5, beach: 0, tiers: 1, curved: false, color: "", sign: "", accent: "", roof: "", blank: "", signLight: "", signLightColor: "", adImage: "", adImage2: "", adImage3: "", adImage4: "", adFits: "", caption: "", welcome: "", bye: "", menu: "", street: "", houseNo: "", plate: "front", banner: "", adZoom: 1, adX: 0, adY: 0 };
  var f = (label, min, max) => ({ label, min, max });
  var height = (min, max, label = "Высота, м") => f(label, min, max);
  var spec2 = (s2) => {
    var _a;
    return { ...s2, defaults: { ...P, ...s2.defaults }, fields: (_a = s2.fields) != null ? _a : {} };
  };
  var point = (name, layer, tab, size, lim = {}, extra = {}) => {
    var _a, _b;
    const fields = {};
    if (lim.l) fields.length = f((_a = lim.l[2]) != null ? _a : "Длина, м", lim.l[0], lim.l[1]);
    if (lim.w) fields.width = f((_b = lim.w[2]) != null ? _b : "Ширина, м", lim.w[0], lim.w[1]);
    if (lim.h) fields.height = height(lim.h[0], lim.h[1], lim.h[2]);
    return spec2({ name, layer, tab, shape: "point", defaults: { length: size[0], width: size[1], height: size[2] }, fields, ...extra });
  };
  var TREE_SPECIES = [
    { id: "birch", name: "Берёза", set: { height: 16, length: 7, width: 7 } },
    { id: "linden", name: "Липа", set: { height: 14, length: 9, width: 9 } },
    { id: "poplar", name: "Тополь пирамидальный", set: { height: 20, length: 5, width: 5 } },
    { id: "maple", name: "Клён", set: { height: 12, length: 8, width: 8 } },
    { id: "willow", name: "Ива плакучая", set: { height: 11, length: 10, width: 10 } },
    { id: "apple", name: "Яблоня", set: { height: 5, length: 5, width: 5 } },
    { id: "spruce", name: "Ель", set: { height: 17, length: 6, width: 6 } },
    { id: "pine", name: "Сосна", set: { height: 20, length: 7, width: 7 } },
    { id: "bush", name: "Куст", set: { height: 1.8, length: 2.4, width: 2.4 } }
  ];
  var FEATURE_SPECS = {
    // ---------- деревня и дачи ----------
    izba: spec2({
      name: "Изба",
      shape: "point",
      layer: "yards",
      tab: "residential",
      variantLabel: "Вид избы",
      variants: [
        { id: "log", name: "Рубленая изба (сруб в обло)", set: { length: 10, width: 6.4, height: 2.6, tiers: 1 } },
        { id: "board", name: "Изба, обшитая тёсом, с резными наличниками", set: { length: 9, width: 6, height: 2.6, tiers: 1 } },
        { id: "merchant", name: "Двухэтажный купеческий дом (низ оштукатурен)", set: { length: 15, width: 11, height: 6.4, tiers: 2 } }
      ],
      defaults: { length: 10, width: 6.4, height: 2.6, tiers: 1 },
      fields: { length: f("Длина дома, м", 4, 24), width: f("Ширина дома, м", 3.4, 16), height: height(2, 8, "Высота стен, м"), tiers: f("Этажей", 1, 2) },
      roofs: [
        { id: "slate", name: "Шифер (серая)" },
        { id: "green", name: "Металл зелёный" },
        { id: "red", name: "Металл красный" },
        { id: "brown", name: "Металл коричневый" },
        { id: "tes", name: "Тёс (старая доска)" }
      ],
      hasColor: true,
      colorLabel: "Цвет стен (брёвна, обшивка)",
      accentLabel: "Цвет наличников и резьбы",
      walls: true,
      align: "road",
      note: "Брёвна, окна и резьба достраиваются по размерам. Конёк идёт вдоль длины, крыльцо — на передней стороне."
    }),
    dachaPlot: spec2({
      name: "Дачный участок",
      shape: "point",
      layer: "yards",
      tab: "residential",
      variantLabel: "Вид участка",
      variants: [
        { id: "dacha", name: "Дачный участок, 6 соток (домик, теплица, грядки)", set: { length: 24, width: 25, density: 0.6 } },
        { id: "village", name: "Деревенская усадьба (изба, баня, огород)", set: { length: 22, width: 38, density: 0.6 } },
        { id: "izbaDacha", name: "Дача в избе (обшитый дом, баня, сад)", set: { length: 28, width: 30, density: 0.6 } },
        { id: "garden", name: "Огородный участок (сарайчик, грядки)", set: { length: 16, width: 25, density: 0.7 } }
      ],
      defaults: { length: 24, width: 25, density: 0.6 },
      fields: { length: f("Ширина по улице, м", 8, 90), width: f("Глубина участка, м", 10, 120), density: f("Густота посадок, %", 0.1, 1) },
      roofs: [
        { id: "slate", name: "Шифер (серая)" },
        { id: "green", name: "Металл зелёный" },
        { id: "red", name: "Металл красный" },
        { id: "brown", name: "Металл коричневый" },
        { id: "tes", name: "Тёс (старая доска)" }
      ],
      hasColor: true,
      colorLabel: "Цвет ограды",
      align: "road",
      note: "Ограда с воротами и калиткой, дорожка к крыльцу, постройки, грядки и деревья. Передняя сторона — к дороге; чем больше участок, тем больше на нём всего."
    }),
    // ---------- природа ----------
    tree: spec2({
      name: "Дерево",
      shape: "point",
      layer: "nature",
      tab: "nature",
      square: true,
      variantLabel: "Порода",
      variants: TREE_SPECIES,
      defaults: { length: 7, width: 7, height: 16 },
      fields: { height: height(0.5, 40), length: f("Диаметр кроны, м", 0.6, 25) }
    }),
    treeRow: spec2({
      name: "Аллея",
      shape: "line",
      layer: "nature",
      tab: "nature",
      canCurve: true,
      variantLabel: "Порода",
      variants: TREE_SPECIES.map((v) => ({ id: v.id, name: v.name, set: { height: v.set.height } })),
      defaults: { height: 14, spacing: 8, width: 6 },
      fields: { height: height(0.5, 35), spacing: f("Шаг посадки, м", 1, 40) }
    }),
    forest: spec2({
      name: "Лес",
      shape: "area",
      layer: "nature",
      tab: "nature",
      canCurve: true,
      variantLabel: "Состав",
      variants: [
        { id: "mixed", name: "Смешанный лес", set: { height: 18, density: 0.65 } },
        { id: "birch", name: "Берёзовая роща", set: { height: 17, density: 0.5 } },
        { id: "spruce", name: "Ельник", set: { height: 18, density: 0.75 } },
        { id: "pine", name: "Сосновый бор", set: { height: 22, density: 0.6 } },
        { id: "park", name: "Парк", set: { height: 13, density: 0.25 } },
        { id: "bush", name: "Кустарник", set: { height: 2, density: 0.6 } }
      ],
      defaults: { height: 18, density: 0.65, curved: true },
      fields: { height: height(1, 35, "Высота деревьев, м"), density: f("Густота, %", 0.05, 1) },
      note: "Деревья расставляются сами и не растут на зданиях, дорогах и в воде."
    }),
    river: spec2({
      name: "Река",
      shape: "line",
      layer: "nature",
      tab: "nature",
      canCurve: true,
      defaults: { width: 40, beach: 6, curved: true },
      fields: { width: f("Ширина русла, м", 2, 600), beach: f("Песчаный берег, м (0 — без песка)", 0, 80) }
    }),
    lake: spec2({
      name: "Озеро",
      shape: "area",
      layer: "nature",
      tab: "nature",
      canCurve: true,
      defaults: { beach: 5, curved: true },
      fields: { beach: f("Песчаный берег, м (0 — без песка)", 0, 100) }
    }),
    sand: spec2({ name: "Песчаный пляж", shape: "area", layer: "nature", tab: "nature", canCurve: true, defaults: { curved: true } }),
    quarry: spec2({
      name: "Песчаный карьер",
      shape: "area",
      layer: "nature",
      tab: "nature",
      canCurve: true,
      defaults: { height: 14, curved: true },
      fields: { height: height(2, 80, "Глубина, м") },
      note: "Уступы, съезд, экскаватор, самосвалы и отвалы песка появляются сами, если хватает места."
    }),
    meadow: spec2({
      name: "Луг",
      shape: "area",
      layer: "nature",
      tab: "nature",
      canCurve: true,
      variantLabel: "Вид",
      variants: [{ id: "flowers", name: "Луг с цветами" }, { id: "grass", name: "Газон" }, { id: "swamp", name: "Болото" }],
      defaults: { curved: true }
    }),
    field: spec2({
      name: "Поле",
      shape: "area",
      layer: "nature",
      tab: "nature",
      canCurve: true,
      variantLabel: "Вид",
      variants: [{ id: "wheat", name: "Пшеничное поле" }, { id: "plowed", name: "Пашня" }, { id: "beds", name: "Огороды" }]
    }),
    sandPile: point("Отвал песка", "nature", "nature", [10, 10, 4], { l: [2, 80, "Диаметр, м"], h: [0.5, 30] }, { square: true }),
    // ---------- покрытия и дорожки ----------
    surface: spec2({
      name: "Площадь с покрытием",
      shape: "area",
      layer: "yards",
      tab: "surfaces",
      canCurve: true,
      variantLabel: "Покрытие",
      variants: [
        { id: "grass", name: "Трава" },
        { id: "flowers", name: "Цветы" },
        { id: "sand", name: "Песок" },
        { id: "mud", name: "Грязь" },
        { id: "asphalt", name: "Асфальт" },
        { id: "cobble", name: "Брусчатка" },
        { id: "tile", name: "Тротуарная плитка" },
        { id: "parking", name: "Асфальт с разметкой стоянки" },
        { id: "dirt", name: "Грунт" },
        { id: "rubber", name: "Резиновое покрытие" }
      ],
      defaults: { density: 0.6 },
      fields: { density: f("Густота травы, цветов, луж, %", 0.05, 1) },
      note: "Поставьте точки по краю площади. Покрытие можно поменять в любой момент."
    }),
    path: spec2({
      name: "Дорожка",
      shape: "line",
      layer: "yards",
      tab: "surfaces",
      canCurve: true,
      variantLabel: "Покрытие",
      variants: [
        { id: "dirt", name: "Тропинка", set: { width: 1.2 } },
        { id: "asphalt", name: "Пешеходная дорога (асфальт)", set: { width: 2.5 } },
        { id: "cobble", name: "Брусчатая дорога", set: { width: 4 } },
        { id: "tile", name: "Плиточная дорожка", set: { width: 2.5 } }
      ],
      defaults: { width: 2.5 },
      fields: { width: f("Ширина, м", 0.4, 30) }
    }),
    // ---------- заборы ----------
    fence: spec2({
      name: "Забор",
      shape: "line",
      layer: "yards",
      tab: "fences",
      canCurve: true,
      hasColor: true,
      variantLabel: "Тип забора",
      variants: [
        { id: "po2", name: "Бетонный ПО-2 («ромбы»)", set: { height: 2.2 } },
        { id: "profnastil", name: "Профнастил", set: { height: 2 } },
        { id: "picket", name: "Штакетник", set: { height: 1.4 } },
        { id: "planks", name: "Глухой дощатый", set: { height: 2 } },
        { id: "rabitz", name: "Сетка-рабица", set: { height: 1.8 } },
        { id: "forged", name: "Кованая ограда", set: { height: 1.8 } },
        { id: "low", name: "Дворовая оградка", set: { height: 0.5 } },
        { id: "barbed", name: "Бетонный с колючей проволокой", set: { height: 2.5 } }
      ],
      defaults: { height: 2.2, width: 0.3 },
      fields: { height: height(0.2, 6) },
      note: "Секции и столбы добавляются по длине забора. Ворота — это разрыв между двумя заборами."
    }),
    // ---------- двор ----------
    playgroundSoviet: point("Детская площадка (советская)", "yards", "yard", [26, 18, 4], { l: [9, 70], w: [8, 50] }, {
      note: "Чем больше площадка, тем больше на ней снарядов."
    }),
    playgroundModern: point("Детская площадка (современная)", "yards", "yard", [24, 17, 4], { l: [9, 70], w: [8, 50] }, {
      note: "Резиновое покрытие, игровой комплекс, качели и скамейки; на большой площадке снарядов больше."
    }),
    sandbox: point("Песочница", "yards", "yard", [2.6, 2.6, 0.4], { l: [1.2, 8], w: [1.2, 8] }),
    mushroom: point("Грибок", "yards", "yard", [2.4, 2.4, 2.4], { l: [1, 6, "Диаметр, м"] }, { square: true }),
    swing: point("Качели", "yards", "yard", [3.4, 2, 2.4], { l: [2, 16] }),
    slide: point("Горка", "yards", "yard", [5, 1.2, 2.2], { h: [1, 5] }),
    carousel: point("Карусель", "yards", "yard", [2.4, 2.4, 1], { l: [1.4, 6, "Диаметр, м"] }, { square: true }),
    rocket: point("Горка-ракета", "yards", "yard", [3, 3, 6], { h: [3, 12] }),
    climber: point("Лестница-дуга", "yards", "yard", [4, 1.2, 2.2], { l: [2, 12] }),
    workout: point("Турники и брусья", "yards", "yard", [7, 3, 2.5], { l: [3, 30] }),
    hockey: point("Советская дворовая «коробка»", "yards", "yard", [40, 20, 1.2], { l: [16, 70], w: [9, 35] }),
    bench: point("Скамейка", "yards", "yard", [1.8, 0.7, 0.9], { l: [1.2, 40] }),
    carpetRack: point("Стойка для выбивания ковров", "yards", "yard", [3, 0.4, 1.9], { l: [1.5, 10] }),
    laundry: point("Столбы для сушки белья", "yards", "yard", [8, 3, 2.1], { l: [3, 30] }),
    domino: point("Стол для домино", "yards", "yard", [2.4, 2.2, 0.8]),
    gazebo: point("Беседка", "yards", "yard", [4, 4, 3], { l: [2.5, 10], w: [2.5, 10] }),
    flowers: point("Цветы (аллея)", "yards", "yard", [8, 1, 0.4], { l: [1, 80], w: [0.4, 6], h: [0.2, 0.7] }, { hasColor: true, colorLabel: "Цвет цветов" }),
    yardExtra: point("Дворовый инвентарь", "yards", "yard", [3, 2, 1], {}, { variantLabel: "Предмет", variants: [
      { id: "pingpong", name: "Теннисный стол" },
      { id: "table", name: "Стол с лавками" },
      { id: "pump", name: "Водяная колонка" },
      { id: "bikes", name: "Велопарковка" }
    ] }),
    roadSign: point("Дорожный знак", "yards", "yard", [0.8, 0.8, 2.6], {}, { variantLabel: "Знак", variants: [
      { id: "main", name: "Главная дорога" },
      { id: "yield", name: "Уступите дорогу" },
      { id: "stop", name: "Стоп" },
      { id: "noentry", name: "Въезд запрещён" },
      { id: "limit40", name: "Ограничение 40" },
      { id: "crossing", name: "Пешеходный переход" },
      { id: "parking", name: "Парковка" },
      { id: "bump", name: "Искусственная неровность (1.17)" },
      { id: "bump520", name: "Искусственная неровность (5.20)" },
      { id: "settlement", name: "Ограничение 60 в населённом пункте" }
    ] }),
    newYearTree: point("Новогодняя ёлка", "yards", "yard", [6, 6, 12], { h: [4, 40] }),
    ostankino: point("Останкинская телебашня", "structures", "towers", [70, 70, 540], { h: [135, 540] }, { signLabel: "Бегущая строка на экране", defaults: { length: 70, width: 70, height: 540, sign: "URBANIST" }, note: "Декоративный объект." }),
    whiteHouse: point("Белый дом", "structures", "public", [170, 110, 124], {}, { signLabel: "Надпись на фасаде", defaults: { length: 170, width: 110, height: 124, sign: "ДОМ ПРАВЛЕНИЯ URBANIST" }, note: "Декоративный объект: население не считается." }),
    moscowCity: point("Башня «Москва-Сити»", "structures", "public", [80, 55, 246], {}, { signLabel: "Надпись на «Федерации»", defaults: { length: 80, width: 55, height: 246, sign: "URBANIST", signLight: "letters" }, variantLabel: "Башня", variants: [
      { id: "evolution", name: "Башня «Эволюция»" },
      { id: "federation", name: "Башни «Федерация»", set: { height: 374 } },
      { id: "mercury", name: "Башня «Меркурий»", set: { height: 339 } },
      { id: "oko", name: "Башни «ОКО»", set: { height: 354 } },
      { id: "capitals", name: "Башни «Город Столиц»", set: { height: 302, length: 90 } },
      { id: "eurasia", name: "Башня «Евразия»", set: { height: 309 } },
      { id: "neva", name: "Башни Neva Towers", set: { height: 345, length: 90 } },
      { id: "city", name: "«Москва-Сити»: весь комплекс", set: { length: 450, width: 210, height: 374 } }
    ], note: "Декоративный объект: население не считается." }),
    rt64: point("Радиотелескоп РТ-64", "structures", "towers", [64, 64, 79], {}, { note: "Декоративный объект." }),
    monument: point("Памятник", "structures", "public", [9, 9, 11], {}, { signLabel: "Имя на памятнике", signVariants: ["bust"], variantLabel: "Памятник", variants: [
      { id: "lenin", name: "Памятник Ленину" },
      { id: "pushkin", name: "Памятник Пушкину" },
      { id: "bust", name: "Памятник", set: { length: 5, width: 5, height: 5.4, sign: "ВВЕДИ СЛОВО" } },
      { id: "gagarin", name: "Памятник Гагарину", set: { length: 14, width: 14, height: 43 } },
      { id: "worker", name: "«Рабочий и колхозница»", set: { length: 26, width: 18, height: 60 } },
      { id: "motherland", name: "«Родина-мать зовёт!»", set: { length: 60, width: 60, height: 92 } }
    ], note: "Декоративный объект." }),
    schoolH: point("Школа и детский сад «Н»", "structures", "public", [60, 42, 11], {}, {
      hasColor: true,
      colorLabel: "Цвет стен",
      signLabel: "Надпись у входа",
      variantLabel: "Здание",
      defaults: { length: 60, width: 42, height: 11, tiers: 3, sign: "Школа №21" },
      fields: { length: f("Длина, м", 36, 110), width: f("Ширина, м", 24, 80), tiers: f("Этажей", 2, 6) },
      variants: [
        { id: "school", name: "Школа типовая «Н»", set: { length: 60, width: 42, tiers: 3, sign: "Школа №21" } },
        { id: "kindergarten", name: "Детский сад «Н»", set: { length: 46, width: 34, tiers: 2, sign: "Детский сад №7" } },
        { id: "panel", name: "Старая панельная школа «Н»", set: { length: 60, width: 42, tiers: 3, sign: "Школа №3" } }
      ],
      note: "Декоративный объект: население не считается."
    }),
    kgPavilion: point("Павильон детского сада (советский)", "yards", "yard", [7, 4, 3], {}, { hasColor: true, colorLabel: "Цвет краски" }),
    billboard: point("Рекламный щит", "yards", "yard", [8, 1.2, 10], { l: [5, 14] }, { note: "С одной стороны щит всегда показывает проект URBANIST, с другой — вашу картинку." }),
    well: point("Колодец деревенский", "yards", "yard", [2.2, 2.2, 3.2], {}),
    manhole: point("Люк", "yards", "yard", [1, 0.8, 0.12], {}, { variantLabel: "Вид", variants: [
      { id: "round", name: "Люк чугунный круглый", set: { length: 0.9, width: 0.9 } },
      { id: "hatch", name: "Люк прямоугольный", set: { length: 1, width: 0.75 } },
      { id: "grate", name: "Ливнёвка (решётка)", set: { length: 0.8, width: 0.55 } }
    ] }),
    gate: point("Ворота", "yards", "fences", [4.5, 0.6, 2.4], { l: [2, 16], h: [1, 7] }, { variantLabel: "Вид ворот", variants: [
      { id: "swing", name: "Классические кованые (школы, дворы)" },
      { id: "industrial", name: "Промышленные стальные (заводы)", set: { length: 6, height: 3.2 } },
      { id: "sliding", name: "Откатные" },
      { id: "wood", name: "Деревянные сельские" }
    ] }),
    house16: point("Дом 16 этажей (панельная башня)", "yards", "residential", [36, 13, 46], { l: [24, 60], w: [11, 16] }, {
      hasColor: true,
      colorLabel: "Цвет панелей",
      defaults: { length: 36, width: 13, height: 46, tiers: 16 },
      fields: { length: f("Длина, м", 24, 60), width: f("Ширина, м", 11, 16), tiers: f("Этажей", 5, 25) },
      note: "Декоративный объект: население не считается."
    }),
    flowerbed: point("Клумба из покрышек", "yards", "yard", [4, 2, 0.6], { l: [1.5, 20], w: [1, 8] }),
    trash: point("Дворовая помойка", "yards", "yard", [9, 3.6, 1.8], { l: [3, 30] }, {
      variantLabel: "Вид",
      variants: [{ id: "metal", name: "Зелёные баки у ограждения" }, { id: "euro", name: "Евроконтейнеры на колёсах" }, { id: "site", name: "Крытая мусорная площадка" }],
      defaults: { length: 9, width: 3.6, height: 1.8, density: 0.8 },
      fields: { length: f("Длина, м", 3, 30), density: f("Захламлённость, %", 0.02, 1) },
      note: "Чем длиннее площадка, тем больше баков."
    }),
    rakushka: point("Гараж-ракушка", "yards", "yard", [3, 4.8, 2], { l: [2.6, 60] }, { hasColor: true }),
    garage: point("Гараж", "yards", "yard", [3.6, 6, 2.6], { l: [2.8, 9, "Ширина по воротам, м"], w: [4, 12, "Глубина, м"], h: [2, 4.5] }, {
      variantLabel: "Вид",
      variants: [{ id: "rusty", name: "Железный ржавый" }, { id: "metal", name: "Железный крашеный" }, { id: "brick", name: "Кирпичный" }],
      hasColor: true
    }),
    garageRow: point("Ряд гаражей", "yards", "yard", [28, 6.5, 2.7], { l: [3.4, 300], w: [4.5, 12], h: [2.2, 5] }, {
      variantLabel: "Вид",
      variants: [{ id: "brick", name: "Кирпичные" }, { id: "metal", name: "Металлические" }, { id: "rusty", name: "Ржавые железные" }, { id: "mixed", name: "Разные (самострой)" }]
    }),
    garageCoop: point("Гаражный кооператив", "yards", "yard", [60, 34, 2.7], { l: [18, 300], w: [18, 150], h: [2.2, 4.5] }, {
      variantLabel: "Боксы",
      variants: [{ id: "mixed", name: "Разные" }, { id: "brick", name: "Кирпичные" }, { id: "rusty", name: "Ржавые железные" }],
      signLabel: "Название на воротах",
      defaults: { length: 60, width: 34, height: 2.7, sign: "ГСК «МОТОР»" },
      note: "Ряды боксов с проездами, ограда, ворота и будка сторожа. Чем больше участок, тем больше рядов."
    }),
    kiosk: point("Киоск", "yards", "yard", [4, 2.6, 2.8], { l: [2, 14], w: [1.8, 8] }, { hasColor: true }),
    busStop: point("Автобусная остановка", "yards", "transport", [5.4, 2.4, 2.7], { l: [3, 14] }, {
      variantLabel: "Вид",
      variants: [{ id: "arch", name: "С арочной крышей" }, { id: "soviet", name: "Бетонная советская" }, { id: "modern", name: "Современный павильон" }],
      signLabel: "Название остановки",
      hasColor: true,
      colorLabel: "Цвет крыши",
      align: "road",
      defaults: { length: 5.4, width: 2.4, height: 2.7, sign: "УЛ. МИРА" },
      note: "Рядом с дорогой сама разворачивается к проезжей части."
    }),
    duga: spec2({
      name: "Загоризонтная РЛС «Дуга»",
      shape: "point",
      layer: "structures",
      tab: "towers",
      variantLabel: "Состояние",
      variants: [
        { id: "rusty", name: "Заброшенная, ржавая (как в Чернобыле-2)" },
        { id: "galv", name: "Действующая, оцинкованная" }
      ],
      defaults: { length: 780, width: 100, height: 150, tiers: 2 },
      fields: {
        length: f("Общая длина, м", 160, 1500),
        width: f("Глубина с контрфорсами, м", 40, 300),
        height: height(40, 220, "Высота большого полотна, м"),
        tiers: f("Полотен (1 или 2)", 1, 2)
      },
      hasColor: true,
      colorLabel: "Цвет стали",
      accentLabel: "Цвет изоляторов",
      note: "Стальные решётчатые колонны, ригели, ряды проводов с изоляторами и тыловые контрфорсы; второе полотно ниже и короче, рядом — отдельная мачта."
    }),
    // ---------- Припять и Чернобыль: заброшенные здания Зоны отчуждения ----------
    pripyatPool: spec2({
      name: "Бассейн «Лазурный»",
      shape: "point",
      layer: "commerce",
      tab: "sport",
      variantLabel: "Вид",
      variants: [
        { id: "glass", name: "Бассейн «Лазурный»: с остеклённой стеной" },
        { id: "plain", name: "Бассейн «Лазурный»: глухой корпус с ленточными окнами", set: { length: 36, width: 26 } }
      ],
      defaults: { length: 44, width: 30, height: 9, sign: "БАССЕЙН «ЛАЗУРНЫЙ»" },
      fields: { length: f("Длина, м", 20, 120), width: f("Ширина, м", 14, 80), height: height(5, 20, "Высота стен, м") },
      signLabel: "Название на крыше",
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет букв",
      walls: true,
      note: "Заброшенный бассейн: бетонный корпус, выбитые окна и остекление, вентшахты и ржавые буквы на крыше. Название можно изменить."
    }),
    pripyatHotel: spec2({
      name: "Гостиница «Полесье»",
      shape: "point",
      layer: "commerce",
      tab: "trade",
      variantLabel: "Вид",
      variants: [
        { id: "tower", name: "Гостиница «Полесье»: девять этажей с входным корпусом" },
        { id: "compact", name: "Гостиница «Полесье»: пониже и короче", set: { length: 38, width: 20, height: 18 } }
      ],
      defaults: { length: 54, width: 26, height: 30, sign: "ГОСТИНИЦА «ПОЛЕСЬЕ»" },
      fields: { length: f("Длина, м", 24, 130), width: f("Ширина, м", 16, 70), height: height(10, 70, "Высота здания, м") },
      signLabel: "Название на крыше",
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет букв",
      walls: true,
      note: "Рифлёные бетонные панели, низкий входной корпус с козырьком, выбитые окна и обвалившиеся секции верхнего этажа."
    }),
    pripyatPalace: spec2({
      name: "ДК «Энергетик»",
      shape: "point",
      layer: "commerce",
      tab: "public",
      variantLabel: "Состояние",
      variants: [
        { id: "abandoned", name: "ДК «Энергетик»: заброшенный, терраса заросла деревьями" },
        { id: "worn", name: "ДК «Энергетик»: обшарпанный, остекление частично цело" }
      ],
      defaults: { length: 62, width: 34, height: 14, sign: "ЭНЕРГЕТИК" },
      fields: { length: f("Длина, м", 30, 140), width: f("Ширина, м", 20, 70), height: height(8, 30, "Высота здания, м") },
      signLabel: "Название на фризе",
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет букв",
      walls: true,
      note: "Дворец культуры с колоннадой верхнего этажа, террасой и крупной надписью на кровле. Название можно изменить."
    }),
    zoneHouse1: spec2({
      name: "Дом из Чернобыля 1",
      shape: "point",
      layer: "yards",
      tab: "residential",
      variantLabel: "Вид",
      variants: [
        { id: "emblem", name: "Дом из Чернобыля 1: 16 этажей с гербом на крыше" },
        { id: "emblem-live", name: "Дом из Чернобыля 1: 16 этажей с гербом на крыше, жилой" },
        { id: "plain", name: "Дом из Чернобыля 1: 16 этажей с антенной", set: { length: 42 } },
        { id: "plain-live", name: "Дом из Чернобыля 1: 16 этажей с антенной, жилой", set: { length: 42 } }
      ],
      defaults: { length: 48, width: 12.6, height: 45 },
      fields: { length: f("Длина, м", 18, 140), width: f("Ширина, м", 10, 24), height: height(10, 75, "Высота, м (около 2,8 м на этаж)") },
      hasColor: true,
      colorLabel: "Цвет панелей",
      accentLabel: "Цвет герба",
      walls: true,
      note: "Заброшенная панельная высотка: лоджии, окна в ленточной разбивке, подтёки, осыпавшаяся штукатурка. Жильцов нет: население не считается."
    }),
    zoneSlab: spec2({
      name: "Дом из Чернобыля",
      shape: "point",
      layer: "yards",
      tab: "residential",
      variantLabel: "Этажность",
      variants: [
        { id: "slab16", name: "Дом из Чернобыля: плита, 16 этажей" },
        { id: "slab16-live", name: "Дом из Чернобыля: плита, 16 этажей, жилой" },
        { id: "slab9", name: "Дом из Чернобыля: плита, 9 этажей", set: { length: 70, height: 25.2 } },
        { id: "slab9-live", name: "Дом из Чернобыля: плита, 9 этажей, жилой", set: { length: 70, height: 25.2 } }
      ],
      defaults: { length: 64, width: 12, height: 45 },
      fields: { length: f("Длина, м", 18, 160), width: f("Ширина, м", 10, 24), height: height(8, 75, "Высота, м (около 2,8 м на этаж)") },
      hasColor: true,
      colorLabel: "Цвет бетона",
      walls: true,
      note: "Заброшенная плита с рядами лоджий, торцом из бетонных блоков и наружной лестницей с площадками. Жильцов нет: население не считается."
    }),
    zoneRuin: spec2({
      name: "Заброшка",
      shape: "point",
      layer: "yards",
      tab: "residential",
      variantLabel: "Вид",
      variants: [
        { id: "block9", name: "Заброшка: девятиэтажка с магазинами внизу" },
        { id: "block5", name: "Заброшка: пятиэтажка с магазинами", set: { length: 60, width: 13, height: 17 } },
        { id: "shop", name: "Заброшка: магазин в один этаж", set: { length: 24, width: 14, height: 5 } }
      ],
      defaults: { length: 40, width: 16, height: 27 },
      fields: { length: f("Длина, м", 12, 120), width: f("Ширина, м", 8, 40), height: height(3, 60, "Высота, м") },
      hasColor: true,
      colorLabel: "Цвет стен",
      walls: true,
      note: "Заброшенный дом: сорванный жестяной навес, телефонные будки, берёзы и рябины на балконах, груды кирпича."
    }),
    zoneWheel: spec2({
      name: "Колесо обозрения",
      shape: "point",
      layer: "structures",
      tab: "public",
      variantLabel: "Вид",
      variants: [
        { id: "park", name: "Колесо обозрения: как в Припяти, жёлтые кабинки" },
        { id: "small", name: "Колесо обозрения: малое, парковое", set: { length: 16, width: 5, height: 19 } }
      ],
      defaults: { length: 26, width: 7, height: 31 },
      fields: { length: f("Диаметр колеса, м", 8, 70), width: f("Глубина опор, м", 3, 14) },
      hasColor: true,
      colorLabel: "Цвет обода и опор",
      accentLabel: "Цвет кабинок",
      note: "Ржавое колесо на А-образных опорах с жёлтыми кабинками. Число кабинок и спиц растёт вместе с диаметром."
    }),
    checkpoint: spec2({ "name": "Блокпост", "shape": "point", "layer": "structures", "tab": "transport", "defaults": { "length": 14, "width": 5, "height": 3 }, "fields": { "length": { "label": "Длина, м", "min": 11, "max": 24 } }, "note": "Будка охраны и защита из бетонных блоков.", "variantLabel": "Вид", "variants": [{ "id": "gate", "name": "Блокпост со шлагбаумом" }, { "id": "open", "name": "Блокпост без шлагбаума" }] }),
    barrierGate: spec2({ "name": "Шлагбаум", "shape": "point", "layer": "structures", "tab": "fences", "defaults": { "length": 6, "width": 1, "height": 1.2 }, "fields": { "length": { "label": "Длина, м", "min": 3, "max": 12 } }, "note": "Красно-белая стрела с тумбой." }),
    blockWall: spec2({ "name": "Бетонное ограждение", "shape": "point", "layer": "structures", "tab": "fences", "defaults": { "length": 12, "width": 1, "height": 2.8 }, "fields": { "length": { "label": "Длина, м", "min": 2.4, "max": 60 } }, "note": "", "variantLabel": "Вид", "variants": [{ "id": "panel", "name": "Забор ПО-2 с колючей проволокой" }, { "id": "fbs", "name": "Бетонные блоки" }] }),
    guardTower: spec2({ "name": "Вышка наблюдения", "shape": "point", "layer": "structures", "tab": "towers", "defaults": { "length": 4, "width": 4, "height": 7 }, "fields": { "height": { "label": "Высота площадки, м", "min": 4, "max": 14 } }, "note": "", "variantLabel": "Вид", "variants": [{ "id": "steel", "name": "Вышка охраны: стальная" }, { "id": "wood", "name": "Вышка охраны: деревянная" }] }),
    containers: spec2({ "name": "Контейнеры", "shape": "point", "layer": "structures", "tab": "industrial", "variantLabel": "Тип", "variants": [{ "id": "c40", "name": "Контейнеры 40 футов" }, { "id": "c20", "name": "Контейнеры 20 футов" }, { "id": "mix", "name": "Терминал: стопки разной высоты" }, { "id": "reefer", "name": "Рефрижераторные контейнеры" }, { "id": "tank", "name": "Танк-контейнеры" }], "defaults": { "length": 12.2, "width": 2.5, "height": 2.6, "tiers": 1 }, "fields": { "tiers": { "label": "Ярусов", "min": 1, "max": 6 }, "length": { "label": "Длина площадки, м", "min": 6.1, "max": 80 }, "width": { "label": "Ширина площадки, м", "min": 2.5, "max": 30 } }, "hasColor": true, "colorLabel": "Единый цвет", "note": "Увеличьте площадку, чтобы собрать терминал." }),
    stalinTower: spec2({ "name": "Сталинская высотка", "shape": "point", "layer": "structures", "tab": "public", "variantLabel": "Здание", "variants": [{ "id": "mgu", "name": "Сталинская высотка: главное здание МГУ" }, { "id": "kotel", "name": "Сталинская высотка: на Котельнической", "set": { "length": 120, "height": 165 } }, { "id": "mid", "name": "Сталинская высотка: МИД", "set": { "length": 100, "height": 160 } }], "defaults": { "length": 180, "width": 60, "height": 220 }, "fields": { "length": { "label": "Длина, м", "min": 70, "max": 300 }, "width": { "label": "Ширина, м", "min": 30, "max": 100 }, "height": { "label": "Высота, м", "min": 80, "max": 260 } }, "hasColor": true, "colorLabel": "Цвет стен", "note": "Декоративный объект: население не считается." }),
    dacha: spec2({ "name": "Дача", "shape": "point", "layer": "yards", "tab": "residential", "variantLabel": "Вид", "variants": [{ "id": "board", "name": "Дача: щитовой домик" }, { "id": "frame", "name": "Дача: дом-шалаш", "set": { "length": 7, "width": 6 } }, { "id": "wagon", "name": "Дача из вагончика", "set": { "length": 8, "width": 3 } }, { "id": "modern", "name": "Дача: современный дом", "set": { "length": 10, "width": 7 } }, { "id": "greenhouse", "name": "Дачная теплица", "set": { "length": 6, "width": 3 } }], "defaults": { "length": 7, "width": 5, "height": 5 }, "fields": { "length": { "label": "Длина, м", "min": 4, "max": 16 }, "width": { "label": "Ширина, м", "min": 2.5, "max": 10 } }, "hasColor": true, "colorLabel": "Цвет стен", "accentLabel": "Цвет крыши", "note": "Дачные постройки: население не считается." }),
    military: spec2({ "name": "Военный объект", "shape": "point", "layer": "structures", "tab": "public", "variantLabel": "Вид", "variants": [{ "id": "barracks", "name": "Военная казарма", "set": { "length": 36, "width": 12 } }, { "id": "gate", "name": "Ворота воинской части", "set": { "length": 8, "width": 1.2 } }, { "id": "hangar", "name": "Арочный ангар", "set": { "length": 30, "width": 18 } }, { "id": "tent", "name": "Армейская палатка", "set": { "length": 9, "width": 5 } }, { "id": "truck", "name": "Армейский грузовик", "set": { "length": 8.6, "width": 2.8 } }], "defaults": { "length": 36, "width": 12, "height": 8 }, "fields": { "length": { "label": "Длина, м", "min": 4, "max": 80 }, "width": { "label": "Ширина, м", "min": 1, "max": 40 } }, "hasColor": true, "colorLabel": "Цвет", "note": "Декоративный объект: население не считается." }),
    zoneNpp: spec2({
      name: "Чернобыльская АЭС",
      shape: "point",
      layer: "structures",
      tab: "industrial",
      variantLabel: "Вид",
      variants: [
        { id: "shelter", name: "Чернобыльская АЭС: объект «Укрытие» и труба ВТ-2" },
        { id: "blocks", name: "Чернобыльская АЭС: энергоблоки без укрытия" }
      ],
      defaults: { length: 260, width: 150, height: 70 },
      fields: { length: f("Длина площадки, м", 120, 600), width: f("Ширина площадки, м", 70, 400), height: height(30, 120, "Высота реакторного здания, м") },
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет полос трубы",
      note: "Длинный машинный зал, реакторный блок, красно-белая труба (в два с лишним раза выше здания), галереи, резервуары и открытое распредустройство."
    }),
    // ---------- обновление 1.4: дорожное оборудование ----------
    parkingMark: spec2({
      name: "Разметка стоянки",
      shape: "point",
      layer: "structures",
      tab: "transport",
      variantLabel: "Вид",
      variants: [
        { id: "perp", name: "Разметка стоянки: поперёк" },
        { id: "angled", name: "Разметка стоянки: ёлочкой" },
        { id: "parallel", name: "Разметка стоянки: вдоль бордюра", set: { length: 30, width: 2.5 } },
        { id: "disabled", name: "Разметка стоянки: для инвалидов", set: { length: 7.2 } }
      ],
      defaults: { length: 15.6, width: 5, height: 0.1 },
      fields: { length: f("Длина ряда, м", 3, 200), width: f("Глубина места, м", 2, 8) },
      note: "Ставится на дорогу или площадку. Поворот — кнопкой или клавишей R."
    }),
    trafficLight: spec2({
      name: "Светофор",
      shape: "point",
      layer: "structures",
      tab: "transport",
      variantLabel: "Вид",
      variants: [
        { id: "cross4", name: "Светофор: перекрёсток (4 стороны)", set: { length: 22, width: 22 } },
        { id: "single", name: "Светофор: одиночный на столбе", set: { length: 1.2, width: 1.2 } },
        { id: "ped", name: "Светофор: пешеходный переход", set: { length: 14, width: 1.2, height: 3.2 } }
      ],
      defaults: { length: 22, width: 22, height: 4.5, spacing: 25, beach: 0, tiers: 1 },
      fields: { length: f("Размер по оси X между столбами, м", 1, 60), width: f("Размер по оси Y между столбами, м", 1, 60), height: height(3, 8, "Высота столба, м"), spacing: f("Зелёный сигнал, с", 5, 120), beach: f("Сдвиг цикла, с (для «зелёной волны»)", 0, 100) },
      align: "junction",
      note: "Поставьте рядом с перекрёстком: светофор сам встанет в его центр и развернётся по главной дороге. Две фазы: пока на одной дороге зелёный, на другой красный; зелёный мигает, затем жёлтый; перед включением зелёного — красный с жёлтым. Для пешеходов горит встречная фаза."
    }),
    speedBump: point("Лежачий полицейский", "structures", "transport", [7, 0.9, 0.1], { l: [2, 30, "Длина поперёк дороги, м"], w: [0.5, 3, "Ширина, м"] }, {
      align: "onRoad",
      note: "Ставится на дорогу, сам разворачивается поперёк и растягивается на ширину проезжей части. Рядом поставьте знак «Искусственная неровность»."
    }),
    crosswalk: spec2({
      name: "Пешеходный переход",
      shape: "point",
      layer: "structures",
      tab: "transport",
      variantLabel: "Вид",
      variants: [
        { id: "zebra", name: "Пешеходный переход: «зебра» (разметка 1.14.1)" },
        { id: "signed", name: "Пешеходный переход: «зебра» со знаками 5.19.1 и 5.19.2" },
        { id: "raised", name: "Пешеходный переход: приподнятый («лежачий полицейский»)" }
      ],
      defaults: { length: 7, width: 4, height: 2.6 },
      fields: { length: f("Ширина дороги, м", 2, 40), width: f("Ширина перехода, м", 2.5, 8) },
      align: "onRoad",
      note: "Ставится на дорогу, сам разворачивается поперёк и растягивается на ширину проезжей части."
    }),
    townSign: spec2({
      name: "Знак въезда в населённый пункт",
      shape: "point",
      layer: "structures",
      tab: "transport",
      variantLabel: "Вид",
      variants: [
        { id: "white", name: "Знак «Начало населённого пункта» (белый, 5.22)" },
        { id: "blue", name: "Знак «Начало населённого пункта» (синий, 5.23.1)" },
        { id: "stela", name: "Въездная стела с названием", set: { length: 9, width: 1.4, height: 5 } }
      ],
      defaults: { length: 2.6, width: 0.5, height: 3.4, sign: "" },
      fields: { height: height(2.5, 8, "Высота знака, м") },
      signLabel: "Название населённого пункта",
      signDefault: "city",
      align: "roadFacing",
      note: "Ставится у дороги и поворачивается к едущим по ней; с обратной стороны — знак окончания населённого пункта. Название берётся из названия вашего города."
    }),
    roadBoard: spec2({
      name: "Дорожная вывеска (указатель)",
      shape: "point",
      layer: "structures",
      tab: "transport",
      variantLabel: "Вид",
      variants: [
        { id: "green", name: "Указатель на магистрали (зелёный)" },
        { id: "blue", name: "Указатель в населённом пункте (синий)" }
      ],
      defaults: { length: 5, width: 0.5, height: 6, sign: "МОСКВА 120 КМ" },
      fields: { length: f("Ширина щита, м", 2, 16), height: height(3, 9, "Высота установки, м") },
      signLabel: "Текст на указателе",
      align: "roadFacing",
      note: "Щит на двух стойках, повёрнут к едущим по дороге."
    }),
    // ---------- обновление 1.4: дома по референсам ----------
    refBlock9: spec2({
      name: "Дом с надписью",
      shape: "point",
      layer: "yards",
      tab: "residential",
      variantLabel: "Состояние дома",
      variants: [
        { id: "worn-live", name: "Дом с надписью" },
        { id: "worn", name: "Дом с надписью: заброшенный" }
      ],
      defaults: { length: 48, width: 13, height: 25.2, sign: "ВСЁ БУДЕТ ХОРОШО!", street: "ул. Центральная", houseNo: "1", spacing: 12, beach: 4, density: 0.5 },
      fields: { length: f("Длина, м", 12, 300), width: f("Ширина, м", 9, 30), height: height(6, 120, "Высота, м (около 2,8 м на этаж)"), spacing: f("Ширина баннера, м", 1, 300), beach: f("Высота баннера, м", 1, 120), density: f("Положение баннера по высоте, %", 0.1, 0.95) },
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет акцентных вставок",
      walls: true,
      signLabel: "Светодиодная надпись на крыше",
      ledSign: true,
      address: true,
      banner: true,
      note: "Девятиэтажка: этажи, окна, балконы и подъезды растут вместе с размерами. Новый жилой вид — чистый фасад; заброшенный — мрачный, облупленный, с заколоченными окнами. Декоративный объект: население не считается."
    }),
    refStalin3: spec2({
      name: "Шлаковый дом",
      shape: "point",
      layer: "yards",
      tab: "residential",
      variantLabel: "Состояние дома",
      variants: [
        { id: "ruin-live", name: "Шлаковый дом" },
        { id: "ruin", name: "Шлаковый дом: заброшенный" }
      ],
      defaults: { length: 36, width: 14, height: 11.4, sign: "", street: "ул. Центральная", houseNo: "2", spacing: 10, beach: 3.5, density: 0.5 },
      fields: { length: f("Длина, м", 14, 200), width: f("Ширина, м", 10, 24), height: height(4, 60, "Высота стен, м (около 3,8 м на этаж)"), spacing: f("Ширина баннера, м", 1, 300), beach: f("Высота баннера, м", 1, 120), density: f("Положение баннера по высоте, %", 0.1, 0.95) },
      hasColor: true,
      colorLabel: "Цвет штукатурки",
      accentLabel: "Цвет кровли",
      walls: true,
      signLabel: "Светодиодная надпись на крыше",
      ledSign: true,
      address: true,
      banner: true,
      note: "Дом из шлакоблоков с вальмовой крышей, подъездами и балконами. Этажи, окна и подъезды растут вместе с размерами. Декоративный объект: население не считается."
    }),
    refStripe10: spec2({
      name: "Панельная девятиэтажка с полосами",
      shape: "point",
      layer: "yards",
      tab: "residential",
      variantLabel: "Состояние дома",
      variants: [
        { id: "stripe-live", name: "Панельная девятиэтажка с полосами" },
        { id: "stripe", name: "Панельная девятиэтажка с полосами: заброшенная" }
      ],
      defaults: { length: 66, width: 12, height: 25.2, sign: "", street: "ул. Центральная", houseNo: "3", spacing: 14, beach: 4.5, density: 0.5 },
      fields: { length: f("Длина, м", 12, 300), width: f("Ширина, м", 9, 30), height: height(6, 120, "Высота, м (около 2,8 м на этаж)"), spacing: f("Ширина баннера, м", 1, 300), beach: f("Высота баннера, м", 1, 120), density: f("Положение баннера по высоте, %", 0.1, 0.95) },
      hasColor: true,
      colorLabel: "Цвет панелей",
      accentLabel: "Цвет полос",
      walls: true,
      signLabel: "Светодиодная надпись на крыше",
      ledSign: true,
      address: true,
      banner: true,
      note: "Типовая российская панелька: полосы, остеклённые лоджии, подъезды с козырьками. Этажи, окна и подъезды растут вместе с размерами. Баннеры можно повесить с любой стороны. Декоративный объект: население не считается."
    }),
    // ---------- модели домов и машины из файлов ----------
    refSeries: spec2({
      name: "Дома по референсам",
      shape: "point",
      layer: "yards",
      tab: "residential",
      variantLabel: "Дом",
      variants: [
        { id: "book", name: "Дом-книга", set: { length: 110, width: 34, height: 60, beach: 0 } },
        { id: "ship", name: "Дом-корабль", set: { length: 120, width: 18, height: 48, beach: 4 } }
      ],
      defaults: { length: 120, width: 18, height: 48, sign: "" },
      fields: { length: f("Длина, м", 20, 400), width: f("Ширина, м", 10, 60), height: height(12, 200), beach: f("Подъезды дома-корабля (0 — убрать)", 0, 8) },
      signLabel: "Вывеска (дом-книга)",
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет огней",
      walls: true,
      note: "При растягивании добавляются этажи и окна. Приносит баллы в рейтинге как жилой дом."
    }),
    modelHouse: spec2({
      name: "Дом «Флагман»",
      shape: "point",
      layer: "yards",
      tab: "residential",
      variantLabel: "Модель",
      variants: [
        { id: "panel70", name: "Панельный дом 1970-х, 5 этажей «Флагман»", set: { length: 70.5, width: 15, height: 16 } }
      ],
      defaults: { length: 70.5, width: 15, height: 16 },
      fields: { length: f("Длина, м", 10, 500), width: f("Ширина, м", 6, 40), height: height(8, 90) },
      hasColor: true,
      colorLabel: "Цвет стен",
      note: "При изменении размеров добавляются или убираются этажи и секции. Декоративный объект: население не считается."
    }),
    modelCar: spec2({
      name: "Автомобиль «Флагман»",
      shape: "point",
      layer: "yards",
      tab: "transport",
      variantLabel: "Модель",
      variants: [{ id: "vaz2103", name: "ВАЗ-2103 «Жигули» «Флагман»" }],
      defaults: { length: 4.12, width: 1.62, height: 1.44, sign: "А000АА78" },
      fields: {},
      signLabel: "Госномер (буква, 3 цифры, 2 буквы, регион): А123ВС78",
      hasColor: true,
      colorLabel: "Цвет кузова"
    }),
    car: point("Автомобиль", "yards", "transport", [4.2, 1.75, 1.5], {}, {
      hasColor: true,
      variantLabel: "Кузов",
      variants: [
        { id: "sedan", name: "ВАЗ-2101 «Копейка»", set: { length: 4.07, width: 1.61, height: 1.44 } },
        { id: "hatch", name: "ВАЗ-2109 «Девятка»", set: { length: 4, width: 1.65, height: 1.4 } },
        { id: "van", name: "УАЗ-452 «Буханка»", set: { length: 4.4, width: 1.95, height: 2.1 } },
        { id: "bus", name: "Автобус ПАЗ («Пазик»)", set: { length: 7, width: 2.5, height: 2.95 } },
        { id: "truck", name: "Грузовик с фургоном", set: { length: 7, width: 2.4, height: 3 } }
      ]
    }),
    // ---------- вышки, столбы, ЛЭП ----------
    guyedMast: point("Радиомачта на растяжках", "structures", "towers", [3, 3, 215], { h: [20, 550], l: [0.8, 12, "Сторона ствола, м"] }, {
      square: true,
      note: "Решётчатый ствол в красно-белую полосу на оттяжках. Высота задаётся любая."
    }),
    radioCenter: spec2({
      name: "Радиоцентр: ряд мачт",
      shape: "line",
      layer: "structures",
      tab: "towers",
      defaults: { height: 215, spacing: 260, width: 3 },
      fields: { height: height(20, 550, "Высота мачт, м"), spacing: f("Расстояние между мачтами, м", 40, 1e3) },
      note: "Мачты с оттяжками и антенными полотнами между вершинами."
    }),
    latticeTower: point("Телебашня решётчатая", "structures", "towers", [26, 26, 150], { h: [20, 450], l: [4, 90, "Основание, м"] }, { square: true }),
    shukhov: point("Шуховская башня", "structures", "towers", [30, 30, 90], { h: [20, 200], l: [8, 70, "Основание, м"] }, { square: true }),
    tvTower: point("Телебашня бетонная", "structures", "towers", [34, 34, 320], { h: [80, 560], l: [12, 80, "Основание, м"] }, { square: true }),
    cellTower: point("Вышка сотовой связи", "structures", "towers", [4, 4, 40], { h: [10, 90] }, { square: true }),
    lamp: point("Фонарь", "structures", "towers", [1.6, 1.6, 9], { h: [2.5, 40] }, {
      square: true,
      variantLabel: "Вид",
      variants: [{ id: "cobra", name: "Уличный на бетонной опоре", set: { height: 9 } }, { id: "modern", name: "Современный", set: { height: 8 } }, { id: "park", name: "Парковый", set: { height: 4 } }, { id: "floodlight", name: "Мачта освещения", set: { height: 24 } }]
    }),
    lampLine: spec2({
      name: "Ряд фонарей",
      shape: "line",
      layer: "structures",
      tab: "towers",
      canCurve: true,
      variantLabel: "Вид",
      variants: [{ id: "cobra", name: "Уличные на бетонных опорах", set: { height: 9, spacing: 30 } }, { id: "modern", name: "Современные", set: { height: 8, spacing: 28 } }, { id: "park", name: "Парковые", set: { height: 4, spacing: 14 } }],
      defaults: { height: 9, spacing: 30, width: 1.5 },
      fields: { height: height(2.5, 40), spacing: f("Шаг опор, м", 5, 100) }
    }),
    utilityLine: spec2({
      name: "Столбы с проводами",
      shape: "line",
      layer: "structures",
      tab: "towers",
      variantLabel: "Опоры",
      variants: [{ id: "wood", name: "Деревянные столбы", set: { height: 8, spacing: 28 } }, { id: "concrete", name: "Бетонные опоры", set: { height: 10, spacing: 35 } }, { id: "phone", name: "Столбы связи (много проводов)", set: { height: 7, spacing: 30 } }],
      defaults: { height: 10, spacing: 35, width: 2 },
      fields: { height: height(4, 25), spacing: f("Пролёт, м", 8, 120) }
    }),
    powerLine: spec2({
      name: "ЛЭП",
      shape: "line",
      layer: "structures",
      tab: "towers",
      variantLabel: "Класс линии",
      variants: [
        { id: "kv35", name: "ЛЭП 35 кВ", set: { height: 18, spacing: 150, width: 9 } },
        { id: "kv110", name: "ЛЭП 110 кВ", set: { height: 28, spacing: 220, width: 11 } },
        { id: "kv330", name: "ЛЭП 330 кВ («рюмка»)", set: { height: 38, spacing: 320, width: 22 } },
        { id: "kv500", name: "ЛЭП 500 кВ (портальные опоры)", set: { height: 32, spacing: 360, width: 30 } }
      ],
      defaults: { height: 28, spacing: 220, width: 11 },
      fields: { height: height(10, 120, "Высота опор, м"), spacing: f("Пролёт между опорами, м", 40, 600) },
      note: "Опоры стоят в углах линии и через заданный пролёт; провода провисают."
    }),
    // ---------- промышленные конструкции ----------
    pipeRack: spec2({
      name: "Эстакада с трубами",
      shape: "line",
      layer: "structures",
      tab: "industrial",
      defaults: { height: 6, width: 4, spacing: 9, tiers: 2 },
      fields: { height: height(2.5, 25, "Высота нижнего яруса, м"), width: f("Ширина, м", 1.2, 14), tiers: f("Ярусов труб", 1, 4), spacing: f("Шаг опор, м", 4, 24) }
    }),
    heatPipe: spec2({
      name: "Теплотрасса",
      shape: "line",
      layer: "structures",
      tab: "industrial",
      defaults: { height: 1.2, width: 1.8, spacing: 70 },
      fields: { height: height(0.4, 8), width: f("Ширина (две трубы), м", 0.8, 5), spacing: f("Шаг П-образных компенсаторов, м", 25, 300) },
      note: "Серебристые трубы на опорах с П-образными компенсаторами."
    }),
    conveyor: spec2({
      name: "Конвейерная галерея",
      shape: "line",
      layer: "structures",
      tab: "industrial",
      defaults: { height: 18, width: 3.6, spacing: 18 },
      fields: { height: height(3, 70, "Высота в конце, м"), width: f("Ширина, м", 2, 8), spacing: f("Шаг опор, м", 8, 40) },
      note: "Наклонная крытая галерея: поднимается от первой точки к последней."
    }),
    craneTrestle: spec2({
      name: "Крановая эстакада",
      shape: "line",
      layer: "structures",
      tab: "industrial",
      defaults: { height: 10, width: 20, spacing: 12 },
      fields: { height: height(4, 35), width: f("Пролёт крана, м", 6, 45), spacing: f("Шаг колонн, м", 6, 24) }
    }),
    gantryCrane: point("Козловой кран", "structures", "industrial", [26, 9, 14], { l: [10, 60, "Пролёт, м"], h: [6, 40] }),
    towerCrane: point("Башенный кран", "structures", "industrial", [40, 6, 45], { l: [15, 80, "Вылет стрелы, м"], h: [15, 120] }),
    chimney: point("Заводская труба", "structures", "industrial", [7, 7, 80], { h: [10, 420], l: [1.2, 30, "Диаметр у земли, м"] }, {
      square: true,
      variantLabel: "Материал",
      variants: [{ id: "striped", name: "Железобетонная полосатая" }, { id: "brick", name: "Кирпичная" }, { id: "steel", name: "Металлическая на растяжках" }]
    }),
    coolingTower: point("Градирня", "structures", "industrial", [50, 50, 70], { h: [20, 180], l: [20, 140, "Диаметр основания, м"] }, { square: true }),
    waterTower: point("Водонапорная башня", "structures", "industrial", [5, 5, 22], { h: [8, 60] }, {
      square: true,
      variantLabel: "Вид",
      variants: [{ id: "rozhnovsky", name: "Башня Рожновского (стальная)" }, { id: "brick", name: "Кирпичная с баком" }]
    }),
    silo: point("Силосы", "structures", "industrial", [24, 8, 24], { l: [6, 120], w: [3, 20, "Диаметр силоса, м"], h: [5, 70] }, { note: "Чем длиннее, тем больше силосов в ряду." }),
    tank: point("Резервуар", "structures", "industrial", [20, 20, 12], { h: [2, 30], l: [4, 90, "Диаметр, м"] }, { square: true }),
    excavator: point("Экскаватор", "structures", "industrial", [9, 3.4, 3.6]),
    dumpTruck: point("Самосвал", "structures", "industrial", [8, 2.8, 3.2], {}, { hasColor: true }),
    // ---------- торговля и услуги ----------
    mall: spec2({
      name: "Торговый центр",
      shape: "point",
      layer: "commerce",
      tab: "trade",
      variantLabel: "Архитектура",
      variants: [
        { id: "modern", name: "Современный из фасадных панелей" },
        { id: "glass", name: "Стеклянный" },
        { id: "wave", name: "С волнистой крышей" },
        { id: "hyper", name: "Гипермаркет-«коробка»" },
        { id: "brick", name: "Кирпичный в стиле лофт" }
      ],
      defaults: { length: 80, width: 45, height: 15, tiers: 3, density: 0.55, sign: "ТЦ «РАДУГА»" },
      fields: {
        length: f("Длина, м", 14, 400),
        width: f("Ширина, м", 10, 250),
        height: height(4, 80, "Высота стен, м"),
        tiers: f("Этажей", 1, 12),
        density: f("Остекление фасада, %", 0.05, 1)
      },
      roofs: [{ id: "flat", name: "Плоская" }, { id: "wave", name: "Волна" }, { id: "arch", name: "Арочная" }, { id: "gable", name: "Двускатная" }, { id: "skylight", name: "Плоская со стеклянными фонарями" }],
      signLabel: "Название на фасаде",
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет отделки и кровли",
      walls: true,
      note: "Меняйте архитектуру, крышу, этажность, остекление и цвета. Сложную форму соберите из нескольких корпусов."
    }),
    shop: spec2({
      name: "Магазин",
      shape: "point",
      layer: "commerce",
      tab: "trade",
      variantLabel: "Вид магазина",
      variants: [
        { id: "grocery", name: "Продуктовый у дома", set: { sign: "ПРОДУКТЫ «РОДНОЙ»" } },
        { id: "discounter", name: "Дискаунтер", set: { sign: "КОПИЛКА · ДИСКАУНТЕР" } },
        { id: "super", name: "Супермаркет", set: { sign: "СУПЕРМАРКЕТ «КАЛИНКА»" } },
        { id: "gastronom", name: "Советский гастроном", set: { sign: "ГАСТРОНОМ" } },
        { id: "pharmacy", name: "Аптека", set: { sign: "АПТЕКА" } },
        { id: "bakery", name: "Пекарня", set: { sign: "ПЕКАРНЯ «КАРАВАЙ»" } },
        { id: "flowers", name: "Цветы", set: { sign: "ЦВЕТЫ 24" } },
        { id: "hardware", name: "Стройматериалы", set: { sign: "СТРОЙМАТЕРИАЛЫ" } }
      ],
      defaults: { length: 26, width: 15, height: 4.8, density: 0.7, sign: "ПРОДУКТЫ «РОДНОЙ»" },
      fields: { length: f("Длина, м", 6, 120), width: f("Ширина, м", 5, 70), height: height(3, 14), density: f("Витрины, %", 0.05, 1) },
      roofs: [{ id: "flat", name: "Плоская" }, { id: "gable", name: "Двускатная" }],
      signLabel: "Вывеска",
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет вывески",
      walls: true,
      align: "road"
    }),
    fastfood: spec2({
      name: "Быстрое питание",
      shape: "point",
      layer: "commerce",
      tab: "trade",
      variantLabel: "Заведение",
      variants: [
        { id: "burger", name: "Бургерная", set: { sign: "БУРГЕРНАЯ «БУЛКА»" } },
        { id: "chicken", name: "Ресторан «курочка»", set: { sign: "ХРУСТЯЩАЯ КУРОЧКА" } },
        { id: "grill", name: "Придорожный гриль", set: { sign: "ГРИЛЬ-ЭКСПРЕСС" } },
        { id: "coffee", name: "Кофейня", set: { sign: "КОФЕЙНЯ «ЗЁРНЫШКО»" } },
        { id: "shawarma", name: "Шаурма", set: { sign: "ШАУРМА" } }
      ],
      defaults: { length: 24, width: 18, height: 4.6, sign: "БУРГЕРНАЯ «БУЛКА»" },
      fields: { length: f("Длина участка, м", 7, 60), width: f("Глубина участка, м", 6, 45), height: height(2.8, 10) },
      signLabel: "Вывеска",
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Фирменный цвет",
      walls: true,
      align: "road",
      note: "На большом участке появляются летняя веранда, рекламная стела и окно выдачи для машин."
    }),
    service: spec2({
      name: "Услуги",
      shape: "point",
      layer: "commerce",
      tab: "trade",
      variantLabel: "Вид",
      variants: [
        { id: "tire", name: "Шиномонтаж", set: { sign: "ШИНОМОНТАЖ 24" } },
        { id: "auto", name: "Автосервис", set: { sign: "АВТОСЕРВИС" } },
        { id: "wash", name: "Автомойка", set: { sign: "АВТОМОЙКА" } },
        { id: "parts", name: "Автозапчасти", set: { sign: "АВТОЗАПЧАСТИ" } },
        { id: "repair", name: "Мелкий ремонт", set: { sign: "РЕМОНТ ОБУВИ · КЛЮЧИ" } },
        { id: "market", name: "Торговые павильоны", set: { sign: "МИНИ-РЫНОК" } }
      ],
      defaults: { length: 18, width: 13, height: 4.2, sign: "ШИНОМОНТАЖ 24" },
      fields: { length: f("Длина, м", 5, 80), width: f("Глубина участка, м", 5, 40), height: height(2.6, 9) },
      signLabel: "Вывеска",
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет вывески",
      align: "road",
      note: "Чем длиннее здание, тем больше боксов или павильонов."
    }),
    shawarmaTent: spec2({
      name: "Палатка с шаурмой",
      shape: "point",
      layer: "commerce",
      tab: "trade",
      variantLabel: "Вид",
      variants: [
        { id: "classic", name: "Палатка с шаурмой: арочный навес, окно выдачи, меню" },
        { id: "small", name: "Палатка с шаурмой: малая", set: { length: 4.8, width: 2.8, height: 2.5 } }
      ],
      defaults: { length: 7.2, width: 3.6, height: 2.6, sign: "ШАУРМА", welcome: "Добро пожаловать!", bye: "Приятного аппетита!", caption: "БУРГЕРЫ · СВЕЖАЯ ВЫПЕЧКА · НАПИТКИ", menu: "Шаурма свиная — 220\nШаурма куриная — 170\nЛюля-кебаб — 180\nГиро — 150\nХачапури — 70\nСамса — 70\nХот-дог — 80\nГамбургер — 80\nЧай — 30\nКофе — 35" },
      fields: { length: f("Длина, м", 3.6, 14), width: f("Ширина, м", 2.4, 6), height: height(2.2, 3.6, "Высота стен, м") },
      signLabel: "Название на вывеске",
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет навеса",
      align: "road",
      note: "Своё название, подпись и меню с ценами; картинки на торцах, задней стенке и нижних панелях (проходят проверку модератором). Ставится у дороги: окнами к проезжей части."
    }),
    gasStationPro: spec2({
      name: "АЗС улучшенная",
      shape: "point",
      layer: "commerce",
      tab: "trade",
      variantLabel: "Вид",
      variants: [
        { id: "modern", name: "АЗС улучшенная: навес, магазин, ценовая стела" },
        { id: "compact", name: "АЗС улучшенная: малая", set: { length: 44, width: 34 } }
      ],
      defaults: { length: 64, width: 46, height: 5.6, sign: "АЗС" },
      fields: { length: f("Длина участка, м", 30, 150), width: f("Глубина участка, м", 24, 100), height: height(4.5, 8, "Высота навеса, м") },
      signLabel: "Название",
      hasColor: true,
      colorLabel: "Цвет здания",
      accentLabel: "Фирменный цвет",
      align: "road",
      note: "Навес с подсвеченной кромкой, острова с колонками, магазин со стеклянным фасадом, ценовая стела, резервуары и фонари. Ставится рядом с дорогой: сама разворачивается и встаёт въездами к проезжей части. Машин на участке нет."
    }),
    gasStation: spec2({
      name: "Заправка (АЗС)",
      shape: "point",
      layer: "commerce",
      tab: "trade",
      defaults: { length: 44, width: 28, height: 5.6, sign: "АЗС «СЕВЕРНАЯ»" },
      fields: { length: f("Длина участка, м", 26, 90), width: f("Глубина участка, м", 20, 60), height: height(4.2, 9, "Высота навеса, м") },
      signLabel: "Название",
      accentLabel: "Цвет навеса",
      align: "road",
      note: "Поставьте рядом с дорогой: заправка сама развернётся и пристроится въездами к проезжей части."
    }),
    // ---------- спорт ----------
    icePalace: spec2({
      name: "Хоккейный дворец",
      shape: "point",
      layer: "commerce",
      tab: "sport",
      variantLabel: "Архитектура",
      variants: [{ id: "classic", name: "Советский с пилонами" }, { id: "vault", name: "С арочной крышей" }, { id: "glass", name: "С остеклённым фойе" }],
      defaults: { length: 84, width: 54, height: 15, sign: "ЛЕДОВЫЙ ДВОРЕЦ «КРИСТАЛЛ»" },
      fields: { length: f("Длина, м", 36, 220), width: f("Ширина, м", 24, 140), height: height(8, 45) },
      roofs: [{ id: "flat", name: "Плоская с карнизом" }, { id: "arch", name: "Арочная" }, { id: "wave", name: "Волна" }],
      signLabel: "Название на здании",
      hasColor: true,
      colorLabel: "Цвет стен",
      accentLabel: "Цвет отделки",
      walls: true
    }),
    yardField: spec2({
      name: "Дворовый стадион",
      shape: "point",
      layer: "commerce",
      tab: "sport",
      variantLabel: "Вид",
      variants: [{ id: "dirt", name: "Грунтовое поле с сеткой" }, { id: "boards", name: "Коробка с деревянными бортами" }, { id: "turf", name: "Искусственный газон" }],
      defaults: { length: 32, width: 19, height: 3 },
      fields: { length: f("Длина, м", 14, 70), width: f("Ширина, м", 9, 45), height: height(0.8, 6, "Высота ограждения, м") },
      signLabel: "Табличка у входа"
    }),
    stadium: spec2({
      name: "Футбольный стадион",
      shape: "point",
      layer: "commerce",
      tab: "sport",
      variantLabel: "Вид",
      variants: [{ id: "city", name: "Городской с беговыми дорожками" }, { id: "arena", name: "Футбольная арена под крышей" }, { id: "small", name: "Малый с одной трибуной" }],
      defaults: { length: 170, width: 125, height: 9, sign: "СТАДИОН «ТРУД»" },
      fields: { length: f("Длина, м", 70, 340), width: f("Ширина, м", 50, 260), height: height(2.5, 45, "Высота трибун, м") },
      signLabel: "Название над входом",
      hasColor: true,
      colorLabel: "Цвет стен и конструкций",
      accentLabel: "Цвет сидений"
    }),
    // ---------- железнодорожная станция ----------
    railStation: spec2({
      name: "Станция ЖД (платформа)",
      shape: "point",
      layer: "commerce",
      tab: "transport",
      variantLabel: "Вид",
      variants: [{ id: "pavilion", name: "С навесом и павильоном кассы" }, { id: "canopy", name: "С длинным навесом" }, { id: "bare", name: "Только платформа" }],
      defaults: { length: 200, width: 6, height: 1.1, sign: "БЕРЁЗКИ" },
      fields: { length: f("Длина платформы, м", 40, 600), width: f("Ширина платформы, м", 3.5, 16), height: height(0.3, 1.6, "Высота платформы, м") },
      signLabel: "Название станции",
      align: "rail",
      note: "Поставьте рядом с путями: платформа сама встанет вдоль них. Название появляется на табличках по всей длине."
    })
  };
  for (const t of ["ostankino", "moscowCity", "stalinTower", "refSeries"]) {
    const s2 = FEATURE_SPECS[t];
    s2.defaults = { ...s2.defaults, spacing: 1, density: 0.7, tiers: 1 };
    s2.fields = { ...s2.fields, spacing: f("Скорость подсветки", 0.3, 4), density: f("Яркость подсветки", 0.1, 1) };
  }
  var isFeatureType = (v) => typeof v === "string" && Object.prototype.hasOwnProperty.call(FEATURE_SPECS, v);
  var specOf = (type) => FEATURE_SPECS[type];
  function preset(type, variant = "", over = {}) {
    var _a, _b, _c, _d, _e, _f, _g;
    const s2 = specOf(type);
    const v = (_c = (_a = s2.variants) == null ? void 0 : _a.find((x) => x.id === variant)) != null ? _c : (_b = s2.variants) == null ? void 0 : _b[0];
    const key = (_d = over.key) != null ? _d : variant;
    return {
      id: key ? `ft:${type}:${key}` : `ft:${type}`,
      type,
      variant: (_e = v == null ? void 0 : v.id) != null ? _e : "",
      tab: s2.tab,
      shape: s2.shape,
      name: (_f = over.name) != null ? _f : variant && v ? v.name : s2.name,
      params: { ...s2.defaults, ...v == null ? void 0 : v.set, ...over.params },
      note: (_g = over.note) != null ? _g : s2.note
    };
  }
  var each = (type, names) => specOf(type).variants.filter((v) => !v.id.endsWith("-live")).map((v) => preset(type, v.id, names ? { name: names(v) } : {}));
  var FEATURE_PRESETS = [
    ...each("izba"),
    ...each("zoneHouse1"),
    ...each("zoneSlab"),
    ...each("zoneRuin"),
    ...each("dachaPlot"),
    ...each("tree"),
    ...each("forest"),
    preset("treeRow", "linden", { name: "Аллея (ряд деревьев)" }),
    preset("river"),
    preset("river", "", { key: "creek", name: "Речушка", params: { width: 8, beach: 1.5 } }),
    preset("lake"),
    preset("lake", "", { key: "pond", name: "Пруд без песка", params: { beach: 0 } }),
    preset("sand"),
    preset("quarry"),
    preset("sandPile"),
    ...each("meadow"),
    ...each("field"),
    ...each("surface"),
    ...each("path"),
    preset("playgroundSoviet"),
    preset("playgroundModern"),
    ...["sandbox", "mushroom", "swing", "slide", "rocket", "carousel", "climber", "workout", "hockey", "bench", "gazebo", "domino", "carpetRack", "laundry", "flowerbed", "rakushka"].map((t) => preset(t)),
    preset("newYearTree"),
    preset("kgPavilion"),
    preset("billboard"),
    preset("well"),
    ...each("manhole"),
    ...each("gate"),
    preset("house16"),
    preset("flowers"),
    ...each("yardExtra"),
    ...each("roadSign", (v) => `Знак «${v.name}»`),
    ...each("trash", (v) => v.id === "site" ? v.name : `Помойка: ${v.name.toLowerCase()}`),
    ...each("garage", (v) => `Гараж ${v.name.toLowerCase()}`),
    ...each("garageRow", (v) => `Гаражи ${v.name.toLowerCase()}`),
    preset("kiosk"),
    preset("garageCoop"),
    ...each("refSeries"),
    ...each("modelHouse"),
    ...each("modelCar"),
    ...each("car"),
    ...each("fence"),
    preset("guyedMast", "", { key: "rc9", name: "Радиомачта типа РЦ-9", params: { height: 215 } }),
    preset("radioCenter", "", { key: "rc9", name: "Радиоцентр типа РЦ-9 (ряд мачт)" }),
    preset("latticeTower"),
    preset("shukhov"),
    preset("tvTower"),
    preset("cellTower"),
    ...each("duga", (v) => v.id === "rusty" ? "Дуга: заброшенная РЛС (Чернобыль-2)" : "Дуга: действующая РЛС"),
    preset("duga", "rusty", { key: "single", name: "Дуга: одно полотно", params: { length: 520, tiers: 1 } }),
    ...each("lamp", (v) => `Фонарь: ${v.name.toLowerCase()}`),
    ...each("lampLine", (v) => `Ряд фонарей: ${v.name.toLowerCase()}`),
    ...each("utilityLine"),
    ...each("powerLine"),
    preset("pipeRack"),
    preset("heatPipe"),
    preset("conveyor"),
    ...each("checkpoint"),
    preset("barrierGate"),
    ...each("blockWall"),
    ...each("guardTower"),
    ...each("containers"),
    ...each("stalinTower"),
    ...each("schoolH"),
    preset("whiteHouse"),
    preset("ostankino"),
    preset("rt64"),
    ...each("monument"),
    ...each("moscowCity"),
    ...each("dacha"),
    ...each("military"),
    ...each("zoneNpp"),
    preset("craneTrestle"),
    preset("gantryCrane"),
    preset("towerCrane"),
    ...each("chimney", (v) => `Труба: ${v.name.toLowerCase()}`),
    preset("coolingTower"),
    ...each("waterTower"),
    preset("silo"),
    preset("tank"),
    preset("excavator"),
    preset("dumpTruck"),
    ...each("mall", (v) => v.id === "hyper" ? v.name : `ТЦ: ${v.name.toLowerCase()}`),
    preset("gasStation"),
    ...each("gasStationPro"),
    preset("shawarmaTent", "classic", { key: "", name: "Палатка с шаурмой" }),
    preset("shawarmaTent", "small", { key: "small", name: "Палатка с шаурмой: малая" }),
    ...each("shop"),
    ...each("fastfood"),
    ...each("service"),
    ...each("pripyatHotel"),
    preset("icePalace"),
    ...each("yardField"),
    ...each("stadium"),
    ...each("pripyatPool"),
    ...each("pripyatPalace"),
    ...each("zoneWheel"),
    preset("railStation"),
    preset("trafficLight", "cross4"),
    preset("trafficLight", "single"),
    preset("trafficLight", "ped"),
    preset("speedBump"),
    ...each("parkingMark"),
    ...each("crosswalk"),
    ...each("townSign"),
    ...each("roadBoard"),
    preset("refBlock9", "worn-live", { key: "live", name: "Дом с надписью" }),
    preset("refBlock9", "worn", { key: "ruin", name: "Дом с надписью: заброшенный" }),
    preset("refStalin3", "ruin-live", { key: "live", name: "Шлаковый дом" }),
    preset("refStalin3", "ruin", { key: "ruin", name: "Шлаковый дом: заброшенный" }),
    preset("refStripe10", "stripe-live", { key: "live", name: "Панельная девятиэтажка с полосами" }),
    preset("refStripe10", "stripe", { key: "ruin", name: "Панельная девятиэтажка с полосами: заброшенная" }),
    ...each("busStop", (v) => `Остановка: ${v.name.toLowerCase()}`)
  ];
  var BY_ID = new Map(FEATURE_PRESETS.map((p) => [p.id, p]));

  // src/modules/features/feature.ts
  var FEATURE_LIMITS = { maxPoints: 2e3, coordMax: 1e6 };
  var NUM_KEYS = ["height", "length", "width", "spacing", "density", "beach", "tiers"];
  var HARD = { height: [0.1, 600], length: [0.2, 600], width: [0.1, 600], spacing: [0.5, 1e3], density: [0.02, 1], beach: [0, 100], tiers: [1, 6] };
  var clamp2 = (v, min, max) => Math.min(max, Math.max(min, v));
  var shapeOf = (o) => specOf(o.type).shape;
  var minFeaturePoints = (shape) => shape === "area" ? 3 : shape === "line" ? 2 : 1;
  function limitsOf(type, key) {
    var _a;
    const s2 = specOf(type);
    const field = (_a = s2.fields[key]) != null ? _a : s2.square && key === "width" ? s2.fields.length : void 0;
    return field ? [field.min, field.max] : HARD[key];
  }
  function cleanPoints(raw, shape) {
    const ok = raw.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)).slice(0, FEATURE_LIMITS.maxPoints);
    const c = FEATURE_LIMITS.coordMax;
    const pts = dedupePoints(ok.map((p) => ({ x: roundTo(clamp2(p.x, -c, c), 6), y: roundTo(clamp2(p.y, -c, c), 6) })));
    if (shape === "point") return pts.length >= 1 ? [pts[0]] : null;
    if (shape === "area" && pts.length > 1 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <= 1e-6) pts.pop();
    return pts.length >= minFeaturePoints(shape) ? pts : null;
  }
  var isColor = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
  var MAX_SIGN = 48;
  var MAX_AD_CHARS = 1e5;
  var cleanAd = (v) => typeof v === "string" && v.length <= MAX_AD_CHARS && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : "";
  var clampNum = (v, lo, hi, d) => typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  var cleanSign = (v) => typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, MAX_SIGN) : "";
  var cleanRoof = (type, v) => {
    var _a;
    return typeof v === "string" && ((_a = specOf(type).roofs) == null ? void 0 : _a.some((r) => r.id === v)) ? v : "";
  };
  function cleanMenu(v) {
    if (typeof v !== "string") return "";
    return v.replace(/\r/g, "").split("\n").map((l) => l.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)).filter(Boolean).slice(0, 14).join("\n");
  }
  function cleanFits(v) {
    return typeof v === "string" && v.length <= 160 && /^[-0-9.,;]*$/.test(v) ? v : "";
  }
  function seedOf(id) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) {
      h ^= id.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  var axisCache = /* @__PURE__ */ new WeakMap();
  function featureAxis(o) {
    let a = axisCache.get(o);
    if (!a) {
      a = o.curved && o.points.length >= 3 ? smoothPolyline(o.points, shapeOf(o) === "area", 8) : o.points;
      axisCache.set(o, a);
    }
    return a;
  }
  var featureLength = (o) => polylineLength(featureAxis(o));
  var featureArea = (o) => polygonArea(featureAxis(o));
  var isRec2 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
  var str2 = (v, d) => typeof v === "string" ? v : d;
  function parseFeature(raw, projectId) {
    var _a, _b, _c, _d;
    if (!isRec2(raw) || raw.kind !== "feature" || typeof raw.id !== "string" || raw.id === "" || raw.projectId !== projectId) return null;
    if (!isFeatureType(raw.type)) return null;
    const type = raw.type;
    const s2 = specOf(type);
    if (!Array.isArray(raw.points)) return null;
    const points = cleanPoints(raw.points.filter((p) => isRec2(p) && typeof p.x === "number" && typeof p.y === "number"), s2.shape);
    if (!points) return null;
    const variant = (_c = (_a = s2.variants) == null ? void 0 : _a.find((v) => v.id === raw.variant)) != null ? _c : (_b = s2.variants) == null ? void 0 : _b[0];
    const base = { ...s2.defaults, ...variant == null ? void 0 : variant.set };
    const nums = {};
    for (const k of NUM_KEYS) {
      const v = raw[k];
      const [min, max] = limitsOf(type, k);
      nums[k] = typeof v === "number" && Number.isFinite(v) ? s2.fields[k] ? clamp2(v, min, max) : clamp2(v, HARD[k][0], HARD[k][1]) : base[k];
    }
    if (type === "modelCar") for (const k of ["length", "width", "height"]) nums[k] = base[k];
    const now = (/* @__PURE__ */ new Date()).toISOString();
    return {
      id: raw.id,
      projectId,
      kind: "feature",
      type,
      variant: (_d = variant == null ? void 0 : variant.id) != null ? _d : "",
      name: str2(raw.name, s2.name).slice(0, 120) || s2.name,
      points,
      rotation: typeof raw.rotation === "number" && Number.isFinite(raw.rotation) ? normalizeAngle(raw.rotation) : 0,
      ...nums,
      curved: raw.curved === true && !!s2.canCurve,
      color: isColor(raw.color) ? raw.color : "",
      sign: typeof raw.sign === "string" ? cleanSign(raw.sign) : base.sign,
      accent: isColor(raw.accent) ? raw.accent : "",
      signLight: ["backlight", "neon", "letters"].includes(raw.signLight) ? raw.signLight : "",
      signLightColor: isColor(raw.signLightColor) ? raw.signLightColor : "",
      street: typeof raw.street === "string" ? cleanSign(raw.street).slice(0, 40) : base.street,
      houseNo: typeof raw.houseNo === "string" ? cleanSign(raw.houseNo).slice(0, 8) : base.houseNo,
      plate: s2.address && typeof raw.plate === "string" && ["front", "back", "left", "right", "none"].includes(raw.plate) ? raw.plate : "front",
      banner: s2.banner && typeof raw.banner === "string" ? cleanBlankWalls(raw.banner.split(",")).join(",") : "",
      adImage: cleanAd(raw.adImage),
      adImage2: cleanAd(raw.adImage2),
      adImage3: cleanAd(raw.adImage3),
      adImage4: cleanAd(raw.adImage4),
      adFits: cleanFits(raw.adFits),
      welcome: typeof raw.welcome === "string" ? cleanSign(raw.welcome).slice(0, 40) : base.welcome,
      bye: typeof raw.bye === "string" ? cleanSign(raw.bye).slice(0, 40) : base.bye,
      caption: typeof raw.caption === "string" ? cleanSign(raw.caption).slice(0, 60) : base.caption,
      menu: typeof raw.menu === "string" ? cleanMenu(raw.menu) : base.menu,
      adZoom: clampNum(raw.adZoom, 0.2, 5, 1),
      adX: clampNum(raw.adX, -1.5, 1.5, 0),
      adY: clampNum(raw.adY, -1.5, 1.5, 0),
      roof: cleanRoof(type, raw.roof),
      blank: s2.walls && typeof raw.blank === "string" ? cleanBlankWalls(raw.blank.split(",")).join(",") : "",
      seed: typeof raw.seed === "number" && Number.isFinite(raw.seed) ? raw.seed >>> 0 : seedOf(raw.id),
      ...parseLifecycle(raw),
      createdAt: str2(raw.createdAt, now),
      updatedAt: str2(raw.updatedAt, now),
      rev: Number.isInteger(raw.rev) && raw.rev >= 0 ? raw.rev : 0,
      deletedAt: typeof raw.deletedAt === "string" ? raw.deletedAt : null
    };
  }

  // src/modules/buildings/building.ts
  var LIMITS = {
    sideMin: 0.5,
    sideMax: 2e3,
    floorsMin: 1,
    floorsMax: 200,
    floorHeightMin: 0.5,
    floorHeightMax: 10,
    countMax: 100,
    yearMin: 1e3,
    yearMax: 2200,
    coordMax: 1e6
  };
  var CATEGORIES = ["residential", "public", "industrial", "transport"];
  var MATERIALS = ["panel", "brick", "monolith", "block", "metal", "other"];
  var HEX = /^#[0-9a-fA-F]{6}$/;
  var clamp3 = (v, min, max) => Math.min(max, Math.max(min, v));
  function sanitizePatch(p) {
    const out = { ...p };
    if (out.length !== void 0) out.length = roundTo(clamp3(out.length, LIMITS.sideMin, LIMITS.sideMax), 3);
    if (out.width !== void 0) out.width = roundTo(clamp3(out.width, LIMITS.sideMin, LIMITS.sideMax), 3);
    if (out.floors !== void 0) out.floors = clamp3(Math.round(out.floors), LIMITS.floorsMin, LIMITS.floorsMax);
    if (out.floorHeight !== void 0) out.floorHeight = roundTo(clamp3(out.floorHeight, LIMITS.floorHeightMin, LIMITS.floorHeightMax), 2);
    if (out.rotation !== void 0) out.rotation = normalizeAngle(roundTo(out.rotation, 3));
    if (out.sections !== void 0) out.sections = clamp3(Math.round(out.sections), 1, LIMITS.countMax);
    if (out.entrances !== void 0) out.entrances = clamp3(Math.round(out.entrances), 1, LIMITS.countMax);
    if (out.yearBuilt !== void 0 && out.yearBuilt !== null) {
      out.yearBuilt = clamp3(Math.round(out.yearBuilt), LIMITS.yearMin, LIMITS.yearMax);
    }
    if (out.center !== void 0) {
      const { x, y } = out.center;
      if (Number.isFinite(x) && Number.isFinite(y)) {
        out.center = { x: roundTo(clamp3(x, -LIMITS.coordMax, LIMITS.coordMax), 6), y: roundTo(clamp3(y, -LIMITS.coordMax, LIMITS.coordMax), 6) };
      } else {
        delete out.center;
      }
    }
    if (out.residents !== void 0 && out.residents !== null) out.residents = Math.min(1e5, Math.max(0, Math.round(out.residents)));
    if (out.blankWalls !== void 0) out.blankWalls = cleanBlankWalls(out.blankWalls);
    if (out.street !== void 0) out.street = out.street.replace(/\s+/g, " ").trim().slice(0, 40);
    if (out.houseNo !== void 0) out.houseNo = out.houseNo.replace(/\s+/g, " ").trim().slice(0, 8);
    if (out.fx !== void 0 && (out.fx < 2 || out.fx > 6)) delete out.fx;
    if (out.fxColor !== void 0 && !HEX.test(out.fxColor)) delete out.fxColor;
    if (out.fxSpeed !== void 0) out.fxSpeed = Math.min(4, Math.max(0.3, out.fxSpeed));
    if (out.fxInt !== void 0) out.fxInt = Math.min(1, Math.max(0.1, out.fxInt));
    if (out.plate !== void 0 && !["front", "back", "left", "right", "none"].includes(out.plate)) delete out.plate;
    if (out.blankCells !== void 0) out.blankCells = cleanBlankCells(out.blankCells);
    if (out.name !== void 0) out.name = out.name.trim().slice(0, 120);
    if (out.facadeColor !== void 0 && !HEX.test(out.facadeColor)) delete out.facadeColor;
    return sanitizeLifecycle(out);
  }
  var isRec3 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
  var fin2 = (v) => typeof v === "number" && Number.isFinite(v);
  var s = (v, d) => typeof v === "string" ? v : d;
  function parseBuilding(raw, projectId) {
    if (!isRec3(raw) || raw.kind !== "building" || typeof raw.id !== "string" || raw.id === "") return null;
    if (raw.projectId !== projectId) return null;
    const c = raw.center;
    if (!isRec3(c) || !fin2(c.x) || !fin2(c.y) || !fin2(raw.length) || !fin2(raw.width) || raw.length <= 0 || raw.width <= 0) return null;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const base = {
      id: raw.id,
      projectId,
      kind: "building",
      name: s(raw.name, "Здание"),
      category: CATEGORIES.includes(raw.category) ? raw.category : "residential",
      templateId: typeof raw.templateId === "string" ? raw.templateId : null,
      center: { x: c.x, y: c.y },
      rotation: fin2(raw.rotation) ? raw.rotation : 0,
      length: raw.length,
      width: raw.width,
      floors: fin2(raw.floors) ? raw.floors : 1,
      floorHeight: fin2(raw.floorHeight) ? raw.floorHeight : 2.8,
      ...parseLifecycle(raw),
      residents: fin2(raw.residents) ? raw.residents : null,
      material: MATERIALS.includes(raw.material) ? raw.material : "other",
      facadeColor: typeof raw.facadeColor === "string" && HEX.test(raw.facadeColor) ? raw.facadeColor : "#a8a8a8",
      ...isFacadeStyle(raw.facadeStyle) ? { facadeStyle: raw.facadeStyle } : {},
      ...cleanBlankWalls(raw.blankWalls).length ? { blankWalls: cleanBlankWalls(raw.blankWalls) } : {},
      ...cleanBlankCells(raw.blankCells).length ? { blankCells: cleanBlankCells(raw.blankCells) } : {},
      ...typeof raw.street === "string" && raw.street.trim() ? { street: raw.street.replace(/\s+/g, " ").trim().slice(0, 40) } : {},
      ...typeof raw.houseNo === "string" && raw.houseNo.trim() ? { houseNo: raw.houseNo.replace(/\s+/g, " ").trim().slice(0, 8) } : {},
      ...fin2(raw.fx) && raw.fx >= 2 && raw.fx <= 6 ? { fx: Math.round(raw.fx) } : {},
      ...typeof raw.fxColor === "string" && HEX.test(raw.fxColor) ? { fxColor: raw.fxColor } : {},
      ...fin2(raw.fxSpeed) ? { fxSpeed: Math.min(4, Math.max(0.3, raw.fxSpeed)) } : {},
      ...fin2(raw.fxInt) ? { fxInt: Math.min(1, Math.max(0.1, raw.fxInt)) } : {},
      ...typeof raw.plate === "string" && ["front", "back", "left", "right", "none"].includes(raw.plate) ? { plate: raw.plate } : {},
      sections: fin2(raw.sections) ? raw.sections : 1,
      entrances: fin2(raw.entrances) ? raw.entrances : 1,
      createdAt: s(raw.createdAt, now),
      updatedAt: s(raw.updatedAt, now),
      rev: Number.isInteger(raw.rev) && raw.rev >= 0 ? raw.rev : 0,
      deletedAt: typeof raw.deletedAt === "string" ? raw.deletedAt : null
    };
    return { ...base, ...sanitizePatch({ ...base, name: base.name || "Здание" }) };
  }

  // src/modules/linear/linear.ts
  var ROAD_CATEGORIES = ["yard", "street", "collector", "arterial", "highway"];
  var ROAD_SURFACES = ["asphalt", "concrete", "cobble", "gravel", "dirt"];
  var LINEAR_LEVELS = ["ground", "bridge", "tunnel"];
  var ROAD_LAMPS = ["none", "one", "both", "median"];
  var GUARDRAILS = ["none", "one", "both"];
  var autoEdgeLine = (category, level) => category === "arterial" || category === "highway" || category === "collector" || level === "bridge";
  var RAIL_PURPOSES = ["main", "station", "siding", "industrial", "yard", "depot"];
  var ELECTRIFICATIONS = ["none", "dc3000", "ac25000"];
  var RAIL_TYPES = ["R50", "R65", "R75"];
  var SLEEPER_TYPES = ["concrete", "wood"];
  var GAUGES = [1520, 1435, 1067, 1e3, 750];
  var LINEAR_LIMITS = {
    lanesMin: 1,
    lanesMax: 12,
    laneWidthMin: 2.5,
    laneWidthMax: 5,
    medianMax: 20,
    sidewalkMax: 15,
    widthMin: 1,
    widthMax: 150,
    tracksMin: 1,
    tracksMax: 12,
    spacingMin: 3.5,
    spacingMax: 15,
    maxPoints: 5e3,
    coordMax: 1e6,
    yearMin: 1e3,
    yearMax: 2200
  };
  var clamp4 = (v, min, max) => Math.min(max, Math.max(min, v));
  function centerline(o) {
    const closed = o.kind === "road" && o.closed;
    return o.curved ? smoothPolyline(o.points, closed, 8) : o.points;
  }
  var linearLength = (o) => polylineLength(centerline(o), o.kind === "road" && o.closed);
  function cleanPoints2(raw, closed) {
    const ok = raw.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)).slice(0, LINEAR_LIMITS.maxPoints);
    const pts = dedupePoints(ok.map((p) => ({ x: roundTo(clamp4(p.x, -LINEAR_LIMITS.coordMax, LINEAR_LIMITS.coordMax), 6), y: roundTo(clamp4(p.y, -LINEAR_LIMITS.coordMax, LINEAR_LIMITS.coordMax), 6) })));
    return pts.length >= (closed ? 3 : 2) ? pts : null;
  }
  function sanitizeRoadPatch(p, closed = false) {
    var _a;
    const out = { ...p };
    if (out.points !== void 0) {
      const pts = cleanPoints2(out.points, (_a = out.closed) != null ? _a : closed);
      if (pts) out.points = pts;
      else delete out.points;
    }
    if (out.lanes !== void 0) out.lanes = clamp4(Math.round(out.lanes), LINEAR_LIMITS.lanesMin, LINEAR_LIMITS.lanesMax);
    if (out.laneWidth !== void 0) out.laneWidth = roundTo(clamp4(out.laneWidth, LINEAR_LIMITS.laneWidthMin, LINEAR_LIMITS.laneWidthMax), 2);
    if (out.median !== void 0) out.median = roundTo(clamp4(out.median, 0, LINEAR_LIMITS.medianMax), 2);
    if (out.sidewalk !== void 0) out.sidewalk = roundTo(clamp4(out.sidewalk, 0, LINEAR_LIMITS.sidewalkMax), 2);
    if (out.widthOverride !== void 0 && out.widthOverride !== null) out.widthOverride = roundTo(clamp4(out.widthOverride, LINEAR_LIMITS.widthMin, LINEAR_LIMITS.widthMax), 2);
    if (out.yearBuilt !== void 0 && out.yearBuilt !== null) out.yearBuilt = clamp4(Math.round(out.yearBuilt), LINEAR_LIMITS.yearMin, LINEAR_LIMITS.yearMax);
    if (out.name !== void 0) out.name = out.name.trim().slice(0, 120);
    if (out.lamps !== void 0 && !ROAD_LAMPS.includes(out.lamps)) delete out.lamps;
    if (out.shoulder !== void 0) out.shoulder = roundTo(clamp4(out.shoulder, 0, 8), 2);
    for (const k of ["cornerRadius", "cornerStart", "cornerEnd"]) {
      const v = out[k];
      if (v !== void 0 && v !== null) out[k] = roundTo(clamp4(v, 0, 12), 2);
    }
    if (out.deckHeight !== void 0) out.deckHeight = roundTo(clamp4(out.deckHeight, 3, 24), 2);
    if (out.guardrail !== void 0 && !GUARDRAILS.includes(out.guardrail)) delete out.guardrail;
    return sanitizeLifecycle(out);
  }
  function sanitizeRailPatch(p) {
    const out = { ...p };
    if (out.points !== void 0) {
      const pts = cleanPoints2(out.points, false);
      if (pts) out.points = pts;
      else delete out.points;
    }
    if (out.trackCount !== void 0) out.trackCount = clamp4(Math.round(out.trackCount), LINEAR_LIMITS.tracksMin, LINEAR_LIMITS.tracksMax);
    if (out.trackSpacing !== void 0) out.trackSpacing = roundTo(clamp4(out.trackSpacing, LINEAR_LIMITS.spacingMin, LINEAR_LIMITS.spacingMax), 2);
    if (out.gauge !== void 0) out.gauge = GAUGES.includes(out.gauge) ? out.gauge : 1520;
    if (out.yearBuilt !== void 0 && out.yearBuilt !== null) out.yearBuilt = clamp4(Math.round(out.yearBuilt), LINEAR_LIMITS.yearMin, LINEAR_LIMITS.yearMax);
    if (out.name !== void 0) out.name = out.name.trim().slice(0, 120);
    return sanitizeLifecycle(out);
  }
  var isRec4 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
  var fin3 = (v) => typeof v === "number" && Number.isFinite(v);
  var str3 = (v, d) => typeof v === "string" ? v : d;
  var oneOf2 = (v, list, d) => list.includes(v) ? v : d;
  function readPoints(raw, closed) {
    if (!Array.isArray(raw)) return null;
    return cleanPoints2(raw.filter((p) => isRec4(p) && fin3(p.x) && fin3(p.y)), closed);
  }
  function parseRoad(raw, projectId) {
    if (!isRec4(raw) || raw.kind !== "road" || typeof raw.id !== "string" || raw.id === "" || raw.projectId !== projectId) return null;
    const closed = raw.closed === true;
    const points = readPoints(raw.points, closed);
    if (!points) return null;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const base = {
      id: raw.id,
      projectId,
      kind: "road",
      name: str3(raw.name, "Дорога") || "Дорога",
      category: oneOf2(raw.category, ROAD_CATEGORIES, "street"),
      points,
      closed,
      curved: raw.curved === true,
      lanes: fin3(raw.lanes) ? raw.lanes : 2,
      laneWidth: fin3(raw.laneWidth) ? raw.laneWidth : 3.5,
      median: fin3(raw.median) ? raw.median : 0,
      widthOverride: fin3(raw.widthOverride) ? raw.widthOverride : null,
      sidewalk: fin3(raw.sidewalk) ? raw.sidewalk : 0,
      surface: oneOf2(raw.surface, ROAD_SURFACES, "asphalt"),
      oneWay: raw.oneWay === true,
      lighting: raw.lighting === true,
      // у сохранённых до обновления дорог бордюра и столбов не было: они не появляются сами
      curb: raw.curb === true,
      lamps: oneOf2(raw.lamps, ROAD_LAMPS, "none"),
      curbStyle: raw.curbStyle === "striped" ? "striped" : "plain",
      edgeLine: typeof raw.edgeLine === "boolean" ? raw.edgeLine : autoEdgeLine(oneOf2(raw.category, ROAD_CATEGORIES, "street"), oneOf2(raw.level, LINEAR_LEVELS, "ground")),
      shoulder: fin3(raw.shoulder) ? raw.shoulder : 0,
      guardrail: oneOf2(raw.guardrail, GUARDRAILS, "none"),
      cornerRadius: fin3(raw.cornerRadius) ? Math.min(12, Math.max(0, raw.cornerRadius)) : 1,
      cornerStart: fin3(raw.cornerStart) ? Math.min(12, Math.max(0, raw.cornerStart)) : null,
      cornerEnd: fin3(raw.cornerEnd) ? Math.min(12, Math.max(0, raw.cornerEnd)) : null,
      guardType: raw.guardType === "concrete" ? "concrete" : "metal",
      medianGuard: raw.medianGuard === true,
      deckHeight: fin3(raw.deckHeight) ? raw.deckHeight : 6,
      rampStart: raw.rampStart !== false,
      rampEnd: raw.rampEnd !== false,
      level: oneOf2(raw.level, LINEAR_LEVELS, "ground"),
      ...parseLifecycle(raw),
      createdAt: str3(raw.createdAt, now),
      updatedAt: str3(raw.updatedAt, now),
      rev: Number.isInteger(raw.rev) && raw.rev >= 0 ? raw.rev : 0,
      deletedAt: typeof raw.deletedAt === "string" ? raw.deletedAt : null
    };
    return { ...base, ...sanitizeRoadPatch({ ...base, points: base.points }, closed) };
  }
  function parseRailway(raw, projectId) {
    if (!isRec4(raw) || raw.kind !== "railway" || typeof raw.id !== "string" || raw.id === "" || raw.projectId !== projectId) return null;
    const points = readPoints(raw.points, false);
    if (!points) return null;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const base = {
      id: raw.id,
      projectId,
      kind: "railway",
      name: str3(raw.name, "Путь") || "Путь",
      purpose: oneOf2(raw.purpose, RAIL_PURPOSES, "main"),
      points,
      curved: raw.curved === true,
      trackCount: fin3(raw.trackCount) ? raw.trackCount : 1,
      trackSpacing: fin3(raw.trackSpacing) ? raw.trackSpacing : 4.1,
      gauge: fin3(raw.gauge) ? raw.gauge : 1520,
      railType: oneOf2(raw.railType, RAIL_TYPES, "R65"),
      sleepers: oneOf2(raw.sleepers, SLEEPER_TYPES, "concrete"),
      electrification: oneOf2(raw.electrification, ELECTRIFICATIONS, "none"),
      ...parseLifecycle(raw),
      createdAt: str3(raw.createdAt, now),
      updatedAt: str3(raw.updatedAt, now),
      rev: Number.isInteger(raw.rev) && raw.rev >= 0 ? raw.rev : 0,
      deletedAt: typeof raw.deletedAt === "string" ? raw.deletedAt : null
    };
    return { ...base, ...sanitizeRailPatch({ ...base, points: base.points }) };
  }

  // src/modules/city/objects.ts
  function parseObject(raw, projectId) {
    const kind = typeof raw === "object" && raw !== null ? raw.kind : void 0;
    if (kind === "building") return parseBuilding(raw, projectId);
    if (kind === "road") return parseRoad(raw, projectId);
    if (kind === "railway") return parseRailway(raw, projectId);
    if (kind === "district") return parseDistrict(raw, projectId);
    if (kind === "enterprise") return parseEnterprise(raw, projectId);
    if (kind === "feature") return parseFeature(raw, projectId);
    return null;
  }
  function parseObjects(raw, projectId) {
    const objects = [];
    let skipped = 0;
    for (const r of raw) {
      const o = parseObject(r, projectId);
      if (!o) {
        skipped++;
        continue;
      }
      if (o.deletedAt === null) objects.push(o);
    }
    return { objects, skipped };
  }

  // src/modules/city/stats.ts
  var DEFAULT_POPULATION = { livingShare: 0.7, areaPerPerson: 12 };
  var buildingFloorArea = (b) => b.length * b.width * b.floors;
  function buildingResidents(b, s2) {
    if (b.residents !== null) return b.residents;
    if (b.category !== "residential") return 0;
    return Math.round(buildingFloorArea(b) * s2.livingShare / s2.areaPerPerson);
  }

  // src/engine/camera/orbit.ts
  var MIN_TILT = 0;
  var MAX_TILT = 80;
  var DEFAULT_TILT = 50;
  var clampTilt = (t) => Math.min(MAX_TILT, Math.max(MIN_TILT, t));
  var normalizeAzimuth = (a) => {
    const r = (a % 360 + 360) % 360;
    return r >= 360 ? 0 : r;
  };

  // src/modules/save/schema.ts
  var CURRENT_SCHEMA_VERSION = 4;
  var ProjectFormatError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "ProjectFormatError";
    }
  };
  var isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
  var MIGRATIONS = {
    // v1 → v2: поля для синхронизации (ревизия и владелец).
    1: (doc) => ({ ...doc, schemaVersion: 2, rev: 0, ownerId: null }),
    // v2 → v3: режим 2D/3D и углы наклонной камеры.
    2: (doc) => ({
      ...doc,
      schemaVersion: 3,
      view: { ...isRecord(doc.view) ? doc.view : {}, mode: "2d", azimuth: 0, tilt: DEFAULT_TILT }
    }),
    // v3 → v4: параметры расчёта населения в паспорте города.
    3: (doc) => ({
      ...doc,
      schemaVersion: 4,
      passport: { ...isRecord(doc.passport) ? doc.passport : {}, livingShare: DEFAULT_POPULATION.livingShare, areaPerPerson: DEFAULT_POPULATION.areaPerPerson }
    })
  };
  var KINDS = ["city", "urbanSettlement", "town", "village"];
  var isFiniteNum = (v) => typeof v === "number" && Number.isFinite(v);
  var str4 = (v, fallback = "") => typeof v === "string" ? v : fallback;
  var numOrNull = (v) => isFiniteNum(v) ? v : null;
  function migrateProject(raw) {
    if (!isRecord(raw)) throw new ProjectFormatError("Файл проекта повреждён: ожидался объект");
    const version = raw.schemaVersion;
    if (!Number.isInteger(version) || version < 1) {
      throw new ProjectFormatError("Не указана версия формата проекта");
    }
    if (version > CURRENT_SCHEMA_VERSION) {
      throw new ProjectFormatError("Проект создан в более новой версии URBANIST");
    }
    let doc = raw;
    for (let v = version; v < CURRENT_SCHEMA_VERSION; v++) {
      const step = MIGRATIONS[v];
      if (!step) throw new ProjectFormatError(`Нет миграции с версии ${v}`);
      doc = step(doc);
    }
    return validate(doc);
  }
  function validate(doc) {
    if (typeof doc.id !== "string" || doc.id === "") throw new ProjectFormatError("У проекта нет идентификатора");
    if (!isRecord(doc.passport)) throw new ProjectFormatError("Нет паспорта города");
    if (!isRecord(doc.view)) throw new ProjectFormatError("Нет параметров вида");
    const p = doc.passport;
    const v = doc.view;
    const center = v.center;
    if (!isRecord(center) || !isFiniteNum(center.x) || !isFiniteNum(center.y)) {
      throw new ProjectFormatError("Некорректный центр камеры");
    }
    if (!isFiniteNum(v.zoom) || v.zoom <= 0) throw new ProjectFormatError("Некорректный масштаб камеры");
    const passport = {
      name: str4(p.name),
      region: str4(p.region),
      country: str4(p.country),
      foundedYear: numOrNull(p.foundedYear),
      kind: KINDS.includes(p.kind) ? p.kind : "city",
      history: str4(p.history),
      initialPopulation: numOrNull(p.initialPopulation),
      description: str4(p.description),
      livingShare: isFiniteNum(p.livingShare) ? Math.min(1, Math.max(0.1, p.livingShare)) : DEFAULT_POPULATION.livingShare,
      areaPerPerson: isFiniteNum(p.areaPerPerson) ? Math.min(200, Math.max(1, p.areaPerPerson)) : DEFAULT_POPULATION.areaPerPerson
    };
    const now = (/* @__PURE__ */ new Date()).toISOString();
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: doc.id,
      name: str4(doc.name, passport.name),
      createdAt: str4(doc.createdAt, now),
      updatedAt: str4(doc.updatedAt, now),
      rev: Number.isInteger(doc.rev) && doc.rev >= 0 ? doc.rev : 0,
      ownerId: typeof doc.ownerId === "string" ? doc.ownerId : null,
      passport,
      view: {
        center: { x: center.x, y: center.y },
        zoom: v.zoom,
        showGrid: v.showGrid !== false,
        greenGround: v.greenGround !== false,
        mode: v.mode === "3d" ? "3d" : "2d",
        azimuth: isFiniteNum(v.azimuth) ? normalizeAzimuth(v.azimuth) : 0,
        tilt: isFiniteNum(v.tilt) ? clampTilt(v.tilt) : DEFAULT_TILT
      }
    };
  }

  // src/modules/rating/snapshot.ts
  var SNAPSHOT_FORMAT = "urbanist-city";
  var MAX_SNAPSHOT_CHARS = 4e7;
  var MAX_SNAPSHOT_OBJECTS = 8e4;
  var MIN_PUBLISH_OBJECTS = 5;
  function buildSnapshot(project, objects, publicId = "city") {
    return {
      format: SNAPSHOT_FORMAT,
      project: { ...project, id: publicId, ownerId: null, rev: 0 },
      objects: objects.filter((o) => o.deletedAt === null).map((o) => ({ ...o, projectId: publicId }))
    };
  }
  var SnapshotError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "SnapshotError";
    }
  };
  var isRec5 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
  function parseSnapshot(raw) {
    if (!isRec5(raw) || raw.format !== SNAPSHOT_FORMAT || !Array.isArray(raw.objects)) throw new SnapshotError("Это не снимок города URBANIST");
    if (raw.objects.length > MAX_SNAPSHOT_OBJECTS) throw new SnapshotError(`В городе слишком много объектов: не больше ${MAX_SNAPSHOT_OBJECTS}`);
    const project = migrateProject(raw.project);
    const parsed = parseObjects(raw.objects, project.id);
    const ids = /* @__PURE__ */ new Set();
    const objects = parsed.objects.filter((o) => ids.has(o.id) ? false : (ids.add(o.id), true));
    return { format: SNAPSHOT_FORMAT, project, objects };
  }
  var fnv = (s2, seed) => {
    let h = seed >>> 0;
    for (let i = 0; i < s2.length; i++) {
      h ^= s2.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  };
  var textHash = (s2) => fnv(s2, 2166136261) + fnv(s2, 2538058380);
  var countChanges = (c) => {
    const changed = c.upserts.filter((o) => c.baseHashes[o.id] !== void 0).length;
    return { added: c.upserts.length - changed, changed, removed: c.deletes.length };
  };
  function parseChanges(raw, projectId) {
    if (!isRec5(raw) || !Array.isArray(raw.upserts) || !Array.isArray(raw.deletes) || !isRec5(raw.baseHashes)) throw new SnapshotError("Повреждённый список правок");
    if (raw.upserts.length + raw.deletes.length > MAX_SNAPSHOT_OBJECTS) throw new SnapshotError("Слишком много правок");
    const upserts = parseObjects(raw.upserts.map((o) => isRec5(o) ? { ...o, projectId, deletedAt: null } : o), projectId).objects;
    const deletes = raw.deletes.filter((id) => typeof id === "string" && id.length > 0 && id.length <= 100);
    const baseHashes = {};
    for (const [k, v] of Object.entries(raw.baseHashes)) if (typeof v === "string" && v.length <= 32) baseHashes[k] = v;
    return { upserts, deletes, baseHashes };
  }

  // src/modules/rating/quality.ts
  var RULES_VERSION = 4;
  var QUALITY = {
    /** Здания до этой отметки приносят баллы полностью, дальше — вдвое и вчетверо меньше. */
    saturationFull: 200,
    saturationHalf: 600,
    /** Здание «у дороги», если дорога не дальше этого (плюс половина размера дома), м. */
    accessDistance: 40,
    /** Нужно общественных зданий на жителей и метров дорог на здание. */
    peoplePerService: 1800,
    roadPerBuilding: 14,
    floor: 0.15,
    /** Малые города оцениваются мягче: качество вступает в силу с 40 зданий. */
    lenientUntil: 40,
    likesMax: 0.6,
    likesScale: 10
  };
  var clamp01 = (v) => Math.max(0, Math.min(1, v));
  function effectiveBuildings(n) {
    if (n <= QUALITY.saturationFull) return n;
    if (n <= QUALITY.saturationHalf) return QUALITY.saturationFull + (n - QUALITY.saturationFull) * 0.5;
    return QUALITY.saturationFull + (QUALITY.saturationHalf - QUALITY.saturationFull) * 0.5 + (n - QUALITY.saturationHalf) * 0.25;
  }
  var saturationOf = (n) => n <= 0 ? 1 : effectiveBuildings(n) / n;
  var CELL2 = 64;
  function accessShare(buildings, objects) {
    var _a;
    if (buildings.length === 0) return 1;
    const grid = /* @__PURE__ */ new Map();
    const put = (x, y) => {
      const k = `${Math.floor(x / CELL2)}:${Math.floor(y / CELL2)}`;
      const l = grid.get(k);
      if (l) l.push([x, y]);
      else grid.set(k, [[x, y]]);
    };
    for (const o of objects) {
      if (o.kind !== "road" && o.kind !== "railway") continue;
      const line = centerline(o);
      for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i];
        const b = line[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const n = Math.max(1, Math.ceil(len / 20));
        for (let k = 0; k <= n; k++) put(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n);
      }
    }
    let near = 0;
    for (const b of buildings) {
      const reach = QUALITY.accessDistance + Math.max(b.length, b.width) / 2;
      const cx = Math.floor(b.center.x / CELL2);
      const cy = Math.floor(b.center.y / CELL2);
      let ok = false;
      for (let x = cx - 1; x <= cx + 1 && !ok; x++) for (let y = cy - 1; y <= cy + 1 && !ok; y++) {
        for (const [sx, sy] of (_a = grid.get(`${x}:${y}`)) != null ? _a : []) if (Math.hypot(sx - b.center.x, sy - b.center.y) <= reach) {
          ok = true;
          break;
        }
      }
      if (ok) near++;
    }
    return near / buildings.length;
  }
  function assessQuality(inp) {
    var _a, _b;
    const n = inp.buildings.length;
    const sat = saturationOf(n);
    if (n === 0) return { value: 1, saturation: 1, access: 1, services: 1, variety: 1, roads: 1, green: 1, tips: [] };
    const access = accessShare(inp.buildings, inp.objects);
    const need = inp.population > 300 ? inp.population / QUALITY.peoplePerService : 0;
    const services = need <= 1 ? 1 : clamp01(inp.publicCount / need);
    const kinds = /* @__PURE__ */ new Map();
    for (const b of inp.buildings) {
      const k = (_a = b.templateId) != null ? _a : `custom:${b.category}`;
      kinds.set(k, ((_b = kinds.get(k)) != null ? _b : 0) + 1);
    }
    const target = Math.min(14, 3 + n / 30);
    let variety = clamp01(kinds.size / target);
    const top = Math.max(...kinds.values());
    if (n >= 30 && top / n > 0.75) variety *= 0.6;
    const roads = clamp01(inp.roadKm * 1e3 / (n * QUALITY.roadPerBuilding));
    const green = clamp01(inp.greenPoints / (0.06 * inp.buildingBase + 30));
    const raw = QUALITY.floor + (1 - QUALITY.floor) * (0.3 * access + 0.2 * services + 0.2 * variety + 0.15 * roads + 0.15 * green);
    const lenient = Math.min(1, n / QUALITY.lenientUntil) ** 2;
    const value = 1 - (1 - raw) * lenient;
    const tips = [];
    if (access < 0.8) tips.push("Подведите дороги к домам: часть зданий стоит далеко от дорог.");
    if (services < 0.7) tips.push("Мало школ, больниц и общественных зданий на число жителей.");
    if (variety < 0.6) tips.push("Разнообразьте застройку: разные типы домов, районы, объекты.");
    if (roads < 0.6) tips.push("Дорог мало для такого числа зданий.");
    if (green < 0.6) tips.push("Добавьте парки, деревья, дворы и благоустройство.");
    if (sat < 0.9) tips.push("Сотни однотипных домов приносят всё меньше баллов: ценится качество, а не количество.");
    return { value, saturation: sat, access, services, variety, roads, green, tips };
  }
  var likeMultiplier = (likes) => 1 + QUALITY.likesMax * (1 - Math.exp(-Math.max(0, likes) / QUALITY.likesScale));

  // src/modules/rating/score.ts
  var RULES = {
    /** 1 балл за столько кубометров застройки. */
    m3PerPoint: 100,
    pointsPerBuilding: 8,
    /** Пределы одного здания, учитываемые в объёме: площадь пятна, м², и высота этажа, м. */
    maxFootprint: 2e4,
    maxFloorHeight: 6,
    maxHeight: 600,
    roadPointsPerKm: 40,
    railPointsPerKm: 60,
    /** Без зданий засчитывается столько километров дорог и путей, дальше — по километру на каждые 10 зданий. */
    freeRoadKm: 2,
    freeRailKm: 1,
    buildingsPerKm: 10,
    /** Озеленение и сооружения: не больше доли от очков застройки плюс стартовый запас. */
    greenShare: 1,
    greenFree: 300,
    structuresShare: 0.6,
    structuresFree: 300,
    districtPoints: 100,
    districtMinBuildings: 5,
    enterprisePoints: 150,
    maxZones: 30,
    bonusPerAchievement: 0.05
  };
  var CELL3 = 64;
  var Footprints = class {
    constructor() {
      __publicField(this, "cells", /* @__PURE__ */ new Map());
    }
    keys(b) {
      const c = rectCorners(b);
      const xs = c.map((p) => p.x);
      const ys = c.map((p) => p.y);
      const out = [];
      const x0 = Math.floor(Math.min(...xs) / CELL3);
      const x1 = Math.min(x0 + 64, Math.floor(Math.max(...xs) / CELL3));
      const y0 = Math.floor(Math.min(...ys) / CELL3);
      const y1 = Math.min(y0 + 64, Math.floor(Math.max(...ys) / CELL3));
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push(`${x}:${y}`);
      return out;
    }
    /** Доля пятна, свободная от ранее учтённых зданий (по контрольным точкам). */
    freeShare(b) {
      var _a;
      const near = /* @__PURE__ */ new Set();
      for (const k of this.keys(b)) for (const o of (_a = this.cells.get(k)) != null ? _a : []) near.add(o);
      if (near.size === 0) return 1;
      const a = b.rotation * Math.PI / 180;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const n = 6;
      let free = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const lx = ((i + 0.5) / n - 0.5) * b.length;
          const ly = ((j + 0.5) / n - 0.5) * b.width;
          const p = { x: b.center.x + lx * cos - ly * sin, y: b.center.y + lx * sin + ly * cos };
          let covered = false;
          for (const o of near) if (pointInRect(o, p, 0)) {
            covered = true;
            break;
          }
          if (!covered) free++;
        }
      }
      return free / (n * n);
    }
    add(b) {
      for (const k of this.keys(b)) {
        const list = this.cells.get(k);
        if (list) list.push(b);
        else this.cells.set(k, [b]);
      }
    }
  };
  var standing = (o, year2) => o.deletedAt === null && (o.yearDemolished === null || o.yearDemolished > year2);
  var round1 = (v) => Math.round(v * 10) / 10;
  function scoreCity(all, year2 = (/* @__PURE__ */ new Date()).getFullYear()) {
    var _a, _b, _c;
    const objects = all.filter((o) => standing(o, year2));
    const models = objects.flatMap((o) => o.kind === "feature" && (o.type === "modelHouse" || o.type === "refSeries") ? [{ ...o, kind: "building", category: "residential", templateId: "panel-5", center: o.points[0], floors: Math.max(1, Math.round(o.height / 3.2)), floorHeight: o.height / Math.max(1, Math.round(o.height / 3.2)), residents: null }] : []);
    const buildings = objects.filter((o) => o.kind === "building").concat(models).sort((a, b) => b.floors * b.floorHeight - a.floors * a.floorHeight || (a.id < b.id ? -1 : 1));
    const taken = new Footprints();
    let volume = 0;
    let counted = 0;
    let weighted = 0;
    let scored = 0;
    let population = 0;
    let maxHeight = 0;
    let residential = 0;
    let publicCount = 0;
    let industrial = 0;
    const standingBuildings = [];
    const copies = /* @__PURE__ */ new Map();
    let towers = 0;
    const freeTowers = Math.max(3, buildings.length * 0.05);
    for (const b of buildings) {
      const share = taken.freeShare(b);
      if (share < 0.25) continue;
      taken.add(b);
      const area = Math.min(RULES.maxFootprint, b.length * b.width);
      const height2 = Math.min(RULES.maxHeight, b.floors * Math.min(RULES.maxFloorHeight, b.floorHeight));
      const key = `${(_a = b.templateId) != null ? _a : b.category}|${b.floors}|${Math.round(b.length)}|${Math.round(b.width)}`;
      const k = ((_b = copies.get(key)) != null ? _b : 0) + 1;
      copies.set(key, k);
      let worth = k <= 20 ? 1 : Math.max(0.15, Math.sqrt(20 / k));
      if (b.floors > 16 && ++towers > freeTowers) worth *= 0.2;
      const v = area * height2;
      volume += v * share;
      scored += (v <= 15e3 ? v : 15e3 + (v - 15e3) * 0.15) * share * worth;
      counted += share;
      weighted += share * worth;
      maxHeight = Math.max(maxHeight, Math.min(RULES.maxHeight, b.floors * b.floorHeight));
      population += Math.round(buildingResidents({ ...b, length: area, width: 1, residents: null }, DEFAULT_POPULATION) * share);
      if (b.category === "residential") residential++;
      else if (b.category === "public") publicCount++;
      else if (b.category === "industrial") industrial++;
      standingBuildings.push(b);
    }
    const volumePoints = scored / RULES.m3PerPoint;
    const buildingPoints = weighted * RULES.pointsPerBuilding;
    const base = volumePoints + buildingPoints;
    const seen = /* @__PURE__ */ new Set();
    const once = (key) => seen.has(key) ? false : (seen.add(key), true);
    const axisKey = (points) => {
      const f2 = points.map((p) => `${Math.round(p.x / 4)},${Math.round(p.y / 4)}`);
      const r = [...f2].reverse();
      return f2.join(";") < r.join(";") ? f2.join(";") : r.join(";");
    };
    let roadKm = 0;
    let railKm = 0;
    let green = 0;
    let structures = 0;
    const perType = /* @__PURE__ */ new Map();
    const districts = [];
    const enterprises = [];
    for (const o of objects) {
      if (o.kind === "road") {
        if (once(`road:${axisKey(o.points)}`)) roadKm += linearLength(o) / 1e3;
      } else if (o.kind === "railway") {
        if (once(`rail:${axisKey(o.points)}`)) railKm += linearLength(o) / 1e3;
      } else if (o.kind === "district") districts.push(o.points);
      else if (o.kind === "enterprise") enterprises.push(o.points);
      else if (o.kind === "feature" && o.type !== "modelHouse" && o.type !== "refSeries") {
        const shape = shapeOf(o);
        if (!once(`f:${o.type}:${axisKey(o.points)}`)) continue;
        const layer = specOf(o.type).layer;
        const nth = ((_c = perType.get(o.type)) != null ? _c : 0) + 1;
        perType.set(o.type, nth);
        let pts;
        if (shape === "point") pts = layer === "commerce" ? 25 : layer === "structures" ? 10 : layer === "yards" ? 2 : 1;
        else if (shape === "line") pts = Math.min(5e3, featureLength(o)) / 100 * (layer === "nature" ? 3 : 1);
        else pts = Math.min(1e5, featureArea(o)) / 1e3 * (layer === "nature" ? 3 : 2);
        if (nth > 30) pts *= Math.sqrt(30 / nth);
        if (layer === "nature" || layer === "yards") green += pts;
        else structures += pts;
      }
    }
    const capped = [];
    const cap = (value, limit, id) => {
      if (value > limit + 1e-9) {
        capped.push(id);
        return limit;
      }
      return value;
    };
    const kmByBuildings = counted / RULES.buildingsPerKm;
    const roadPoints = cap(roadKm, RULES.freeRoadKm + kmByBuildings, "roads") * RULES.roadPointsPerKm;
    const railPoints = cap(railKm, RULES.freeRailKm + kmByBuildings, "rail") * RULES.railPointsPerKm;
    const greenPoints = cap(green, RULES.greenFree + base * RULES.greenShare, "green");
    const structurePoints = cap(structures, RULES.structuresFree + base * RULES.structuresShare, "structures");
    const countZones = (zones, min, usedZones) => {
      let n = 0;
      for (const poly of zones.slice(0, 500)) {
        if (n >= RULES.maxZones) break;
        let inside = 0;
        const members = [];
        for (const b of standingBuildings) {
          if (!usedZones.has(b.id) && pointInPolygon(b.center, poly)) {
            inside++;
            members.push(b.id);
            if (inside >= min) break;
          }
        }
        if (inside >= min) {
          n++;
          for (const id of members) usedZones.add(id);
        }
      }
      return n;
    };
    const goodDistricts = countZones(districts, RULES.districtMinBuildings, /* @__PURE__ */ new Set());
    const goodEnterprises = countZones(enterprises, 1, /* @__PURE__ */ new Set());
    const zonePoints = goodDistricts * RULES.districtPoints + goodEnterprises * RULES.enterprisePoints;
    const achievements = [
      { id: "housing", name: "Жильё", hint: "10 жилых зданий", done: residential >= 10 },
      { id: "public", name: "Общественный центр", hint: "3 общественных здания", done: publicCount >= 3 },
      { id: "industry", name: "Рабочие места", hint: "2 промышленных здания или предприятие с корпусом", done: industrial >= 2 || goodEnterprises >= 1 },
      { id: "transport", name: "Транспорт", hint: "1 км дорог или железнодорожных путей", done: roadKm + railKm >= 1 },
      { id: "green", name: "Зелёный город", hint: "озеленение и дворы: не меньше 30 баллов", done: greenPoints >= 30 },
      { id: "planning", name: "Планировка", hint: "район, внутри которого 5 зданий", done: goodDistricts >= 1 }
    ];
    const subtotal = base + roadPoints + railPoints + greenPoints + structurePoints + zonePoints;
    const bonus = subtotal * achievements.filter((a) => a.done).length * RULES.bonusPerAchievement;
    const kinds = new Set(standingBuildings.map((b) => {
      var _a2;
      return (_a2 = b.templateId) != null ? _a2 : b.category;
    })).size;
    const variety = Math.min(20, Math.max(0, kinds - 1)) * 30 + Math.min(60, perType.size) * 15;
    const rawScore = Math.round(subtotal + bonus + variety);
    const quality = assessQuality({ buildings: standingBuildings, objects, population, publicCount, roadKm, greenPoints, buildingBase: base });
    const score = Math.round(rawScore * quality.saturation * quality.value);
    const parts = {
      volume: Math.round(volumePoints),
      buildings: Math.round(buildingPoints),
      roads: Math.round(roadPoints),
      rail: Math.round(railPoints),
      green: Math.round(greenPoints),
      structures: Math.round(structurePoints),
      zones: Math.round(zonePoints),
      bonus: Math.round(bonus + variety),
      balance: 0
    };
    parts.balance = score - (parts.volume + parts.buildings + parts.roads + parts.rail + parts.green + parts.structures + parts.zones + parts.bonus);
    return {
      score,
      rawScore,
      quality,
      parts,
      metrics: {
        volume: Math.round(volume),
        population,
        buildings: standingBuildings.length,
        roadKm: round1(roadKm),
        railKm: round1(railKm),
        maxHeight: round1(maxHeight),
        greenPoints: Math.round(greenPoints),
        objects: objects.length
      },
      achievements,
      capped
    };
  }

  // src/modules/voxel/carTuning.ts
  var CAR_DEFAULTS = { vaz2103: { max: 42, reverse: 7, accel: 4.2, brake: 10, grip: 8.5, base: 2.42, steer: 0.68, softness: 1, offSpeed: 0.75, offGrip: 0.65, handGrip: 0.35 } };
  var CAR_FIELDS = {
    max: ["Максимальная скорость, м/с (42 ≈ 150 км/ч)", 5, 90],
    reverse: ["Задний ход, м/с", 2, 20],
    accel: ["Разгон, м/с²", 1, 15],
    brake: ["Торможение, м/с²", 2, 20],
    grip: ["Сцепление на дороге", 2, 20],
    steer: ["Угол руля, рад", 0.2, 0.9],
    softness: ["Мягкость подвески", 0, 3],
    offSpeed: ["Скорость вне дороги, доля", 0.2, 1],
    offGrip: ["Сцепление вне дороги, доля", 0.1, 1],
    handGrip: ["Ручник: остаток сцепления (меньше — сильнее занос)", 0.02, 0.6]
  };
  function cleanCars(raw) {
    var _a;
    const out = {};
    for (const [id, base] of Object.entries(CAR_DEFAULTS)) {
      const src = (_a = raw == null ? void 0 : raw[id]) != null ? _a : {};
      const car = { ...base };
      for (const [k, [, min, max]] of Object.entries(CAR_FIELDS)) {
        const v = src[k];
        if (typeof v === "number" && Number.isFinite(v)) car[k] = Math.max(min, Math.min(max, v));
      }
      out[id] = car;
    }
    return out;
  }

  // src/modules/rating/base64.ts
  var ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  function base64Url(bytes) {
    let out = "";
    let bits = 0;
    let acc = 0;
    for (const b of bytes) {
      acc = acc << 8 | b & 255;
      bits += 8;
      while (bits >= 6) {
        bits -= 6;
        out += ALPHABET[acc >> bits & 63];
      }
      acc &= (1 << bits) - 1;
    }
    if (bits > 0) out += ALPHABET[acc << 6 - bits & 63];
    return out;
  }

  // server/auth.ts
  var ApiError = class extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
      this.name = "ApiError";
    }
  };
  var MAX_SIGNATURE_AGE_S = 3 * 24 * 3600;
  var hex = (bytes) => bytes.map((b) => (b & 255).toString(16).padStart(2, "0")).join("");
  function sameText(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }
  function parseQuery(query) {
    const dec = (s2) => decodeURIComponent(s2.replace(/\+/g, " "));
    return query.replace(/^\?/, "").split("&").filter(Boolean).map((pair) => {
      const i = pair.indexOf("=");
      return i < 0 ? [dec(pair), ""] : [dec(pair.slice(0, i)), dec(pair.slice(i + 1))];
    });
  }
  var fail = (message = "Не удалось подтвердить вход. Закройте приложение и откройте снова.") => {
    throw new ApiError("auth", message);
  };
  function checkAge(seconds, nowS) {
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds - nowS > 600 || nowS - seconds > MAX_SIGNATURE_AGE_S) fail();
  }
  function verifyAuth(auth, cfg, crypto2, nowMs) {
    var _a, _b, _c, _d;
    const a = auth;
    if (!a || typeof a.data !== "string" || a.data.length === 0 || a.data.length > 8192) return fail("Нет данных для входа");
    const nowS = Math.floor(nowMs / 1e3);
    if (a.type === "guest") {
      if (!/^[A-Za-z0-9_-]{32,128}$/.test(a.data)) return fail();
      return { id: `web:${hex(crypto2.sha256(crypto2.utf8(a.data))).slice(0, 40)}`, platform: "web" };
    }
    let pairs;
    try {
      pairs = parseQuery(a.data);
    } catch {
      return fail();
    }
    const map = new Map(pairs);
    if (a.type === "telegram") {
      if (!cfg.telegramBotToken) throw new ApiError("not_configured", "На сервере рейтинга не задан TELEGRAM_BOT_TOKEN");
      const check = pairs.filter(([k]) => k !== "hash").sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0).map(([k, v]) => `${k}=${v}`).join("\n");
      const secret = crypto2.hmacSha256(crypto2.utf8("WebAppData"), crypto2.utf8(cfg.telegramBotToken));
      const expected = hex(crypto2.hmacSha256(secret, crypto2.utf8(check)));
      if (!sameText(expected, ((_a = map.get("hash")) != null ? _a : "").toLowerCase())) return fail();
      checkAge(Number(map.get("auth_date")), nowS);
      let id;
      try {
        id = JSON.parse((_b = map.get("user")) != null ? _b : "").id;
      } catch {
        return fail();
      }
      if (!Number.isSafeInteger(id) || id <= 0) return fail();
      return { id: `tg:${id}`, platform: "telegram" };
    }
    if (a.type === "vk") {
      if (!cfg.vkSecureKey || !cfg.vkAppId) throw new ApiError("not_configured", "На сервере рейтинга не заданы VK_SECURE_KEY и VK_APP_ID");
      const check = pairs.filter(([k]) => k.startsWith("vk_")).sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
      const expected = base64Url(crypto2.hmacSha256(crypto2.utf8(cfg.vkSecureKey), crypto2.utf8(check)));
      if (!sameText(expected, (_c = map.get("sign")) != null ? _c : "")) return fail();
      if (map.get("vk_app_id") !== String(cfg.vkAppId)) return fail();
      checkAge(Number(map.get("vk_ts")), nowS);
      const user = (_d = map.get("vk_user_id")) != null ? _d : "";
      if (!/^[1-9]\d{0,15}$/.test(user)) return fail();
      return { id: `vk:${user}`, platform: "vk" };
    }
    return fail("Неизвестный способ входа");
  }

  // server/admin.ts
  var str5 = (v) => String(v != null ? v : "");
  var num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  var flag = (v) => v === true || ["1", "true", "да", "TRUE"].includes(str5(v).trim());
  var AD_MAX_CHARS = 1e5;
  var NEWS_IMAGE_MAX_CHARS = 22e4;
  var JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  var isJpeg = (v, max) => typeof v === "string" && v.length <= max && JPEG.test(v);
  var adHash = (image) => textHash(image);
  var text2 = (v, max) => typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
  var isSuspicious = (c) => num(c.maxHeight) >= 150 && num(c.buildings) < 40;
  function readSetting(store, key, fallback) {
    const row = store.all("Settings").find((r) => str5(r.key) === key);
    return row ? str5(row.value) : fallback;
  }
  function writeSetting(store, key, value) {
    if (store.all("Settings").some((r) => str5(r.key) === key)) store.update("Settings", key, { value });
    else store.insert("Settings", { key, value });
  }
  function weekMonday(ms) {
    const d = new Date(ms);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
    return d.toISOString().slice(0, 10);
  }
  var DEFAULT_PREMIUM_TEXT = "Спасибо, что поддерживаете проект! У вас активен премиум: ваш город выделен золотом в рейтинге и виден всем игрокам.";
  var premiumText = (store) => readSetting(store, "premiumText", DEFAULT_PREMIUM_TEXT) || DEFAULT_PREMIUM_TEXT;
  var premiumActive = (p, nowMs) => !!p && Date.parse(str5(p.premiumUntil)) > nowMs;
  function publicCars(store) {
    let raw = null;
    try {
      raw = JSON.parse(readSetting(store, "cars", "") || "null");
    } catch {
      raw = null;
    }
    return cleanCars(raw);
  }
  function publicNews(store) {
    const rows = store.all("News").sort((a, b) => (flag(b.pinned) ? 1 : 0) - (flag(a.pinned) ? 1 : 0) || (str5(a.createdAt) < str5(b.createdAt) ? 1 : -1)).slice(0, 8);
    return {
      title: readSetting(store, "newsTitle", "Новости проекта"),
      // картинки читаются с Google Drive медленно: только у трёх свежих новостей
      items: rows.map((r, i) => {
        let image = "";
        if (i < 3 && str5(r.fileId)) try {
          image = store.readFile(str5(r.fileId));
        } catch {
          image = "";
        }
        return { id: str5(r.newsId), title: str5(r.title), body: str5(r.body), image, createdAt: str5(r.createdAt), pinned: flag(r.pinned) };
      })
    };
  }
  var AD_SLOTS = ["adImage", "adImage2", "adImage3", "adImage4"];
  var cleanSlot = (v) => AD_SLOTS.includes(String(v)) ? String(v) : "adImage";
  function submitAd(ctx, owner, image, cityId = "", objectId = "", slot = "adImage") {
    if (!isJpeg(image, AD_MAX_CHARS)) throw new ApiError("bad_request", "Картинка не подходит: нужен JPEG до 100 КБ");
    const hash = adHash(image);
    const found = ctx.store.all("Moderation").find((r) => str5(r.hash) === hash);
    if (found) return { status: str5(found.status), hash };
    const pending = ctx.store.all("Moderation").filter((r) => str5(r.ownerId) === owner && str5(r.status) === "pending").length;
    if (pending >= 5) throw new ApiError("limit", "У вас уже есть картинки, ожидающие проверки. Дождитесь решения.");
    ctx.store.insert("Moderation", {
      adId: ctx.uuid(),
      ownerId: owner,
      cityId,
      objectId,
      slot: cleanSlot(slot),
      hash,
      fileId: ctx.store.writeFile(image),
      status: "pending",
      reason: "",
      createdAt: new Date(ctx.now()).toISOString(),
      decidedAt: ""
    });
    return { status: "pending", hash };
  }
  function moderateSnapshotAds(ctx, owner, cityId, objects) {
    let stripped = 0;
    for (const o of objects) {
      for (const slot of AD_SLOTS) {
        const image = o[slot];
        if (typeof image !== "string" || !image) continue;
        if (slot === "adImage" && !(o.type === "billboard" || o.banner || o.type === "shawarmaTent")) continue;
        const status = submitAdSafe(ctx, owner, image, cityId, o.id, slot);
        if (status !== "approved") {
          o[slot] = "";
          stripped++;
        }
      }
    }
    return stripped;
  }
  function submitAdSafe(ctx, owner, image, cityId, objectId, slot) {
    try {
      return submitAd(ctx, owner, image, cityId, objectId, slot).status;
    } catch {
      return "pending";
    }
  }
  var log = (ctx, action, target, detail = "") => {
    ctx.store.insert("AdminLog", { logId: ctx.uuid(), at: new Date(ctx.now()).toISOString(), admin: ctx.adminId, action, target, detail: detail.slice(0, 300) });
  };
  var byDay = (rows, field, days, now) => {
    const out = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = new Date(now - i * 864e5).toISOString().slice(0, 10);
      out.push({ day, n: rows.filter((r) => str5(r[field]).slice(0, 10) === day).length });
    }
    return out;
  };
  function runAdmin(ctx, body) {
    var _a, _b;
    const { store } = ctx;
    const now = ctx.now();
    const op = str5(body.op);
    const players = () => store.all("Players");
    const cities = () => store.all("Cities");
    switch (op) {
      case "overview": {
        const p = players();
        const c = cities();
        const ads = store.all("Moderation");
        const visible = c.filter((r) => !flag(r.hidden));
        const platforms = {};
        for (const r of p) platforms[str5(r.platform)] = ((_a = platforms[str5(r.platform)]) != null ? _a : 0) + 1;
        return {
          players: p.length,
          banned: p.filter((r) => flag(r.banned)).length,
          premium: p.filter((r) => premiumActive(r, now)).length,
          cities: c.length,
          visible: visible.length,
          hidden: c.length - visible.length,
          suspicious: visible.filter(isSuspicious).length,
          pendingAds: ads.filter((r) => str5(r.status) === "pending").length,
          platforms,
          avgScore: visible.length ? Math.round(visible.reduce((s2, r) => s2 + num(r.score), 0) / visible.length) : 0,
          newPlayers: byDay(p, "createdAt", 14, now),
          newCities: byDay(c, "createdAt", 14, now),
          updatedCities: byDay(c, "updatedAt", 14, now),
          top: visible.sort((a, b) => num(b.score) - num(a.score)).slice(0, 5).map((r) => ({ cityName: str5(r.cityName), playerName: str5(r.playerName), score: num(r.score) }))
        };
      }
      case "cities": {
        const pl = new Map(players().map((r) => [str5(r.accountId), r]));
        return {
          cities: cities().sort((a, b) => num(b.score) - num(a.score)).map((r) => ({
            cityId: str5(r.cityId),
            cityName: str5(r.cityName),
            playerName: str5(r.playerName),
            ownerId: str5(r.ownerId),
            platform: str5(r.platform),
            score: num(r.score),
            buildings: num(r.buildings),
            maxHeight: num(r.maxHeight),
            population: num(r.population),
            hidden: flag(r.hidden),
            suspicious: isSuspicious(r),
            premium: premiumActive(pl.get(str5(r.ownerId)), now),
            updatedAt: str5(r.updatedAt)
          }))
        };
      }
      case "citySet": {
        const id = str5(body.cityId);
        const row = cities().find((r) => str5(r.cityId) === id);
        if (!row) throw new ApiError("not_found", "Город не найден");
        const action = str5(body.act);
        if (action === "hide" || action === "show") {
          store.update("Cities", id, { hidden: action === "hide" ? "да" : "" });
          log(ctx, `city.${action}`, id, str5(row.cityName));
        } else if (action === "delete") {
          ctx.removeCity(id);
          log(ctx, "city.delete", id, str5(row.cityName));
        } else throw new ApiError("bad_request", "Неизвестное действие");
        return { ok: true };
      }
      case "rescore": {
        const todo = cities().filter((r) => num(r.ruleVer) !== RULES_VERSION);
        let done = 0;
        let failed = 0;
        const week = weekMonday(now);
        for (const r of todo.slice(0, 3)) {
          try {
            const snap = parseSnapshot(JSON.parse(store.readFile(str5(r.fileId))));
            const d = scoreCity(snap.objects, new Date(now).getUTCFullYear());
            store.update("Cities", str5(r.cityId), {
              score: d.score,
              rawScore: d.rawScore,
              quality: Math.round(d.quality.value * 100),
              ruleVer: RULES_VERSION,
              weekBase: d.score,
              weekKey: week,
              population: d.metrics.population,
              maxHeight: d.metrics.maxHeight,
              green: d.metrics.greenPoints,
              buildings: d.metrics.buildings
            });
            done++;
          } catch {
            store.update("Cities", str5(r.cityId), { ruleVer: RULES_VERSION });
            failed++;
          }
        }
        log(ctx, "rating.rescore", "", `пересчитано: ${done}, пропущено: ${failed}`);
        return { done, failed, left: Math.max(0, todo.length - 3) };
      }
      case "hideSuspicious": {
        let n = 0;
        for (const r of cities()) if (!flag(r.hidden) && isSuspicious(r)) {
          store.update("Cities", str5(r.cityId), { hidden: "да" });
          n++;
        }
        log(ctx, "city.hideSuspicious", "", `скрыто: ${n}`);
        return { hidden: n };
      }
      case "players": {
        const c = cities();
        return {
          players: players().map((r) => {
            const mine = c.filter((x) => str5(x.ownerId) === str5(r.accountId));
            return {
              accountId: str5(r.accountId),
              name: str5(r.name),
              platform: str5(r.platform),
              createdAt: str5(r.createdAt),
              banned: flag(r.banned),
              premiumUntil: premiumActive(r, now) ? str5(r.premiumUntil) : "",
              note: str5(r.note),
              cities: mine.length,
              bestScore: Math.max(0, ...mine.map((x) => num(x.score)))
            };
          })
        };
      }
      case "playerSet": {
        const id = str5(body.accountId);
        const row = players().find((r) => str5(r.accountId) === id);
        if (!row) throw new ApiError("not_found", "Игрок не найден");
        const patch = {};
        const notes = [];
        if (typeof body.banned === "boolean") {
          patch.banned = body.banned ? "да" : "";
          notes.push(body.banned ? "бан" : "разбан");
        }
        if (typeof body.premiumDays === "number" && Number.isFinite(body.premiumDays)) {
          const days = Math.max(0, Math.min(3650, Math.round(body.premiumDays)));
          const from = Math.max(now, premiumActive(row, now) ? Date.parse(str5(row.premiumUntil)) : 0);
          patch.premiumUntil = days === 0 ? "" : new Date(from + days * 864e5).toISOString();
          notes.push(days === 0 ? "премиум снят" : `премиум +${days} дн.`);
        }
        if (typeof body.note === "string") {
          patch.note = text2(body.note, 200);
          notes.push("заметка");
        }
        if (!notes.length) throw new ApiError("bad_request", "Нечего менять");
        store.update("Players", id, patch);
        log(ctx, "player.set", `${id} ${str5(row.name)}`, notes.join(", "));
        return { ok: true };
      }
      case "ads": {
        return {
          ads: store.all("Moderation").sort((a, b) => (str5(a.status) === "pending" ? 0 : 1) - (str5(b.status) === "pending" ? 0 : 1) || (str5(a.createdAt) < str5(b.createdAt) ? 1 : -1)).slice(0, 40).map((r) => {
            let image = "";
            if (str5(r.status) === "pending" && str5(r.fileId)) try {
              image = store.readFile(str5(r.fileId));
            } catch {
              image = "";
            }
            const owner = players().find((p) => str5(p.accountId) === str5(r.ownerId));
            return { adId: str5(r.adId), ownerName: str5(owner == null ? void 0 : owner.name), ownerId: str5(r.ownerId), status: str5(r.status), reason: str5(r.reason), createdAt: str5(r.createdAt), image };
          })
        };
      }
      case "adDecide": {
        const id = str5(body.adId);
        const ad = store.all("Moderation").find((r) => str5(r.adId) === id);
        if (!ad) throw new ApiError("not_found", "Картинка не найдена");
        const approve = body.decision === "approve";
        if (!approve && body.decision !== "reject") throw new ApiError("bad_request", "Неизвестное решение");
        store.update("Moderation", id, { status: approve ? "approved" : "rejected", reason: approve ? "" : text2(body.reason, 200), decidedAt: new Date(now).toISOString() });
        if (approve) {
          const image = str5(ad.fileId) ? store.readFile(str5(ad.fileId)) : "";
          for (const c of cities().filter((x) => str5(x.ownerId) === str5(ad.ownerId))) {
            const snap = JSON.parse(store.readFile(str5(c.fileId)));
            let changed = false;
            for (const o of (_b = snap.objects) != null ? _b : []) if (o.id === str5(ad.objectId) && image) {
              o[cleanSlot(ad.slot)] = image;
              changed = true;
            }
            if (changed) {
              const old = str5(c.fileId);
              store.update("Cities", str5(c.cityId), { fileId: store.writeFile(JSON.stringify(snap)) });
              store.deleteFile(old);
            }
          }
        }
        log(ctx, `ad.${approve ? "approve" : "reject"}`, id, str5(ad.ownerId));
        return { ok: true };
      }
      case "newsList":
        return publicNews(store);
      case "newsSave": {
        const title = text2(body.title, 80);
        const content = text2(body.body, 4e3);
        if (!title) throw new ApiError("bad_request", "Нужен заголовок новости");
        const image = body.image;
        if (image !== void 0 && image !== "" && !isJpeg(image, NEWS_IMAGE_MAX_CHARS)) throw new ApiError("bad_request", "Картинка новости: JPEG до 160 КБ");
        const id = str5(body.newsId);
        const existing = id ? store.all("News").find((r) => str5(r.newsId) === id) : void 0;
        const stamp = new Date(now).toISOString();
        let fileId = existing ? str5(existing.fileId) : "";
        if (typeof image === "string") {
          if (fileId) store.deleteFile(fileId);
          fileId = image ? store.writeFile(image) : "";
        }
        const fields = { title, body: content, fileId, pinned: body.pinned === true ? "да" : "", updatedAt: stamp };
        if (existing) store.update("News", id, fields);
        else store.insert("News", { newsId: ctx.uuid(), createdAt: stamp, ...fields });
        log(ctx, existing ? "news.edit" : "news.add", id, title);
        return { ok: true };
      }
      case "newsDelete": {
        const id = str5(body.newsId);
        const row = store.all("News").find((r) => str5(r.newsId) === id);
        if (!row) throw new ApiError("not_found", "Новость не найдена");
        if (str5(row.fileId)) store.deleteFile(str5(row.fileId));
        store.remove("News", id);
        log(ctx, "news.delete", id, str5(row.title));
        return { ok: true };
      }
      case "settingsGet":
        return { newsTitle: readSetting(store, "newsTitle", "Новости проекта"), premiumText: premiumText(store) };
      case "settingsSet": {
        let changed = false;
        if (body.newsTitle !== void 0) {
          const title = text2(body.newsTitle, 40);
          if (!title) throw new ApiError("bad_request", "Название блока не может быть пустым");
          writeSetting(store, "newsTitle", title);
          log(ctx, "settings.newsTitle", "", title);
          changed = true;
        }
        if (body.premiumText !== void 0) {
          const note = text2(body.premiumText, 400);
          writeSetting(store, "premiumText", note);
          log(ctx, "settings.premiumText", "", note.slice(0, 80));
          changed = true;
        }
        if (!changed) throw new ApiError("bad_request", "Нечего менять");
        return { ok: true };
      }
      case "carsGet":
        return { cars: publicCars(store) };
      case "carsSet": {
        writeSetting(store, "cars", JSON.stringify(cleanCars(body.cars)));
        log(ctx, "settings.cars", "", "");
        return { ok: true };
      }
      case "log":
        return { log: store.all("AdminLog").sort((a, b) => str5(a.at) < str5(b.at) ? 1 : -1).slice(0, 100).map((r) => ({ at: str5(r.at), action: str5(r.action), target: str5(r.target), detail: str5(r.detail) })) };
      default:
        throw new ApiError("bad_request", "Неизвестная команда админ-панели");
    }
  }

  // src/modules/rating/protocol.ts
  var SORTS = ["score", "week", "population", "height", "green", "likes"];

  // server/core.ts
  var TABLES = {
    Cities: ["cityId", "cityName", "playerName", "score", "weekBase", "weekKey", "population", "maxHeight", "green", "buildings", "platform", "hidden", "version", "updatedAt", "createdAt", "publishedMs", "ownerId", "projectId", "fileId", "fingerprint", "quality", "rawScore", "ruleVer", "views"],
    Players: ["accountId", "name", "platform", "createdAt", "banned", "premiumUntil", "note"],
    Links: ["identity", "accountId"],
    LinkCodes: ["codeHash", "accountId", "expiresMs"],
    Requests: ["requestId", "cityId", "fromId", "message", "status", "updatedAt"],
    Moderation: ["adId", "ownerId", "cityId", "objectId", "slot", "hash", "fileId", "status", "reason", "createdAt", "decidedAt"],
    News: ["newsId", "title", "body", "fileId", "pinned", "createdAt", "updatedAt"],
    Settings: ["key", "value"],
    AdminLog: ["logId", "at", "admin", "action", "target", "detail"],
    Likes: ["likeId", "cityId", "accountId", "createdAt"],
    Proposals: ["proposalId", "cityId", "fromId", "note", "added", "changed", "removed", "baseVersion", "fileId", "status", "createdAt"]
  };
  var LIMITS2 = {
    citiesPerPlayer: 10,
    publishIntervalMs: 15e3,
    pendingRequestsPerPlayer: 20,
    pendingProposalsPerCity: 20,
    topDefault: 50,
    topMax: 100,
    newGuestsPerHour: 300,
    linkAttempts: 8,
    linkCodeTtlMs: 10 * 60 * 1e3,
    likesPerDay: 30
  };
  var MAX_BODY_CHARS = 3e7;
  var MAX_UNPACKED_CHARS = MAX_SNAPSHOT_CHARS + 2e5;
  var READ_ONLY_ACTIONS = /* @__PURE__ */ new Set(["photo", "ping", "top", "city", "me", "myCity", "proposal", "news", "cars"]);
  function weekKey(ms) {
    const d = new Date(ms);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
    return d.toISOString().slice(0, 10);
  }
  function cleanText(v, max) {
    if (typeof v !== "string") return "";
    return v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  }
  function fingerprint(objects) {
    const blds = objects.filter((o) => o.kind === "building");
    if (blds.length < 15) return "";
    let minX = Infinity;
    let minY = Infinity;
    for (const b of blds) if (b.kind === "building") {
      minX = Math.min(minX, b.center.x);
      minY = Math.min(minY, b.center.y);
    }
    const parts = [];
    for (const b of blds) if (b.kind === "building") parts.push(`${Math.round(b.length)},${Math.round(b.width)},${b.floors},${Math.round(b.center.x - minX)},${Math.round(b.center.y - minY)}`);
    return textHash(parts.sort().join(";"));
  }
  var str6 = (v) => String(v != null ? v : "");
  var num2 = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  var flag2 = (v) => v === true || ["1", "true", "да", "TRUE"].includes(str6(v).trim());
  var isId = (v) => typeof v === "string" && v.length > 0 && v.length <= 100;
  function createServer(deps2) {
    const { store } = deps2;
    const iso = () => new Date(deps2.now()).toISOString();
    const find = (table, key) => store.all(table).find((r) => str6(r[TABLES[table][0]]) === key);
    const hexHash = (text3) => deps2.crypto.sha256(deps2.crypto.utf8(text3)).map((b) => (b & 255).toString(16).padStart(2, "0")).join("");
    const bannedAccounts = () => new Set(store.all("Players").filter((p) => flag2(p.banned)).map((p) => str6(p.accountId)));
    const gainOf = (r, week) => str6(r.weekKey) === week ? Math.max(0, num2(r.score) - num2(r.weekBase)) : 0;
    function likeCounts() {
      var _a;
      const m = /* @__PURE__ */ new Map();
      for (const l of store.all("Likes")) m.set(str6(l.cityId), ((_a = m.get(str6(l.cityId))) != null ? _a : 0) + 1);
      return m;
    }
    function ranked(sort) {
      const week = weekKey(deps2.now());
      const banned = bannedAccounts();
      const premiumIds = new Set(store.all("Players").filter((p) => premiumActive(p, deps2.now())).map((p) => str6(p.accountId)));
      const likes = likeCounts();
      const rows = store.all("Cities").filter((r) => !flag2(r.hidden) && !banned.has(str6(r.ownerId))).map((r) => {
        var _a;
        const n = (_a = likes.get(str6(r.cityId))) != null ? _a : 0;
        return {
          premium: premiumIds.has(str6(r.ownerId)),
          place: 0,
          cityId: str6(r.cityId),
          cityName: str6(r.cityName),
          playerName: str6(r.playerName),
          platform: str6(r.platform),
          // итоговый рейтинг: баллы города с учётом качества × множитель лайков
          score: Math.round(num2(r.score) * likeMultiplier(n)),
          baseScore: num2(r.score),
          likes: n,
          quality: num2(r.quality) || 0,
          weekGain: gainOf(r, week),
          population: num2(r.population),
          maxHeight: num2(r.maxHeight),
          green: num2(r.green),
          buildings: num2(r.buildings),
          updatedAt: str6(r.updatedAt),
          views: num2(r.views)
        };
      });
      const value = (r) => sort === "week" ? r.weekGain : sort === "population" ? r.population : sort === "height" ? r.maxHeight : sort === "green" ? r.green : sort === "likes" ? r.likes : r.score;
      const list = sort === "score" ? rows : rows.filter((r) => value(r) > 0);
      list.sort((a, b) => value(b) - value(a) || b.score - a.score || (a.updatedAt < b.updatedAt ? -1 : a.updatedAt > b.updatedAt ? 1 : 0));
      list.forEach((r, i) => {
        r.place = i + 1;
      });
      return list;
    }
    function top(body) {
      const sort = SORTS.includes(body.sort) ? body.sort : "score";
      const limit = Math.min(LIMITS2.topMax, Math.max(1, Math.floor(Number(body.limit)) || LIMITS2.topDefault));
      const focusIds = new Set(Array.isArray(body.focus) ? body.focus.slice(0, 20).filter(isId) : []);
      const list = ranked(sort);
      return { rows: list.slice(0, limit), total: list.length, focus: list.filter((r) => focusIds.has(r.cityId)) };
    }
    const visibleCity = (cityId) => {
      const row = isId(cityId) ? find("Cities", cityId) : void 0;
      if (!row || flag2(row.hidden) || bannedAccounts().has(str6(row.ownerId))) throw new ApiError("not_found", "Город не найден: возможно, автор снял его с рейтинга");
      return row;
    };
    function city(body) {
      const row = visibleCity(body.cityId);
      const info = ranked("score").find((r) => r.cityId === str6(row.cityId));
      return { info, version: num2(row.version), snapshot: JSON.parse(store.readFile(str6(row.fileId))) };
    }
    const accountOf = (who) => {
      var _a;
      return str6((_a = find("Links", who.id)) == null ? void 0 : _a.accountId) || who.id;
    };
    function ensurePlayer(accountId, platform, rawName) {
      const name = cleanText(rawName, 40);
      const existing = find("Players", accountId);
      if (existing && flag2(existing.banned)) throw new ApiError("banned", "Участие в рейтинге ограничено модератором");
      if (existing) {
        if (name && name !== str6(existing.name)) {
          store.update("Players", accountId, { name });
          for (const c of store.all("Cities")) if (str6(c.ownerId) === accountId) store.update("Cities", str6(c.cityId), { playerName: name });
        }
        return name || str6(existing.name);
      }
      if (name.length < 2) throw new ApiError("name_required", "Укажите имя игрока (не короче 2 символов)");
      if (platform === "web" && deps2.hit("new-guests", 3600) > LIMITS2.newGuestsPerHour) throw new ApiError("busy", "Слишком много новых игроков за последний час. Попробуйте позже.");
      store.insert("Players", { accountId, name, platform, createdAt: iso() });
      return name;
    }
    const nameOf = (accountId) => {
      var _a;
      return str6((_a = find("Players", accountId)) == null ? void 0 : _a.name) || "Игрок";
    };
    const ownCity = (accountId, cityId) => {
      const row = isId(cityId) ? find("Cities", cityId) : void 0;
      if (!row || str6(row.ownerId) !== accountId) throw new ApiError("forbidden", "Это не ваш город");
      return row;
    };
    function publish(accountId, platform, body) {
      var _a, _b, _c;
      const projectId = body.projectId;
      if (!isId(projectId)) throw new ApiError("bad_request", "Нет идентификатора проекта");
      const text3 = JSON.stringify((_a = body.snapshot) != null ? _a : null);
      if (text3.length > MAX_SNAPSHOT_CHARS) throw new ApiError("too_large", "Город слишком большой для рейтинга");
      const parsed = parseSnapshot(body.snapshot);
      if (parsed.objects.length < MIN_PUBLISH_OBJECTS) throw new ApiError("too_small", `Для участия постройте хотя бы ${MIN_PUBLISH_OBJECTS} объектов`);
      if (parsed.project.passport.history.startsWith("Синтетический город")) throw new ApiError("synthetic", "Тестовые города не участвуют в рейтинге");
      const cityName = cleanText(parsed.project.passport.name || parsed.project.name, 60);
      if (!cityName) throw new ApiError("bad_request", "У города должно быть название");
      const cities = store.all("Cities");
      const existing = cities.find((c) => str6(c.ownerId) === accountId && str6(c.projectId) === projectId);
      if (existing) {
        if (deps2.now() - num2(existing.publishedMs) < LIMITS2.publishIntervalMs) throw new ApiError("too_often", "Слишком часто. Повторите через несколько секунд.");
        if (body.force !== true && Number(body.baseVersion) !== num2(existing.version)) {
          throw new ApiError("conflict", "В рейтинге лежит другая версия этого города (например, опубликованная с другого устройства)");
        }
      } else if (body.force !== true && Number(body.baseVersion) > 0) {
        throw new ApiError("conflict", "Этот город снят с рейтинга (возможно, с другого устройства)");
      } else if (cities.filter((c) => str6(c.ownerId) === accountId).length >= LIMITS2.citiesPerPlayer) {
        throw new ApiError("limit", `Не больше ${LIMITS2.citiesPerPlayer} городов от одного игрока`);
      }
      const print = fingerprint(parsed.objects);
      if (print && cities.some((c) => str6(c.fingerprint) === print && str6(c.ownerId) !== accountId)) {
        throw new ApiError("copy", "Такой город уже есть в рейтинге у другого игрока. Копии чужих городов не принимаются.");
      }
      const playerName = ensurePlayer(accountId, platform, body.playerName);
      const cityId = existing ? str6(existing.cityId) : deps2.uuid();
      const details = scoreCity(parsed.objects, new Date(deps2.now()).getUTCFullYear());
      moderateSnapshotAds(adCtx(accountId), accountId, cityId, parsed.objects);
      const snapshot = buildSnapshot({ ...parsed.project, passport: { ...parsed.project.passport, name: cityName } }, parsed.objects, cityId);
      const fileId = store.writeFile(JSON.stringify(snapshot));
      const week = weekKey(deps2.now());
      const weekBase = !existing ? details.score : str6(existing.weekKey) === week ? num2(existing.weekBase) : num2(existing.score);
      const version = existing ? num2(existing.version) + 1 : 1;
      const fields = {
        cityName,
        playerName,
        score: details.score,
        weekBase,
        weekKey: week,
        population: details.metrics.population,
        maxHeight: details.metrics.maxHeight,
        green: details.metrics.greenPoints,
        buildings: details.metrics.buildings,
        version,
        updatedAt: iso(),
        publishedMs: deps2.now(),
        fileId,
        fingerprint: print
      };
      if (existing) {
        store.update("Cities", cityId, fields);
        store.deleteFile(str6(existing.fileId));
      } else {
        store.insert("Cities", { cityId, platform, hidden: "", createdAt: iso(), ownerId: accountId, projectId, ...fields });
      }
      const list = ranked("score");
      return { cityId, version, score: details.score, details, place: (_c = (_b = list.find((r) => r.cityId === cityId)) == null ? void 0 : _b.place) != null ? _c : 0, total: list.length };
    }
    function removeProposal(p) {
      if (str6(p.fileId)) store.deleteFile(str6(p.fileId));
      store.remove("Proposals", str6(p.proposalId));
    }
    function dropCity(cityId, fileId) {
      for (const l of store.all("Likes")) if (str6(l.cityId) === cityId) store.remove("Likes", str6(l.likeId));
      for (const r of store.all("Requests")) if (str6(r.cityId) === cityId) store.remove("Requests", str6(r.requestId));
      for (const p of store.all("Proposals")) if (str6(p.cityId) === cityId) removeProposal(p);
      for (const l of store.all("Likes")) if (str6(l.cityId) === cityId) store.remove("Likes", str6(l.likeId));
      store.deleteFile(fileId);
      store.remove("Cities", cityId);
    }
    const adCtx = (adminId) => ({
      store,
      now: deps2.now,
      uuid: deps2.uuid,
      adminId,
      removeCity: (id) => {
        const row = find("Cities", id);
        if (row) dropCity(id, str6(row.fileId));
      }
    });
    const isAdmin = (identity) => {
      var _a;
      return ((_a = deps2.config.adminIds) != null ? _a : []).includes(identity);
    };
    function unpublish(accountId, body) {
      const row = ownCity(accountId, body.cityId);
      const cityId = str6(row.cityId);
      if (flag2(row.hidden)) throw new ApiError("hidden", "Город скрыт модератором. Снять и опубликовать его заново нельзя.");
      for (const r of store.all("Requests")) if (str6(r.cityId) === cityId) store.remove("Requests", str6(r.requestId));
      for (const p of store.all("Proposals")) if (str6(p.cityId) === cityId) removeProposal(p);
      store.deleteFile(str6(row.fileId));
      store.remove("Cities", cityId);
      return { ok: true };
    }
    function requestAccess(accountId, platform, body) {
      const row = visibleCity(body.cityId);
      if (str6(row.ownerId) === accountId) throw new ApiError("own_city", "Это ваш собственный город");
      ensurePlayer(accountId, platform, body.playerName);
      const requests = store.all("Requests");
      const mine = requests.find((r) => str6(r.cityId) === str6(row.cityId) && str6(r.fromId) === accountId);
      if (mine && (str6(mine.status) === "pending" || str6(mine.status) === "approved")) return { requestId: str6(mine.requestId), status: str6(mine.status) };
      if (requests.filter((r) => str6(r.fromId) === accountId && str6(r.status) === "pending").length >= LIMITS2.pendingRequestsPerPlayer) {
        throw new ApiError("limit", "Слишком много запросов без ответа");
      }
      if (mine && deps2.now() - Date.parse(str6(mine.updatedAt)) < 24 * 3600 * 1e3) throw new ApiError("too_often", "Автор уже ответил на ваш запрос. Повторить можно через сутки.");
      const message = cleanText(body.message, 300);
      if (mine) {
        store.update("Requests", str6(mine.requestId), { message, status: "pending", updatedAt: iso() });
        return { requestId: str6(mine.requestId), status: "pending" };
      }
      const requestId = deps2.uuid();
      store.insert("Requests", { requestId, cityId: str6(row.cityId), fromId: accountId, message, status: "pending", updatedAt: iso() });
      return { requestId, status: "pending" };
    }
    function resolveRequest(accountId, body) {
      const req = isId(body.requestId) ? find("Requests", body.requestId) : void 0;
      if (!req) throw new ApiError("not_found", "Запрос не найден");
      ownCity(accountId, str6(req.cityId));
      const next = { approve: "approved", deny: "denied", revoke: "revoked" };
      const status = next[str6(body.decision)];
      const from = str6(req.status);
      if (!status || (status === "revoked" ? from !== "approved" : from !== "pending")) throw new ApiError("bad_request", "Это действие сейчас недоступно");
      store.update("Requests", str6(req.requestId), { status, updatedAt: iso() });
      if (status === "revoked") {
        for (const p of store.all("Proposals")) if (str6(p.cityId) === str6(req.cityId) && str6(p.fromId) === str6(req.fromId) && str6(p.status) === "pending") removeProposal(p);
      }
      return { status };
    }
    const hasAccess = (accountId, cityId) => store.all("Requests").some((r) => str6(r.cityId) === cityId && str6(r.fromId) === accountId && str6(r.status) === "approved");
    function submitProposal(accountId, body) {
      var _a;
      const row = visibleCity(body.cityId);
      const cityId = str6(row.cityId);
      if (bannedAccounts().has(accountId)) throw new ApiError("banned", "Участие в рейтинге ограничено модератором");
      if (!hasAccess(accountId, cityId)) throw new ApiError("forbidden", "Автор не давал вам разрешение на редактирование этого города");
      if (JSON.stringify((_a = body.changes) != null ? _a : null).length > MAX_SNAPSHOT_CHARS) throw new ApiError("too_large", "Слишком большой объём правок");
      const changes = parseChanges(body.changes, cityId);
      const counts = countChanges(changes);
      if (counts.added + counts.changed + counts.removed === 0) throw new ApiError("empty", "Изменений нет");
      const proposals = store.all("Proposals");
      for (const p of proposals) if (str6(p.cityId) === cityId && str6(p.fromId) === accountId) removeProposal(p);
      if (proposals.filter((p) => str6(p.cityId) === cityId && str6(p.fromId) !== accountId && str6(p.status) === "pending").length >= LIMITS2.pendingProposalsPerCity) {
        throw new ApiError("limit", "У автора слишком много нерассмотренных правок");
      }
      const proposalId = deps2.uuid();
      store.insert("Proposals", {
        proposalId,
        cityId,
        fromId: accountId,
        note: cleanText(body.note, 300),
        ...counts,
        baseVersion: Math.max(0, Math.floor(Number(body.baseVersion)) || 0),
        fileId: store.writeFile(JSON.stringify(changes)),
        status: "pending",
        createdAt: iso()
      });
      return { proposalId };
    }
    function view(accountId, body) {
      var _a;
      const row = visibleCity(body.cityId);
      const cityId = str6(row.cityId);
      if (str6(row.ownerId) !== accountId && deps2.hit(`view:${accountId}:${cityId}`, 6 * 3600) === 1) store.update("Cities", cityId, { views: num2(row.views) + 1 });
      return { views: num2((_a = find("Cities", cityId)) == null ? void 0 : _a.views) };
    }
    function like(accountId, body) {
      const row = visibleCity(body.cityId);
      const cityId = str6(row.cityId);
      if (bannedAccounts().has(accountId)) throw new ApiError("banned", "Участие в рейтинге ограничено модератором");
      if (str6(row.ownerId) === accountId) throw new ApiError("own_city", "За свой город лайк поставить нельзя");
      const all = store.all("Likes");
      const mine = all.find((l) => str6(l.cityId) === cityId && str6(l.accountId) === accountId);
      const want = body.on !== false;
      if (!want) {
        if (mine) store.remove("Likes", str6(mine.likeId));
      } else if (!mine) {
        if (!store.all("Cities").some((c) => str6(c.ownerId) === accountId && !flag2(c.hidden))) throw new ApiError("need_city", "Лайки ставят игроки со своим городом в рейтинге: опубликуйте свой город.");
        const since = deps2.now() - 24 * 3600 * 1e3;
        if (all.filter((l) => str6(l.accountId) === accountId && Date.parse(str6(l.createdAt)) > since).length >= LIMITS2.likesPerDay) throw new ApiError("limit", "Сегодня вы уже поставили много лайков. Продолжите завтра.");
        store.insert("Likes", { likeId: deps2.uuid(), cityId, accountId, createdAt: iso() });
      }
      const count2 = store.all("Likes").filter((l) => str6(l.cityId) === cityId).length;
      return { likes: count2, liked: want };
    }
    function ownProposal(accountId, proposalId) {
      const p = isId(proposalId) ? find("Proposals", proposalId) : void 0;
      if (!p) throw new ApiError("not_found", "Правки не найдены: возможно, соавтор прислал новые");
      ownCity(accountId, str6(p.cityId));
      if (str6(p.status) !== "pending") throw new ApiError("bad_request", "Эти правки уже рассмотрены");
      return p;
    }
    function proposal(accountId, body) {
      const p = ownProposal(accountId, body.proposalId);
      return { changes: JSON.parse(store.readFile(str6(p.fileId))) };
    }
    function resolveProposal(accountId, body) {
      const p = ownProposal(accountId, body.proposalId);
      if (body.decision !== "accept" && body.decision !== "reject") throw new ApiError("bad_request", "Неизвестное решение");
      store.deleteFile(str6(p.fileId));
      store.update("Proposals", str6(p.proposalId), { status: body.decision === "accept" ? "accepted" : "rejected", fileId: "" });
      return { ok: true };
    }
    function me(accountId) {
      var _a, _b;
      const cities = store.all("Cities");
      const byId = new Map(cities.map((c) => [str6(c.cityId), c]));
      const toRequest = (r) => {
        const c = byId.get(str6(r.cityId));
        return {
          requestId: str6(r.requestId),
          cityId: str6(r.cityId),
          cityName: str6(c == null ? void 0 : c.cityName),
          ownerName: str6(c == null ? void 0 : c.playerName),
          fromName: nameOf(str6(r.fromId)),
          message: str6(r.message),
          status: str6(r.status),
          updatedAt: str6(r.updatedAt)
        };
      };
      const toProposal = (p) => {
        var _a2;
        return {
          proposalId: str6(p.proposalId),
          cityId: str6(p.cityId),
          cityName: str6((_a2 = byId.get(str6(p.cityId))) == null ? void 0 : _a2.cityName),
          fromName: nameOf(str6(p.fromId)),
          note: str6(p.note),
          added: num2(p.added),
          changed: num2(p.changed),
          removed: num2(p.removed),
          status: str6(p.status),
          createdAt: str6(p.createdAt)
        };
      };
      const isMyCity = (r) => {
        var _a2;
        return str6((_a2 = byId.get(str6(r.cityId))) == null ? void 0 : _a2.ownerId) === accountId;
      };
      const requests = store.all("Requests").filter((r) => byId.has(str6(r.cityId)));
      const proposals = store.all("Proposals").filter((r) => byId.has(str6(r.cityId)));
      return {
        liked: store.all("Likes").filter((l) => str6(l.accountId) === accountId).map((l) => str6(l.cityId)),
        name: str6((_a = find("Players", accountId)) == null ? void 0 : _a.name),
        premium: premiumActive(find("Players", accountId), deps2.now()),
        premiumUntil: premiumActive(find("Players", accountId), deps2.now()) ? str6((_b = find("Players", accountId)) == null ? void 0 : _b.premiumUntil) : "",
        premiumText: premiumActive(find("Players", accountId), deps2.now()) ? premiumText(store) : "",
        cities: cities.filter((c) => str6(c.ownerId) === accountId).map((c) => ({
          cityId: str6(c.cityId),
          projectId: str6(c.projectId),
          cityName: str6(c.cityName),
          score: num2(c.score),
          version: num2(c.version),
          updatedAt: str6(c.updatedAt),
          hidden: flag2(c.hidden)
        })),
        incoming: requests.filter((r) => isMyCity(r) && str6(r.status) === "pending").map(toRequest),
        granted: requests.filter((r) => isMyCity(r) && str6(r.status) === "approved").map(toRequest),
        proposals: proposals.filter((p) => isMyCity(p) && str6(p.status) === "pending").map(toProposal),
        outgoing: requests.filter((r) => str6(r.fromId) === accountId).map(toRequest),
        myProposals: proposals.filter((p) => str6(p.fromId) === accountId).map(toProposal)
      };
    }
    function myCity(accountId, body) {
      const row = ownCity(accountId, body.cityId);
      return { version: num2(row.version), projectId: str6(row.projectId), snapshot: JSON.parse(store.readFile(str6(row.fileId))) };
    }
    const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    function linkCreate(accountId, platform, body) {
      ensurePlayer(accountId, platform, body.playerName);
      for (const c of store.all("LinkCodes")) if (str6(c.accountId) === accountId || num2(c.expiresMs) < deps2.now()) store.remove("LinkCodes", str6(c.codeHash));
      const random = deps2.randomHex();
      let code = "";
      for (let i = 0; i < 10; i++) code += CODE_ALPHABET[parseInt(random.slice(i * 2, i * 2 + 2), 16) % CODE_ALPHABET.length];
      const expiresMs = deps2.now() + LIMITS2.linkCodeTtlMs;
      store.insert("LinkCodes", { codeHash: hexHash(code), accountId, expiresMs });
      return { code, expiresAt: new Date(expiresMs).toISOString() };
    }
    function linkUse(who, accountId, body) {
      if (deps2.hit(`link:${who.id}`, 600) > LIMITS2.linkAttempts) throw new ApiError("too_often", "Слишком много попыток. Подождите 10 минут.");
      const code = str6(body.code).toUpperCase().replace(/[\s-]+/g, "");
      const found = find("LinkCodes", hexHash(code));
      if (!found || num2(found.expiresMs) < deps2.now()) throw new ApiError("bad_code", "Код недействителен или истёк");
      const target = str6(found.accountId);
      if (target === accountId) throw new ApiError("same_account", "Это код той же самой учётной записи");
      const name = nameOf(target);
      const banned = bannedAccounts();
      if (banned.has(accountId) || banned.has(target)) throw new ApiError("banned", "Участие в рейтинге ограничено модератором");
      for (const c of store.all("Cities")) if (str6(c.ownerId) === accountId) store.update("Cities", str6(c.cityId), { ownerId: target, playerName: name });
      const cities = new Map(store.all("Cities").map((c) => [str6(c.cityId), str6(c.ownerId)]));
      for (const r of store.all("Requests")) {
        if (str6(r.fromId) !== accountId) continue;
        const duplicate = store.all("Requests").some((x) => str6(x.fromId) === target && str6(x.cityId) === str6(r.cityId));
        if (duplicate || cities.get(str6(r.cityId)) === target) store.remove("Requests", str6(r.requestId));
        else store.update("Requests", str6(r.requestId), { fromId: target });
      }
      for (const p of store.all("Proposals")) {
        if (str6(p.fromId) !== accountId) continue;
        if (cities.get(str6(p.cityId)) === target) removeProposal(p);
        else store.update("Proposals", str6(p.proposalId), { fromId: target });
      }
      for (const l of store.all("Links")) if (str6(l.accountId) === accountId) store.update("Links", str6(l.identity), { accountId: target });
      for (const identity of /* @__PURE__ */ new Set([who.id, accountId])) {
        if (identity === target) continue;
        if (find("Links", identity)) store.update("Links", identity, { accountId: target });
        else store.insert("Links", { identity, accountId: target });
      }
      if (find("Players", accountId)) store.remove("Players", accountId);
      store.remove("LinkCodes", str6(found.codeHash));
      return { name };
    }
    function dispatch(body) {
      var _a, _b, _c;
      const action = str6(body.action);
      if (action === "ping") return { service: "urbanist-rating", version: 1 };
      if (action === "top") return top(body);
      if (action === "city") return city(body);
      if (action === "cars") return { cars: publicCars(store) };
      if (action === "news") return publicNews(store);
      const who = verifyAuth(body.auth, deps2.config, deps2.crypto, deps2.now());
      const accountId = accountOf(who);
      switch (action) {
        case "photo": {
          const image = String((_a = body.image) != null ? _a : "");
          if (who.platform !== "telegram" || !deps2.sendPhoto) throw new ApiError("bad_request", "Отправка фото доступна только в Telegram");
          if (deps2.hit(`photo:${who.id}`, 600) > 10) throw new ApiError("too_often", "Слишком много фото подряд. Подождите 10 минут.");
          if (image.length > 6e6 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image)) throw new ApiError("too_large", "Фото не подходит для отправки");
          if (!deps2.sendPhoto(who.id.slice(3), image.slice(23))) throw new ApiError("server", "Telegram не принял фото. Напишите боту /start и повторите.");
          return { ok: true };
        }
        case "me":
          return me(accountId);
        case "setName":
          return { name: ensurePlayer(accountId, who.platform, body.playerName) };
        case "publish":
          return publish(accountId, who.platform, body);
        case "unpublish":
          return unpublish(accountId, body);
        case "myCity":
          return myCity(accountId, body);
        case "requestAccess":
          return requestAccess(accountId, who.platform, body);
        case "resolveRequest":
          return resolveRequest(accountId, body);
        case "submitProposal":
          return submitProposal(accountId, body);
        case "proposal":
          return proposal(accountId, body);
        case "resolveProposal":
          return resolveProposal(accountId, body);
        case "like":
          return like(accountId, body);
        case "view":
          return view(accountId, body);
        case "linkCreate":
          return linkCreate(accountId, who.platform, body);
        case "linkUse":
          return linkUse(who, accountId, body);
        case "adSubmit": {
          if (bannedAccounts().has(accountId)) throw new ApiError("banned", "Участие в рейтинге ограничено модератором");
          return submitAd(adCtx(accountId), accountId, body.image, String((_b = body.cityId) != null ? _b : ""), String((_c = body.objectId) != null ? _c : ""), body.slot);
        }
        case "adStatus": {
          const hashes = new Set(Array.isArray(body.hashes) ? body.hashes.slice(0, 50).map(str6) : []);
          return { ads: store.all("Moderation").filter((r) => hashes.has(str6(r.hash))).map((r) => ({ hash: str6(r.hash), status: str6(r.status), reason: str6(r.reason) })) };
        }
        case "admin":
          if (!isAdmin(who.id)) throw new ApiError("forbidden", "Нет доступа");
          return runAdmin(adCtx(who.id), body);
        case "amIAdmin":
          return { admin: isAdmin(who.id) };
        default:
          throw new ApiError("bad_request", "Неизвестное действие");
      }
    }
    return {
      handle(body) {
        try {
          return { ok: true, data: dispatch(body) };
        } catch (e) {
          if (e instanceof ApiError) return { ok: false, error: { code: e.code, message: e.message } };
          if (e instanceof Error && (e.name === "SnapshotError" || e.name === "ProjectFormatError")) return { ok: false, error: { code: "bad_request", message: e.message } };
          return { ok: false, error: { code: "server", message: "Ошибка сервера рейтинга" } };
        }
      }
    };
  }

  // server/gas.ts
  var FOLDER_PROPERTY = "CITY_FOLDER_ID";
  var toCell = (v) => typeof v === "string" && v !== "" ? `'${v}` : v;
  function sheetStore() {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const cache = /* @__PURE__ */ new Map();
    const open = (table) => {
      let t = cache.get(table);
      if (t) return t;
      let sheet = book.getSheetByName(table);
      if (!sheet) {
        sheet = book.insertSheet(table);
        sheet.appendRow([...TABLES[table]]);
        sheet.setFrozenRows(1);
      }
      const values = sheet.getDataRange().getValues();
      let header = values[0].map(String);
      const missing = TABLES[table].filter((h) => !header.includes(h));
      if (missing.length) {
        sheet.getRange(1, header.length + 1, 1, missing.length).setValues([[...missing]]);
        header = [...header, ...missing];
      }
      const rows = values.slice(1).map((line) => Object.fromEntries(header.map((h, i) => [h, line[i]])));
      t = { sheet, header, rows };
      cache.set(table, t);
      return t;
    };
    const indexOf = (table, key) => {
      const t = open(table);
      return t.rows.findIndex((r) => String(r[TABLES[table][0]]) === key);
    };
    const folder = () => {
      const props = PropertiesService.getScriptProperties();
      const id = props.getProperty(FOLDER_PROPERTY);
      if (id) return DriveApp.getFolderById(id);
      const created = DriveApp.createFolder("URBANIST — города рейтинга");
      props.setProperty(FOLDER_PROPERTY, created.getId());
      return created;
    };
    return {
      all: (table) => open(table).rows.map((r) => ({ ...r })),
      insert(table, row) {
        const t = open(table);
        t.sheet.appendRow(t.header.map((h) => {
          var _a;
          return toCell((_a = row[h]) != null ? _a : "");
        }));
        t.rows.push({ ...row });
      },
      update(table, key, patch) {
        const i = indexOf(table, key);
        if (i < 0) return;
        const t = open(table);
        t.rows[i] = { ...t.rows[i], ...patch };
        t.sheet.getRange(i + 2, 1, 1, t.header.length).setValues([t.header.map((h) => {
          var _a;
          return toCell((_a = t.rows[i][h]) != null ? _a : "");
        })]);
      },
      remove(table, key) {
        const i = indexOf(table, key);
        if (i < 0) return;
        const t = open(table);
        t.sheet.deleteRow(i + 2);
        t.rows.splice(i, 1);
      },
      writeFile: (content) => folder().createFile(`city-${Utilities.getUuid()}.json`, content, "application/json").getId(),
      readFile: (id) => DriveApp.getFileById(id).getBlob().getDataAsString("UTF-8"),
      deleteFile(id) {
        try {
          DriveApp.getFileById(id).setTrashed(true);
        } catch {
        }
      }
    };
  }
  function deps() {
    const props = PropertiesService.getScriptProperties();
    const signed = (bytes) => bytes.map((b) => b > 127 ? b - 256 : b);
    const unsigned = (bytes) => bytes.map((b) => b & 255);
    return {
      store: sheetStore(),
      crypto: {
        utf8: (text3) => unsigned(Utilities.newBlob(text3).getBytes()),
        hmacSha256: (key, message) => unsigned(Utilities.computeHmacSha256Signature(signed(message), signed(key))),
        sha256: (message) => unsigned(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, signed(message)))
      },
      config: {
        telegramBotToken: props.getProperty("TELEGRAM_BOT_TOKEN") || void 0,
        vkSecureKey: props.getProperty("VK_SECURE_KEY") || void 0,
        vkAppId: props.getProperty("VK_APP_ID") || void 0,
        // по умолчанию — Telegram владельца проекта; свои значения можно задать свойством ADMIN_IDS (через запятую)
        adminIds: (props.getProperty("ADMIN_IDS") || "tg:495666166").split(",").map((s2) => s2.trim()).filter(Boolean)
      },
      now: () => Date.now(),
      uuid: () => Utilities.getUuid(),
      randomHex: () => `${Utilities.getUuid()}${Utilities.getUuid()}`.replace(/-/g, ""),
      sendPhoto(chatId, base64) {
        const res = UrlFetchApp.fetch(`https://api.telegram.org/bot${props.getProperty("TELEGRAM_BOT_TOKEN")}/sendDocument`, {
          method: "post",
          muteHttpExceptions: true,
          payload: { chat_id: chatId, document: Utilities.newBlob(Utilities.base64Decode(base64), "image/jpeg", "urbanist.jpg") }
        });
        return res.getResponseCode() === 200;
      },
      hit(key, ttlSeconds) {
        const cache = CacheService.getScriptCache();
        const next = Number(cache.get(`hit:${key}`) || 0) + 1;
        cache.put(`hit:${key}`, String(next), ttlSeconds);
        return next;
      }
    };
  }
  var reply = (value) => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
  var failure = (code, message) => reply({ ok: false, error: { code, message } });
  function doGet() {
    return reply({ ok: true, data: { service: "urbanist-rating", version: 1 } });
  }
  function doPost(e) {
    var _a, _b;
    const text3 = (_b = (_a = e == null ? void 0 : e.postData) == null ? void 0 : _a.contents) != null ? _b : "";
    if (text3.length > MAX_BODY_CHARS) return failure("too_large", "Слишком большой запрос");
    let body;
    try {
      body = JSON.parse(text3);
    } catch {
      return failure("bad_request", "Некорректный запрос");
    }
    if (!body || typeof body !== "object") return failure("bad_request", "Некорректный запрос");
    if (typeof body.z === "string") {
      try {
        const unpacked = Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(body.z), "application/x-gzip")).getDataAsString("UTF-8");
        if (unpacked.length > MAX_UNPACKED_CHARS) return failure("too_large", "Город слишком большой для рейтинга");
        body = JSON.parse(unpacked);
      } catch {
        return failure("bad_request", "Не удалось распаковать запрос");
      }
      if (!body || typeof body !== "object") return failure("bad_request", "Некорректный запрос");
    }
    const lock = READ_ONLY_ACTIONS.has(String(body.action)) ? null : LockService.getScriptLock();
    if (lock && !lock.tryLock(25e3)) return failure("busy", "Сервер занят. Повторите через минуту.");
    try {
      const result = createServer(deps()).handle(body);
      if (lock) SpreadsheetApp.flush();
      return reply(result);
    } catch {
      return failure("server", "Ошибка сервера рейтинга");
    } finally {
      lock == null ? void 0 : lock.releaseLock();
    }
  }
  function setup() {
    if (typeof UrlFetchApp !== "undefined") UrlFetchApp.fetch("https://api.telegram.org", { muteHttpExceptions: true });
    const store = sheetStore();
    for (const table of Object.keys(TABLES)) store.all(table);
    const id = store.writeFile("{}");
    store.deleteFile(id);
  }
  return __toCommonJS(gas_exports);
})();

function doGet() { return UrbanistServer.doGet(); }
function doPost(e) { return UrbanistServer.doPost(e); }
function setup() { UrbanistServer.setup(); }
