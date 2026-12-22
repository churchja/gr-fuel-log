// GR Fuel Log calculations. Pure functions shared by the app and the tests.
(function (root) {
  "use strict";
  const TANK = 13.2;
  const BAND = 3;
  const GRADES = [87, 88, 89, 91, 92, 93];
  // The highest octane a receipt can show: race fuels at track pumps reach about 118 pump octane (VP C16, Sunoco's
  // top leaded fuel), and VP rates C16 over 120 research octane.
  const MAX_OCTANE = 125;
  // Race fuel from a track pump, offered in a fill's grade list. From 100 octane up, gas counts as ethanol-free.
  const RACE_GRADES = [100, 104, 110, 112, 116, 118];
  // The highest price per gallon a receipt read keeps: race fuel at a track pump can run $10 to $20 a gallon.
  const MAX_PRICE = 40;
  const TUNE_LIMITS = [50, 60, 70, 85];
  const COMMON_OILS = ["Toyota Genuine 0W-20", "Mobil 1 0W-20", "Pennzoil Ultra Platinum 0W-20", "Motul 8100 Eco-Lite 0W-20", "Amsoil Signature Series 0W-20"];
  const FACTORY_FILTER = "Toyota 90915-YZZN1";
  const DEFAULT_SETTINGS = {
    target: 40, tuneLimit: 50, gasGrade: 93, ethanolFree: false, primaryE85: "", primaryGas: "", primaryE85Id: "", primaryGasId: "",
    // Oil interval: empty means the car's own schedule (service.js); a number is the owner's own interval.
    oilMiles: null, oilMonths: null, receiptMode: "phone_first", share: true, oilTypes: [], filterTypes: [],
    model: "", year: null, trans: "",
  };

  const num = (v) => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const r1 = (x) => Math.round(x * 10) / 10;
  const stationKey = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  // Stations picked from the shared list are keyed by their id; older fills typed by hand are keyed by name.
  const keyFor = (id, name) => (id ? "id:" + id : stationKey(name));
  const withDefaults = (s) => ({ ...DEFAULT_SETTINGS, ...(s || {}) });
  const maxTarget = (settings) => Math.min(70, withDefaults(settings).tuneLimit - 3);

  function gasEthanol(settings, grade, override) {
    if (num(override) !== null) return num(override);
    const s = withDefaults(settings);
    if (s.ethanolFree) return 0;
    const g = Number(grade ?? s.gasGrade);
    return g >= 100 ? 0 : g === 88 ? 15 : 10; // race fuel (100 octane and up) has none; Unleaded 88 is E15
  }
  function seasonalDefault(dateStr) {
    const m = Number(String(dateStr).slice(5, 7));
    return m >= 4 && m <= 9 ? 85 : 70;
  }

  function stopTotals(fill, settings) {
    let e85 = 0, gas = 0, other = 0, ethGal = 0, cost = 0, big = 0, e85Station = "";
    for (const s of fill.stops || []) {
      const g = num(s.gallons) ?? 0;
      const t = num(s.total) ?? (num(s.price) !== null ? g * num(s.price) : 0);
      cost += t;
      if (s.kind === "e85") { e85 += g; if (g > big) { big = g; e85Station = s.station || ""; } }
      else if (s.kind === "gas") { gas += g; ethGal += g * gasEthanol(settings, s.grade, s.ethanol); }
      else { other += g; ethGal += g * (num(s.ethanol) ?? 10); }
    }
    return { e85, gas, other, gallons: e85 + gas + other, ethGal, cost: Math.round(cost * 100) / 100, e85Station };
  }

  // What E85 strength to assume at the pump, from the learned model.
  function e85Assumption({ which, settings, other = null, myStations = [], stations = [], car = null, today }) {
    const s = withDefaults(settings);
    const pick = which === "primary" ? { id: s.primaryE85Id, name: s.primaryE85 } : other;
    if (pick && (pick.id || pick.name)) {
      const key = keyFor(pick.id, pick.name);
      const mine = myStations.find((m) => m.station_key === key);
      if (mine) {
        const others = mine.n_total > mine.n_mine;
        return {
          value: Number(mine.value), sd: Number(mine.sd), source: "learned",
          why: `learned from ${mine.n_total} fill${mine.n_total === 1 ? "" : "s"}${others ? " by you and other owners" : ""}`,
          last: mine.last_value !== null && mine.last_value !== undefined ? { value: Number(mine.last_value), date: mine.last_date } : null,
          switch: mine.switch_date ? { date: mine.switch_date, from: Number(mine.switch_from), to: Number(mine.switch_to) } : null,
        };
      }
      const com = stations.find((m) => m.station_key === key);
      if (com) return { value: Number(com.value), sd: Number(com.sd), source: "community", why: `learned from ${com.n_fills} fills by other owners`, last: null, switch: null };
    }
    if (car && car.regional_value !== null && car.regional_value !== undefined) {
      return { value: Number(car.regional_value), sd: Number(car.regional_sd) || 6, source: "regional", why: "average of recently measured stations", last: null, switch: null };
    }
    const d = seasonalDefault(today);
    return { value: d, sd: 8, source: "default", why: `${d === 85 ? "summer" : "winter"} default until fills are measured`, last: null, switch: null };
  }

  // Gallons left in the tank at a miles-to-empty reading: the car's learned line, or the starting one until it's learned.
  function fuelLeft(dte, car, tank) {
    const TANK = Number(tank) > 0 ? Number(tank) : root.Calc.TANK;
    const a = car ? Number(car.dte_a) : 0.95, b = car ? Number(car.dte_b) : 20;
    return clamp(a + dte / b, 0, TANK);
  }

  // How sure each input is, as one standard deviation: fuel left from miles to empty (gallons), the flex sensor's
  // reading (points) and how evenly the pump fuel mixes (points). The pump's E85 strength adds its own, from the model.
  const SD_LEFT = 0.5, SD_SENSOR = 1.5, SD_MIX = 0.6;

  // The pump plan, in flex-sensor reading terms (the number the tune and the gauge use).
  // add: gallons going in for a partial fill (empty means fill to full). gasOnly: no E85 this time.
  // The likely range covers the E85's strength, fuel left and the sensor's reading. The E85 is trimmed until even the
  // high end of that range stays under the tune's limit (and the middle stays 2 points under it).
  function planCore({ dte, sensor, target, tuneLimit, e85, e85Sd, gasEth, car, tank, add, gasOnly }) {
    const TANK = Number(tank) > 0 ? Number(tank) : root.Calc.TANK; // each car's own tank size; the GR Corolla's by default
    const bias = car && car.bias_basis > 0 ? Number(car.bias) : 0;
    const R = fuelLeft(dte, car, TANK), space = TANK - R;
    const A = Number(add) > 0 ? Math.min(Number(add), space) : space, partial = A < space - 0.05, fin = R + A;
    const blendAt = (x) => (fin > 0 ? bias * A / fin + (R * sensor + x * e85 + (A - x) * gasEth) / fin : sensor);
    const spreadAt = (x) => {
      const p = blendAt(x);
      // Fuel left that's off by a gallon: a fill to full takes a gallon more or less gas; a partial fill shifts the mix.
      const perGal = fin > 0 ? (partial ? (sensor - p) / fin : (sensor - gasEth) / TANK) : 0;
      const sd = Math.sqrt(((x / (fin || 1)) * (e85Sd || 0)) ** 2 + (SD_LEFT * perGal) ** 2 + (SD_SENSOR * R / (fin || 1)) ** 2 + SD_MIX ** 2);
      return Math.max(1, Math.round(1.28 * sd));
    };
    const cap = tuneLimit - 2;
    // Judged on the numbers the screen shows: a high end that rounds to the limit counts as reaching it.
    const risky = (x) => { const p = blendAt(x); return p >= cap || Math.round(p + spreadAt(x)) >= tuneLimit; };
    let x = gasOnly ? 0 : (target * fin - bias * A - R * sensor - A * gasEth) / (e85 - gasEth);
    let clamped = null;
    if (gasOnly) clamped = null;
    else if (!(x > 0)) { x = 0; clamped = "zero"; } else if (x >= A) { x = A; clamped = "full"; }
    x = Math.min(Math.round(x * 10) / 10, Math.floor(A * 10) / 10);
    // Trim the E85 in tenths of a gallon until the high end of the range is safe.
    let trimmedFrom = null;
    if (x > 0 && e85 > gasEth && risky(x)) {
      let lo = 0, hi = Math.round(x * 10); // tenths: lo is safe (or 0), hi is risky
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (risky(mid / 10)) hi = mid; else lo = mid; }
      trimmedFrom = x; x = lo / 10; clamped = x === 0 ? "zero" : null;
    }
    const gas = Math.max(0, A - x);
    const predicted = blendAt(x), spread = spreadAt(x);
    return { R, space, add: A, partial, e85gal: x, gas, predicted, lo: predicted - spread, hi: predicted + spread, clamped, cap, overCap: risky(x), bias, trimmedFrom, gasOnly: !!gasOnly };
  }
  function plan(args) {
    const p = planCore(args);
    // Out of reach on a fill to full: the miles to empty at which it works. Too rich even with all gas: burn down to
    // here first. Can't reach the target at all (E85 weaker than the target): null.
    const latest = (ok) => {
      if (ok(0) === false) return null;
      let lo = 0, hi = Number(args.dte);
      for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
      return Math.floor(lo);
    };
    const at = (d) => planCore({ ...args, dte: d });
    p.reachAt = !p.partial && !p.gasOnly && p.clamped === "full" && args.dte > 0 ? latest((d) => at(d).clamped !== "full" && !at(d).overCap) : null;
    p.burnTo = !p.partial && p.overCap && args.dte > 0 ? latest((d) => !at(d).overCap) : null;
    return p;
  }
  // A plan for a dollar amount: the gallons that, split as the plan says, cost about that much. prices: { e85, gas }.
  function planForDollars(args, dollars, prices) {
    const pe = Number(prices && prices.e85), pg = Number(prices && prices.gas);
    if (!(dollars > 0) || !(pg > 0) || (!args.gasOnly && !(pe > 0))) return null;
    const costOf = (p) => p.e85gal * (pe || 0) + p.gas * pg;
    const full = planCore(args);
    if (costOf(full) <= dollars) return { ...plan(args), cost: costOf(full), dollars, capped: true };
    let lo = 0, hi = full.space;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (costOf(planCore({ ...args, add: mid })) <= dollars) lo = mid; else hi = mid; }
    const add = Math.floor(lo * 10) / 10;
    if (!(add > 0)) return null;
    const p = plan({ ...args, add });
    return { ...p, cost: costOf(p), dollars, capped: false };
  }

  function bandOf(blend, target, tuneLimit) {
    if (blend === null || blend === undefined) return "none";
    const v = r1(blend);
    if (v >= (tuneLimit ?? 50) - 2) return "danger";
    if (Math.abs(v - target) <= BAND) return "on";
    return v < target ? "low" : "high";
  }

  // Oldest first: by date, then odometer, with a missing reading first on its day.
  const odoKey = (f) => num(f.odometer) ?? -1;
  const byDateOdo = (a, b) => String(a.date).localeCompare(String(b.date)) || odoKey(a) - odoKey(b);

  function deriveRows(fills, settings) {
    const s = withDefaults(settings);
    const sorted = [...fills].sort(byDateOdo);
    // mpg, fill to full: miles since the last fill to full over every gallon put in since, partial fills included.
    // (Version 49 divided by the last fill's gallons only, which read low after a partial fill.)
    let lastFullOdo = null, since = 0;
    return sorted.map((f, i) => {
      const prev = sorted[i - 1], next = sorted[i + 1];
      const t = stopTotals(f, s);
      // Miles only when both readings are known (imported fills can lack an odometer reading).
      const odo = num(f.odometer), prevOdo = prev ? num(prev.odometer) : null, nextOdo = next ? num(next.odometer) : null;
      const miles = odo !== null && prevOdo !== null && odo > prevOdo ? odo - prevOdo : null;
      const gap = next ? (odo !== null && nextOdo !== null ? nextOdo - odo : null) : Infinity;
      const after = num(f.sensor_after), nextBefore = next && gap !== null && gap > 0 && gap <= 450 ? num(next.sensor_before) : null;
      const blend = after ?? nextBefore;
      const target = num(f.target) ?? s.target;
      since += t.gallons;
      let mpg = null, mpgMiles = null, mpgGallons = null;
      if (f.full !== false) {
        if (lastFullOdo !== null && odo !== null && odo > lastFullOdo && since > 0) { mpgMiles = odo - lastFullOdo; mpgGallons = since; mpg = mpgMiles / mpgGallons; }
        lastFullOdo = odo; since = 0;
      }
      return {
        f, t, miles, cpm: miles ? t.cost / miles : null, mpg, mpgMiles, mpgGallons,
        blend, blendSrc: after !== null ? "after" : nextBefore !== null ? "next" : null, target, band: bandOf(blend, target, s.tuneLimit),
      };
    });
  }

  function summarize(rows) {
    const withMiles = rows.filter((r) => r.miles);
    const miles = withMiles.reduce((a, r) => a + r.miles, 0), cost = withMiles.reduce((a, r) => a + r.t.cost, 0);
    const mpgRows = rows.filter((r) => r.mpg);
    const mm = mpgRows.reduce((a, r) => a + r.mpgMiles, 0), mg = mpgRows.reduce((a, r) => a + r.mpgGallons, 0);
    const banded = rows.filter((r) => r.band !== "none");
    return {
      cpm: miles ? cost / miles : null, mpg: mg ? mm / mg : null,
      avgBlend: banded.length ? banded.reduce((a, r) => a + r.blend, 0) / banded.length : null,
      onTarget: banded.length ? banded.filter((r) => r.band === "on").length / banded.length : null,
      spent: rows.reduce((a, r) => a + r.t.cost, 0), count: rows.length,
    };
  }

  function addMonths(dateStr, months) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + months, d));
    return dt.toISOString().slice(0, 10);
  }
  function oilStatus(oil, fills, settings, today) {
    const s = withDefaults(settings);
    const sorted = [...oil].sort((a, b) => String(a.date).localeCompare(String(b.date)) || Number(a.odometer) - Number(b.odometer));
    const last = sorted[sorted.length - 1];
    const odoNow = Math.max(0, ...fills.map((f) => Number(f.odometer) || 0), ...oil.map((o) => Number(o.odometer) || 0));
    if (!last) return { last: null, odoNow };
    const dueDate = addMonths(last.date, Number(s.oilMonths) || 6);
    const dueMiles = Number(last.odometer) + (Number(s.oilMiles) || 3000);
    const milesLeft = dueMiles - odoNow;
    const daysLeft = Math.round((Date.parse(dueDate) - Date.parse(today)) / 86400000);
    const level = milesLeft <= 0 || daysLeft <= 0 ? "due" : milesLeft <= 300 || daysLeft <= 14 ? "soon" : "ok";
    return { last, odoNow, dueDate, dueMiles, milesLeft, daysLeft, level };
  }

  // Reads the useful numbers out of a receipt's text (from the phone's own text recognition).
  const BRANDS = ["motomart", "thorntons", "costco", "casey", "speedway", "shell", "marathon", "circle k", "kroger", "sam's", "sams club", "walmart",
    "murphy", "phillips 66", "mobil", "exxon", "sunoco", "valero", "chevron", "quiktrip", "wawa", "sheetz", "love's", "pilot", "huck", "bp", "citgo", "meijer", "gulf", "kwik"];
  function parseReceiptText(raw) {
    const text = String(raw || "").replace(/\r/g, "");
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    const toNum = (s) => Number(String(s).replace(",", "."));
    const find = (patterns) => {
      for (const re of patterns) for (const l of lines) { const m = l.match(re); if (m) return toNum(m[1]); }
      return null;
    };
    // "Gallons 12.345", or "12.345 GAL". Not the GAL in "PRICE/GAL $2.599" or "12.345 GAL @ $2.599", which is the price.
    let gallons = find([/(?<![\/\w])(?:gallons?|gals?|volume|vol|qty|quantity)\b[^0-9@$\/]{0,8}(\d{1,2}[.,]\d{2,3})/i, /(\d{1,2}[.,]\d{3})\s*(?:gal|g)\b/i]);
    let price = find([/(?:price|ppg|per\s*gal(?:lon)?|\$\s*\/\s*g(?:al)?|unit)\b[^0-9]{0,8}(\d{1,2}[.,]\d{2,3})/i, /@\s*\$?\s*(\d{1,2}[.,]\d{3})/, /(\d{1,2}[.,]\d{3})\s*\/\s*g/i]);
    let total = find([/(?:total|fuel\s*sale|sale|amount|amt|purchase)\b[^0-9]{0,10}(\d{1,3}[.,]\d{2})\b/i]);
    if (gallons !== null && (gallons <= 0 || gallons > 30)) gallons = null;
    if (price !== null && (price < 0.5 || price > MAX_PRICE)) price = null;
    if (total !== null && (total <= 0 || total > 400)) total = null;
    if (total === null && gallons !== null && price !== null) total = Math.round(gallons * price * 100) / 100;
    if (gallons === null && total !== null && price !== null) gallons = Math.round((total / price) * 1000) / 1000;
    if (price === null && total !== null && gallons !== null) price = Math.round((total / gallons) * 1000) / 1000;
    const all = lines.join(" ");
    let fuel = null, octane = null, ethanol = null;
    if (/\bE\s*-?\s*85\b|flex\s*fuel/i.test(all)) fuel = "e85";
    else {
      const oc = all.match(/\b(87|88|89|91|92|93)\b(?:\s*oct)?/);
      // Race fuel from a track pump: 94 up to 125, only when it's written next to "octane" or a race fuel's name, so a
      // store number (RaceTrac #123) isn't taken for one.
      const R = "(9[4-9]|1[01]\\d|12[0-5])";
      const race = all.match(new RegExp(`\\b${R}\\s*oct(?:ane)?\\b`, "i")) || all.match(new RegExp(`\\b(?:octane|race\\s*(?:fuel|gas)|racing\\s*fuel|maximal)\\b[^0-9]{0,12}${R}\\b`, "i"))
        || all.match(/\bsupreme\b[^0-9]{0,6}(1[01]\d|12[0-5])\b/i);
      if (race) { fuel = "gas"; octane = Number(race[1]); }
      else if (/premium|super|supreme|plus|regular|unl|unleaded|octane/i.test(all) || oc) { fuel = "gas"; octane = oc ? Number(oc[1]) : /premium|super|supreme/i.test(all) ? 93 : null; }
      if (/ethanol\s*free|\bE\s*-?\s*0\b|rec(?:reational)?\s*fuel/i.test(all)) { fuel = fuel || "gas"; ethanol = 0; }
      else if (/\bE\s*-?\s*15\b/i.test(all)) ethanol = 15;
    }
    let station = null;
    for (const l of lines.slice(0, 8)) { if (BRANDS.some((b) => l.toLowerCase().includes(b))) { station = l.replace(/\s+/g, " ").slice(0, 60); break; } }
    if (!station) station = lines.find((l) => /[a-z]{3,}/i.test(l))?.slice(0, 60) ?? null;
    let date = null;
    const dm = all.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/);
    if (dm) { const y = dm[3].length === 2 ? 2000 + Number(dm[3]) : Number(dm[3]); const mo = Number(dm[1]), d = Number(dm[2]); if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) date = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }
    const consistent = gallons !== null && price !== null && total !== null && Math.abs(gallons * price - total) <= 0.1;
    return { station, date, fuel, octane, ethanol, gallons, price, total, confident: consistent };
  }

  // ---------- station names ----------
  // Known brands, so a typed name can be spelled the standard way ("caseys" -> "Casey's") or a likely misspelling
  // offered a fix ("Cheveron" -> Chevron). The same list names DOE stations.
  const STATION_BRANDS = [
    "7-Eleven", "ARCO", "BP", "Break Time", "Bucky's", "Buc-ee's", "Casey's", "Cenex", "Chevron", "Circle K", "Citgo", "Clark", "Conoco",
    "Costco", "CountryMark", "Exxon", "Family Express", "Fareway", "Fas Mart", "Flying J", "Gas America", "GetGo", "Gulf", "Holiday", "Huck's",
    "Hy-Vee", "Kroger", "Kum & Go", "Kwik Fill", "Kwik Shop", "Kwik Star", "Kwik Trip", "Love's", "Marathon", "Maverik", "Meijer", "Mobil",
    "MotoMart", "Murphy USA", "Phillips 66", "Pilot", "QuikTrip", "RaceTrac", "Ricker's", "Road Ranger", "Sam's Club", "Sheetz", "Shell",
    "Sinclair", "Speedway", "Spinx", "Sunoco", "Thorntons", "Tom Thumb", "Valero", "Walmart", "Wawa",
  ];
  const brandKey = (s) => String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
  // Edits to turn a into b (insert, delete, change or swap two neighbouring letters).
  function editDistance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  // { brand, sure }: sure means only spelling marks differ, so the standard name can be used as is.
  function brandFix(input) {
    const raw = String(input || "").replace(/\s+/g, " ").trim(), k = brandKey(raw);
    if (k.length < 2) return null;
    const same = STATION_BRANDS.find((b) => brandKey(b) === k);
    if (same) return same === raw ? null : { brand: same, sure: true };
    if (k.length < 4) return null;
    const max = k.length >= 7 ? 2 : 1;
    let best = null;
    for (const b of STATION_BRANDS) {
      const bk = brandKey(b);
      if (Math.abs(bk.length - k.length) > max) continue;
      const dist = editDistance(k, bk);
      if (dist <= max && (!best || dist < best.dist)) best = { brand: b, dist };
    }
    return best ? { brand: best.brand, sure: false } : null;
  }
  // Store numbers don't belong in the name: "Thorntons #84" -> "Thorntons".
  const tidyBrand = (s) => String(s || "").replace(/\s+/g, " ").trim().replace(/\s*(#|no\.|store)\s*\d+.*$/i, "").trim();

  const STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
  const STATE_NAMES = {
    alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE", florida: "FL",
    georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME",
    maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE",
    nevada: "NV", "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND",
    ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD",
    tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
  };
  const SUFFIX = {
    road: "Rd", rd: "Rd", street: "St", st: "St", avenue: "Ave", ave: "Ave", av: "Ave", boulevard: "Blvd", blvd: "Blvd", drive: "Dr", dr: "Dr",
    parkway: "Pkwy", pkwy: "Pkwy", pky: "Pkwy", highway: "Hwy", hwy: "Hwy", lane: "Ln", ln: "Ln", way: "Way", court: "Ct", ct: "Ct",
    circle: "Cir", cir: "Cir", place: "Pl", pl: "Pl", trail: "Trl", trl: "Trl", terrace: "Ter", ter: "Ter", pike: "Pike", expressway: "Expy",
    expy: "Expy", freeway: "Fwy", fwy: "Fwy", turnpike: "Tpke", tpke: "Tpke", square: "Sq", sq: "Sq", loop: "Loop", plaza: "Plz", plz: "Plz",
    crossing: "Xing", xing: "Xing", bypass: "Byp", byp: "Byp", route: "Rte", rte: "Rte",
  };
  const DIRS = { north: "N", south: "S", east: "E", west: "W", northeast: "NE", northwest: "NW", southeast: "SE", southwest: "SW",
    n: "N", s: "S", e: "E", w: "W", ne: "NE", nw: "NW", se: "SE", sw: "SW" };
  const ROUTE_WORDS = new Set(["us", "sr", "cr", "fm", "hwy", "highway", "route", "rte", "state", "i"]);
  const bare = (t) => t.toLowerCase().replace(/[.,]+$/, "");
  const isNum = (t) => /^\d+[a-z]?$/i.test(bare(t));
  const titleWord = (t) => (/^\d/.test(t) ? t.toLowerCase() : t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());
  // "w ventura boulevard" -> "W Ventura Blvd": standard suffix and direction abbreviations, and capitals when typed all one case.
  function tidyStreet(street) {
    const raw = String(street || "").replace(/\s+/g, " ").trim().replace(/[.,]+$/, "");
    if (!raw) return "";
    const oneCase = raw === raw.toLowerCase() || raw === raw.toUpperCase();
    const toks = raw.split(" ");
    const first = isNum(toks[0]) ? 1 : 0;
    return toks.map((t, i) => {
      const b = bare(t), rest = toks.slice(i + 1).map(bare);
      const tailOnly = rest.every((x) => isNum(x) || DIRS[x]);
      if (DIRS[b] && (i === first || i === toks.length - 1) && toks.length > 1) return DIRS[b];
      if (SUFFIX[b] && i > first && tailOnly) return SUFFIX[b];
      if (oneCase) return (b.length <= 2 && (STATES.includes(b.toUpperCase()) || ROUTE_WORDS.has(b)) && i < toks.length - 1 && isNum(toks[i + 1])) ? b.toUpperCase() : titleWord(t);
      return t;
    }).join(" ");
  }
  // Splits "4951 Eldorado Pkwy, McKinney TX 75070" or "Center Ridge Rd Westlake OH 44145" into street, city, state and ZIP.
  function splitAddress(text) {
    let raw = String(text || "").replace(/\s+/g, " ").trim().replace(/[.,]+$/, "").replace(/,?\s*(usa|united states)$/i, "");
    const out = { street: raw, city: null, state: null, postcode: null };
    if (!raw) return { ...out, street: "" };
    // State and ZIP at the end, then the city between them and the street.
    const parts = raw.split(",").map((x) => x.trim()).filter(Boolean);
    let toks = (parts.length > 1 ? parts.slice(1).join(" ") : raw).split(" ");
    const zipAt = toks.length - 1;
    if (/^\d{5}(-\d{4})?$/.test(toks[zipAt]) && (parts.length > 1 || toks.length > 2)) { out.postcode = toks[zipAt]; toks = toks.slice(0, -1); }
    const last = toks[toks.length - 1] || "", last2 = toks.slice(-2).join(" ").toLowerCase();
    if (toks.length >= 2 && STATE_NAMES[last2]) { out.state = STATE_NAMES[last2]; toks = toks.slice(0, -2); }
    else if (STATE_NAMES[last.toLowerCase()] && (parts.length > 1 || toks.length > 2)) { out.state = STATE_NAMES[last.toLowerCase()]; toks = toks.slice(0, -1); }
    else if (STATES.includes(last.toUpperCase()) && (last === last.toUpperCase() || out.postcode || parts.length > 1) && (parts.length > 1 || toks.length > 2)) { out.state = last.toUpperCase(); toks = toks.slice(0, -1); }
    if (parts.length > 1) {
      out.street = parts[0];
      out.city = toks.join(" ").trim() || null;
    } else if (out.state || out.postcode) {
      // The city starts after the street's last suffix (Rd, Ave...) or route number (US 41 N), if there is one.
      let anchor = -1;
      toks.forEach((t, i) => {
        const b = bare(t);
        if (i > 0 && SUFFIX[b] && !ROUTE_WORDS.has(b)) anchor = i;
        if (ROUTE_WORDS.has(b) && toks[i + 1] && isNum(toks[i + 1])) anchor = i + 1;
      });
      if (anchor >= 0) { while (anchor + 1 < toks.length && (isNum(toks[anchor + 1]) || DIRS[bare(toks[anchor + 1])])) anchor++; }
      if (anchor >= 0 && anchor < toks.length - 1) { out.street = toks.slice(0, anchor + 1).join(" "); out.city = toks.slice(anchor + 1).join(" "); }
      else out.street = toks.join(" ");
    }
    out.street = tidyStreet(out.street);
    if (out.city) { const c = out.city.replace(/[.,]+$/, ""); out.city = c === c.toLowerCase() || c === c.toUpperCase() ? c.split(" ").map(titleWord).join(" ") : c; }
    return out;
  }
  const hasStreetNumber = (street) => /^\d+[a-z]?(-\d+)?\s/i.test(String(street || "").trim());
  // Everything the add-station form needs: the cleaned name and place, and what to point out.
  function cleanStation(brand, street) {
    const b0 = tidyBrand(brand), fix = brandFix(b0);
    const a = splitAddress(street);
    const b = fix && fix.sure ? fix.brand : b0;
    return {
      brand: b, suggest: fix && !fix.sure ? fix.brand : null, street: a.street, city: a.city, state: a.state, postcode: a.postcode,
      label: [b || "Brand", a.street].filter(Boolean).join(" · "),
      place: [a.city, [a.state, a.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", "),
      needsStreet: !a.street, needsNumber: !!a.street && !hasStreetNumber(a.street),
    };
  }

  // Checks the date read off a receipt against the fill's own date, which is the actual day unless the owner changed it.
  // The receipt never sets the date: a "12" read as "02" filed December fills in February.
  // "same" agrees; "recent" is another day the owner may have filled, so it can be offered; "wrong" can't be right: it's
  // in the future, or over RECEIPT_DAYS back (a misread month moves a date at least 28 days); "none" wasn't read.
  const RECEIPT_DAYS = 27;
  function checkReceiptDate(read, formDate, todayStr) {
    const at = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(d || "")); if (!m) return null; const t = Date.UTC(+m[1], +m[2] - 1, +m[3]); return new Date(t).toISOString().slice(0, 10) === m[0] ? t / 86400000 : null; };
    const r = at(read), t = at(todayStr), f = at(formDate);
    if (r === null || t === null) return "none";
    if (r === f) return "same";
    return r <= t && (t - r <= RECEIPT_DAYS || (f !== null && Math.abs(f - r) <= RECEIPT_DAYS)) ? "recent" : "wrong";
  }

  root.Calc = { TANK, BAND, GRADES, MAX_OCTANE, MAX_PRICE, RACE_GRADES, TUNE_LIMITS, COMMON_OILS, FACTORY_FILTER, DEFAULT_SETTINGS, num, clamp, r1, stationKey, keyFor, withDefaults, maxTarget,
    gasEthanol, seasonalDefault, stopTotals, e85Assumption, fuelLeft, plan, planForDollars, SD_LEFT, SD_SENSOR, bandOf, deriveRows, summarize, addMonths, oilStatus, parseReceiptText, checkReceiptDate,
    BRANDS: STATION_BRANDS, brandFix, tidyBrand, tidyStreet, splitAddress, hasStreetNumber, cleanStation };
})(typeof window !== "undefined" ? window : globalThis);
