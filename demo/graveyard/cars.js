// Cars that aren't Toyotas, for the demos of companies whose kits fit them (a brand with `cars: true` in brands.js).
// demos/build.js copies this file into demo/<id>/ and loads it right after v49/service.js. It adds each car and its
// maker's normal maintenance schedule to window.Service, and changes "Toyota" to the car's maker in the app's
// schedule wording, so GR Fuel Log 49 in v49/ stays as it is.
// Every interval below was read from the maker's U.S. owner's manual for that car (linked per year).
(function () {
  "use strict";
  const V = window.Service, C = window.Calc;
  if (!V) return;
  const CHECKED = "2026-12-09";

  // Ford Focus ST, 2013 to 2018 (2.0 EcoBoost, 6-speed manual). Ford's normal schedule follows the car's oil life
  // monitor, never past 10,000 miles or one year; tires rotate at every oil change. Ford gives most items in miles
  // only, so their months assume about 10,000 miles a year. The 2013, 2015 and 2017 manuals give the same schedule.
  const FORD13 = "https://www.manualsdir.com/manuals/602070/ford-2013-focus-v1.html?page=321";
  const FORD15 = "https://www.manualsdir.com/manuals/601986/ford-2015-focus.html?page=433";
  const FOCUS_ITEMS = [
    { key: "oil", name: "Engine oil and filter", miles: 10000, months: 12, note: "Ford's oil life monitor usually asks for it between 7,500 and 10,000 miles. Never go past 10,000 miles or a year." },
    { key: "tires", name: "Tire rotation", miles: 10000, months: 12, note: "Ford: at every oil change." },
    { key: "cabin_air", name: "Cabin air filter", miles: 20000, months: 24 },
    { key: "engine_air", name: "Engine air filter", miles: 30000, months: 36 },
    { key: "brake_fluid", name: "Brake fluid", miles: 30000, months: 36, practice: true, note: "Not in Ford's normal schedule. Owners commonly change it every 2 to 3 years." },
    { key: "spark_plugs", name: "Spark plugs", miles: 100000, months: 120 },
    { key: "coolant", name: "Engine coolant", first: { miles: 100000, months: 72 }, miles: 50000, months: 36 },
    { key: "drive_belt", name: "Drive belt", miles: 150000, months: 180, note: "Ford: inspect at 100,000 miles and every other oil change after that. Replace by 150,000 miles." },
    { key: "mt_oil", name: "Manual transmission fluid", miles: 150000, months: 180, trans: "mt" },
  ];
  // Mazda's Schedule 1 (normal driving) for the Mazdaspeed 3 and 6. Spark plugs and the drive belt check are given
  // in miles only; their months assume about 15,000 miles a year. Coolant is for Mazda's FL22.
  const mazdaItems = ({ cabin, plugs, diff }) => [
    { key: "oil", name: "Engine oil and filter", miles: 7500, months: 6 },
    { key: "tires", name: "Tire rotation", miles: 7500, months: 6 },
    { key: "cabin_air", name: "Cabin air filter", miles: cabin, months: 24 },
    { key: "brake_fluid", name: "Brake fluid", miles: 30000, months: 36, practice: true, note: "Not in Mazda's Schedule 1. Owners commonly change it every 2 to 3 years." },
    { key: "engine_air", name: "Engine air filter", miles: 37500, months: 30 },
    { key: "drive_belt", name: "Drive belt check", miles: 37500, months: 30, note: "Mazda says inspect only." },
    ...(diff ? [{ key: "rear_diff", name: "Rear differential oil", miles: 28100, months: 24, practice: true, note: "Mazda: every 28,100 miles only in dusty, sandy or wet driving, long idling or many short trips." }] : []),
    { key: "spark_plugs", name: "Spark plugs", miles: plugs, months: Math.round(plugs / 1250) },
    { key: "coolant", name: "Engine coolant", first: { miles: 120000, months: 120 }, miles: 60000, months: 60, note: "For Mazda's FL22 coolant. Any other coolant: first at 60,000 miles or 4 years, then every 2 years." },
  ];
  const MS3_GEN1 = "https://www.manualsdir.com/manuals/113838/mazda-2008-speed3.html?page=272";
  const MS3_GEN2 = "https://www.mazdausa.com/siteassets/pdf/owners-optimized/2011/mazda3-4door/2011-mazda3-maintenance-schedule.pdf";

  const CARS = {
    focusst: {
      name: "Focus ST", maker: "Ford", tank: 12.4,
      note: "Ford's schedule follows the oil life monitor; these reminders use its longest interval. The 2013, 2015 and 2017 Focus manuals give the same schedule.",
      years: { 2013: FORD13, 2014: FORD15, 2015: FORD15, 2016: FORD15, 2017: FORD15, 2018: FORD15 },
      trans: () => ["mt"],
      items: () => FOCUS_ITEMS,
      sample: { year: 2017, odo: 68420, mpg: 25, mpg85: 21.5, mpgGas: 26.5, oil: "Motorcraft 5W-30 Synthetic Blend" },
    },
    ms3: {
      name: "Mazdaspeed 3", maker: "Mazda", tank: 15.9, tanks: { 2007: 14.5, 2008: 14.5, 2009: 14.5 },
      note: "Mazda's Schedule 1, for normal driving. Short trips, towing or track days call for its shorter Schedule 2.",
      years: { 2007: MS3_GEN1, 2008: MS3_GEN1, 2009: MS3_GEN1, 2010: MS3_GEN2, 2011: MS3_GEN2, 2012: MS3_GEN2, 2013: MS3_GEN2 },
      trans: () => ["mt"],
      items: (year) => mazdaItems({ cabin: year >= 2010 ? 30000 : 25000, plugs: 75000 }),
      sample: { year: 2012, odo: 91240, mpg: 20, mpg85: 17.5, mpgGas: 21.5, oil: "Mobil 1 5W-30" },
    },
    ms6: {
      name: "Mazdaspeed 6", maker: "Mazda", tank: 15.9,
      note: "Mazda's Schedule 1, for normal driving. Short trips, towing or track days call for its shorter Schedule 2.",
      years: { 2006: "https://www.manualsdir.com/manuals/123986/mazda-2006-speed6.html?page=256", 2007: "https://www.manualsdir.com/manuals/123521/mazda-2007-speed6.html?page=259" },
      trans: () => ["mt"],
      items: (year) => mazdaItems({ cabin: 25000, plugs: year <= 2006 ? 45000 : 75000, diff: true }),
      sample: { year: 2007, odo: 104860, mpg: 18.5, mpg85: 16, mpgGas: 20, oil: "Mobil 1 5W-30" },
    },
  };
  // The oils these cars' manuals call for (SAE 5W-30), offered when logging an oil change.
  const OILS = ["Motorcraft 5W-30 Synthetic Blend", "Motorcraft 5W-30 Full Synthetic", "Mobil 1 5W-30", "Castrol Edge 5W-30", "Pennzoil Ultra Platinum 5W-30"];

  Object.assign(V.CARS, CARS);
  const settings = () => { try { const d = window.__preview && window.__preview.data(); return (d && d.profile && d.profile.settings) || {}; } catch (e) { return {}; } };
  // A car no longer built is offered only in the years it was sold; the app's own rule adds next year's model.
  const offered = V.offeredYears, resolve = V.resolve, tank = V.tank;
  // The Mazdaspeed 3's tank grew in 2010: the size goes by the owner's model year.
  V.tank = (model) => { const car = CARS[model]; if (!car) return tank(model); const y = settings().year; return (car.tanks && car.tanks[y]) || car.tank; };
  V.offeredYears = (model) => (CARS[model] ? V.checkedYears(model) : offered(model));
  V.resolve = (model, year, trans) => { const r = resolve(model, year, trans); return CARS[model] ? { ...r, checkedOn: CHECKED } : r; };

  // The app's wording names Toyota. On these cars it names the car's maker instead.
  const makers = [...new Set(Object.values(CARS).map((c) => c.maker))];
  const model = () => settings().model || null;
  const fix = (text) => {
    const car = CARS[model()];
    let t = text.replace(/Not affiliated with Toyota(, Subaru)?,/g, `Not affiliated with ${makers.join(", ")},`);
    if (car) t = t.replace(/\bToyota's\b/g, `${car.maker}'s`).replace(/\bby Toyota\b/g, `by ${car.maker}`);
    return t;
  };
  const walk = (root) => {
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) if (/Toyota/.test(n.nodeValue)) { const t = fix(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
  };
  // The oils offered when logging an oil change: what these cars' manuals call for, not the GR Corolla's.
  if (C && Array.isArray(C.COMMON_OILS) && OILS.length) C.COMMON_OILS.splice(0, C.COMMON_OILS.length, ...OILS);
  const start = () => { walk(document.body); new MutationObserver(() => walk(document.body)).observe(document.body, { childList: true, subtree: true, characterData: true }); };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
