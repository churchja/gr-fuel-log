import "../calc.js"; // GR Fuel Log's math: every check version 49's math passed (test/v49-calc.test.mjs), plus version 50's below
const C = globalThis.Calc;
const t = (name, ok, got) => console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : " -> " + JSON.stringify(got)}`);
// Skill anchors (no car model, default DTE formula, no bias)
const p1 = C.plan({ dte: 35, sensor: 38, target: 40, tuneLimit: 50, e85: 85, e85Sd: 0, gasEth: 10, car: null });
t("anchor 35mi@38 summer -> 4.3", p1.e85gal === 4.3, p1);
const p2 = C.plan({ dte: 20, sensor: 10, target: 40, tuneLimit: 50, e85: 85, e85Sd: 0, gasEth: 10, car: null });
t("anchor 20mi@10 summer -> 5.3", p2.e85gal === 5.3, p2);
const p3 = C.plan({ dte: 34, sensor: 40, target: 40, tuneLimit: 50, e85: 70, e85Sd: 0, gasEth: 10, car: null });
t("anchor 34mi@40 winter -> 5.3", p3.e85gal === 5.3, p3);
// Bias: a sensor reading 2 high, target is the reading; plan lands at the target reading
const car = { dte_a: 0.95, dte_b: 20, bias: 2, bias_basis: 10 };
const p4 = C.plan({ dte: 35, sensor: 40, target: 40, tuneLimit: 50, e85: 70, e85Sd: 2, gasEth: 10, car });
t("bias-aware plan lands on target reading", Math.abs(p4.predicted - 40) < 0.3, p4);
// E70 target unreachable with E66 pump fuel
const p5 = C.plan({ dte: 35, sensor: 40, target: 70, tuneLimit: 85, e85: 66, e85Sd: 2, gasEth: 10, car: null });
t("E70 with E66 fuel clamps to all E85", p5.clamped === "full" && p5.predicted < 66, p5);
// Rich tank: gas only, and refuse when even all gas is over the cap
const p6 = C.plan({ dte: 300, sensor: 58, target: 40, tuneLimit: 50, e85: 70, e85Sd: 2, gasEth: 10, car: null });
t("rich tank near limit -> zero E85 and over cap", p6.clamped === "zero" && p6.overCap, p6);
// Ethanol-free and E15 gas
t("ethanol-free gas = 0", C.gasEthanol({ ethanolFree: true }, 93) === 0, null);
t("88 octane = E15", C.gasEthanol({}, 88) === 15, null);
t("race fuel 100 and up = no ethanol", C.gasEthanol({}, 100) === 0 && C.gasEthanol({}, 110) === 0 && C.gasEthanol({}, 99) === 10 && C.gasEthanol({}, 93) === 10, null);
t("race fuel with its ethanol logged keeps it", C.gasEthanol({}, 110, 5) === 5, null);
const raceTot = C.stopTotals({ stops: [{ kind: "e85", gallons: 5 }, { kind: "gas", grade: 110, gallons: 5 }] }, {});
t("a race fuel stop adds no ethanol", raceTot.ethGal === 0 && raceTot.gallons === 10, raceTot);
// Bands
t("E43 at E40 target is on target", C.bandOf(43, 40, 50) === "on", null);
t("E44 is high", C.bandOf(44, 40, 50) === "high", null);
t("E36 is low", C.bandOf(36, 40, 50) === "low", null);
t("E48 with E50 tune is danger", C.bandOf(48, 40, 50) === "danger", null);
// Receipt text parsing
const r = C.parseReceiptText(`MOTOMART #1234\n6328 E LLOYD EXPY\nEVANSVILLE IN\n11/05/26 5:41 PM\nPUMP 04 E85 FLEX FUEL\nGALLONS 5.312\nPRICE/GAL $2.379\nFUEL SALE $12.64\nVISA ****1234`);
t("receipt: gallons/price/total/fuel/date/station", r.gallons === 5.312 && r.price === 2.379 && r.total === 12.64 && r.fuel === "e85" && r.date === "2026-11-05" && /MOTOMART/.test(r.station) && r.confident, r);
const r2 = C.parseReceiptText(`COSTCO WHOLESALE\nCROSS POINTE\nPUMP 7 PREMIUM\n5.100 G @ 3.299\nTOTAL 16.82`);
t("receipt: premium -> gas 93 and @ price", r2.fuel === "gas" && r2.octane === 93 && r2.gallons === 5.1 && r2.price === 3.299 && r2.total === 16.82, r2);
// Race fuel from a track pump: octane past 100, prices past $10 a gallon, and a store number isn't an octane
const rf1 = C.parseReceiptText(`TRACK FUEL\nPUMP 2 RACE FUEL 110\n5.000 G @ 11.499\nTOTAL 57.50`);
t("receipt: race fuel 110 at $11.499", rf1.fuel === "gas" && rf1.octane === 110 && rf1.price === 11.499 && rf1.total === 57.5, rf1);
const rf2 = C.parseReceiptText(`SUNOCO\nSUPREME 112\nGALLONS 4.000\nPRICE/GAL $12.99\nTOTAL 51.96`);
t("receipt: Sunoco Supreme 112", rf2.fuel === "gas" && rf2.octane === 112 && rf2.price === 12.99, rf2);
const rf3 = C.parseReceiptText(`VP RACING FUELS\n116 OCTANE\nGALLONS 3.000\nPRICE/GAL $18.50\nTOTAL 55.50`);
t("receipt: 116 octane at $18.50", rf3.octane === 116 && rf3.price === 18.5, rf3);
const rf4 = C.parseReceiptText(`RACETRAC #123\nPUMP 5 PREMIUM 93\nGALLONS 5.000\nPRICE/GAL $3.599\nTOTAL 18.00`);
t("receipt: store number #123 isn't an octane", rf4.octane === 93, rf4);
// Gallons printed after the number, with the price line saying "/GAL": the price isn't read as the gallons (it was before Dec 7, 2026).
const after = [`SHELL\n12.345 gal\nPRICE/GAL $2.599\nTOTAL 32.08`, `MOTOMART\n12.345 GAL @ $2.599/GAL\nTOTAL $32.08`, `KWIK TRIP\nE85\n12.345 GAL @ 2.599`, `SPEEDWAY\n12.345 GAL\n$2.599/GAL\nTOTAL 32.08`];
t("receipt: 12.345 gal at $2.599, not 2.599 gal", after.every((x) => { const m = C.parseReceiptText(x); return m.gallons === 12.345 && m.price === 2.599 && m.confident; }), after.map((x) => C.parseReceiptText(x)));
t("receipt: gallons first still reads", C.parseReceiptText(`GALLONS: 9.870\nPRICE/GAL $3.199\nTOTAL $31.57`).gallons === 9.87 && C.parseReceiptText(`Volume 9.870 gal`).gallons === 9.87 && C.parseReceiptText(`QTY 9.870\n@ $3.199`).price === 3.199);
t("octane and price limits", C.MAX_OCTANE === 125 && C.MAX_PRICE === 40, [C.MAX_OCTANE, C.MAX_PRICE]);
// Oil status
const os = C.oilStatus([{ date: "2026-05-18", odometer: 43580 }], [{ odometer: 46340 }], { oilMiles: 3000, oilMonths: 6 }, "2026-11-06");
t("oil due soon: 240 mi / 12 days", os.milesLeft === 240 && os.daysLeft === 12 && os.level === "soon", os);
// E85 assumption sources
const a1 = C.e85Assumption({ which: "primary", settings: { primaryE85: "MotoMart E Lloyd" }, myStations: [{ station_key: "motomart e lloyd", value: 66.4, sd: 1.8, n_total: 40, n_mine: 9, last_value: 64, last_date: "2026-10-30" }], today: "2026-11-06" });
t("assumption from my station", a1.source === "learned" && /by you and other owners/.test(a1.why), a1);
const a2 = C.e85Assumption({ which: "other", settings: {}, today: "2026-11-06" });
t("assumption default winter", a2.value === 70 && a2.source === "default", a2);
// Stations from the shared list are matched by id, so a renamed station keeps its learning.
const ID = "8a1f0c2e-0000-4000-8000-000000000001";
t("station key by id", C.keyFor(ID, "Anything") === "id:" + ID && C.keyFor("", "MotoMart E Lloyd") === "motomart e lloyd", C.keyFor(ID, "x"));
const a3 = C.e85Assumption({ which: "primary", settings: { primaryE85: "MotoMart · E Lloyd Expy", primaryE85Id: ID }, myStations: [{ station_key: "id:" + ID, value: 67, sd: 2, n_total: 5, n_mine: 5 }], today: "2026-11-06" });
t("primary station learned by id", a3.source === "learned" && a3.value === 67, a3);
const a4 = C.e85Assumption({ which: "other", other: { id: ID, name: "Speedway" }, settings: {}, stations: [{ station_key: "id:" + ID, value: 72, sd: 3, n_fills: 14 }], today: "2026-11-06" });
t("other station uses community estimate", a4.source === "community" && a4.value === 72, a4);
const a5 = C.e85Assumption({ which: "other", other: { id: ID, name: "Speedway" }, settings: {}, car: { regional_value: 68, regional_sd: 4 }, today: "2026-11-06" });
t("other station with no data falls back to regional", a5.source === "regional" && a5.value === 68, a5);
// Imported fills can lack an odometer reading: no miles from or to them, and no borrowed blend across them.
const rowsN = C.deriveRows([
  { id: "a", date: "2026-10-21", odometer: null, full: true, sensor_before: null, sensor_after: 49, stops: [{ kind: "e85", gallons: 6.6, price: 2.379 }] },
  { id: "b", date: "2026-10-21", odometer: 46886, full: false, sensor_after: null, stops: [{ kind: "gas", gallons: 4.5, price: 5.499 }] },
  { id: "c", date: "2026-10-23", odometer: 47034, full: true, sensor_before: 37, stops: [{ kind: "gas", gallons: 6.9, price: 4.6 }] },
], {});
t("null odometer: sorted first on its day", rowsN.map((r) => r.f.id).join("") === "abc", rowsN.map((r) => r.f.id));
t("null odometer: no miles to or from it", rowsN[0].miles === null && rowsN[1].miles === null && rowsN[2].miles === 148, rowsN.map((r) => r.miles));
t("null odometer: next before reading not borrowed", rowsN[0].blend === 49 && rowsN[1].blendSrc === "next", rowsN.map((r) => [r.blend, r.blendSrc]));
// Station names: brand spelling, and city, state and ZIP split out of the street
t("brand: standard spelling used as is", JSON.stringify(C.brandFix("caseys")) === '{"brand":"Casey\'s","sure":true}' && C.brandFix("Hucks").brand === "Huck's" && C.brandFix("Shell") === null, C.brandFix("caseys"));
t("brand: misspelling offered", JSON.stringify(C.brandFix("Cheveron")) === '{"brand":"Chevron","sure":false}' && C.brandFix("Speedy") === null && C.brandFix("Goodstop") === null, C.brandFix("Cheveron"));
t("brand: store number dropped", C.tidyBrand("Thorntons #84") === "Thorntons" && C.tidyBrand("Casey's Store 3021") === "Casey's", C.tidyBrand("Thorntons #84"));
const sa = (x) => JSON.stringify(C.splitAddress(x));
t("address: city/state/ZIP after the street", sa("Center Ridge Rd Westlake OH 44145") === '{"street":"Center Ridge Rd","city":"Westlake","state":"OH","postcode":"44145"}', sa("Center Ridge Rd Westlake OH 44145"));
t("address: with commas and full words", sa("4951 Eldorado Parkway, McKinney, Texas 75070") === '{"street":"4951 Eldorado Pkwy","city":"McKinney","state":"TX","postcode":"75070"}', sa("4951 Eldorado Parkway, McKinney, Texas 75070"));
t("address: route numbers", sa("2000 US 41 N Henderson KY") === '{"street":"2000 US 41 N","city":"Henderson","state":"KY","postcode":null}' && C.splitAddress("1213 NC Highway 711 Lumberton NC 28358").street === "1213 NC Hwy 711", sa("2000 US 41 N Henderson KY"));
t("address: street alone is tidied, not split", sa("813 N St Joseph Ave") === '{"street":"813 N St Joseph Ave","city":null,"state":null,"postcode":null}' && C.splitAddress("w ventura boulevard").street === "W Ventura Blvd" && C.splitAddress("Parkway Dr").street === "Parkway Dr" && C.splitAddress("Main Ct").state === null, sa("w ventura boulevard"));
const cs = C.cleanStation("Cheveron", "Victoria");
t("clean station: suggestion and missing number", cs.suggest === "Chevron" && cs.needsNumber && cs.label === "Cheveron · Victoria" && C.cleanStation("Shell", "4951 Eldorado Pkwy").needsNumber === false, cs);
// Fuel left at a miles-to-empty reading: the car's learned line, the starting one before that, never past the tank
t("fuel left: learned line", Math.abs(C.fuelLeft(35, { dte_a: 0.95, dte_b: 20.4 }, 13.2) - 2.666) < 0.001 && Math.abs(C.fuelLeft(35, null, 13.2) - 2.7) < 1e-9 && C.fuelLeft(400, null, 13.2) === 13.2, C.fuelLeft(35, { dte_a: 0.95, dte_b: 20.4 }, 13.2));
t("fuel left: the plan uses the same number", Math.abs(C.plan({ dte: 35, sensor: 40, target: 40, tuneLimit: 50, e85: 70, e85Sd: 2, gasEth: 10, car: { dte_a: 0.95, dte_b: 20.4 }, tank: 13.2 }).R - C.fuelLeft(35, { dte_a: 0.95, dte_b: 20.4 }, 13.2)) < 1e-9, null);
// ---------- version 50 ----------
const A = { target: 40, tuneLimit: 50, gasEth: 10, car: null, tank: 13.2 };
// The range now covers fuel left and the sensor reading too, so it's never narrower than before.
const w = C.plan({ ...A, dte: 35, sensor: 38, e85: 85, e85Sd: 0 });
t("v50: range covers fuel left and the sensor", w.hi - w.predicted >= 2 && w.predicted - w.lo >= 2, w);
// The limit is checked against the high end as shown: trimmed until it rounds under the limit.
const tr = C.plan({ ...A, target: 47, dte: 35, sensor: 45, e85: 70, e85Sd: 8 });
t("v50: high end trimmed under the limit", tr.trimmedFrom !== null && tr.e85gal < tr.trimmedFrom && Math.round(tr.hi) < 50 && !tr.overCap, tr);
for (const [d, sn, e, sd, lim, tg] of [[35, 38, 85, 0, 50, 40], [20, 10, 70, 8, 50, 47], [60, 45, 70, 8, 50, 47], [10, 30, 85, 2, 60, 57], [35, 60, 80, 4, 85, 70]]) {
  const q = C.plan({ ...A, dte: d, sensor: sn, e85: e, e85Sd: sd, tuneLimit: lim, target: tg });
  t(`next: never shows a high end at the limit (${d}mi@${sn}, E${tg}/E${lim})`, q.overCap || (Math.round(q.hi) < lim && q.predicted < lim - 2), q);
}
// Out of reach: when a full E85 fill does reach the target. Too rich: how far to burn down first.
const ra = C.plan({ ...A, dte: 150, sensor: 10, e85: 70, e85Sd: 2 });
const atReach = C.plan({ ...A, dte: ra.reachAt, sensor: 10, e85: 70, e85Sd: 2 });
t("v50: out of reach says when to fill", ra.clamped === "full" && ra.reachAt > 0 && ra.reachAt < 150 && atReach.clamped !== "full", { ra, atReach });
t("v50: weak E85 can't ever reach it", C.plan({ ...A, dte: 30, sensor: 20, target: 60, tuneLimit: 70, e85: 55, e85Sd: 2 }).reachAt === null, null);
const bt = C.plan({ ...A, dte: 200, sensor: 58, e85: 70, e85Sd: 2 });
t("v50: too rich says how far to burn down", bt.overCap && bt.burnTo > 0 && bt.burnTo < 200 && !C.plan({ ...A, dte: bt.burnTo, sensor: 58, e85: 70, e85Sd: 2 }).overCap, bt);
// Partial fills: the gallons going in, blended for the target, and not a fill to full.
const pa = C.plan({ ...A, dte: 35, sensor: 38, e85: 85, e85Sd: 2, add: 5 });
t("v50: partial fill", pa.partial && Math.abs(pa.e85gal + pa.gas - 5) < 0.05 && Math.abs(pa.predicted - 40) < 1, pa);
t("v50: partial capped at the tank", C.plan({ ...A, dte: 35, sensor: 38, e85: 85, e85Sd: 2, add: 50 }).partial === false, null);
// Gas only: no E85, whatever the target.
const go = C.plan({ ...A, dte: 35, sensor: 38, e85: 85, e85Sd: 2, gasOnly: true });
t("v50: gas only", go.e85gal === 0 && go.gasOnly && go.clamped === null && go.predicted < 20, go);
// Dollars: spends no more than the amount, close to it; a full tank when the money covers it.
const pr = { e85: 2.39, gas: 3.89 };
const d30 = C.planForDollars({ ...A, dte: 35, sensor: 38, e85: 85, e85Sd: 2 }, 30, pr);
t("v50: $30 plan", d30.cost <= 30 && d30.cost > 29 && d30.partial && !d30.capped && Math.abs(d30.predicted - 40) < 1, d30);
const d100 = C.planForDollars({ ...A, dte: 35, sensor: 38, e85: 85, e85Sd: 2 }, 100, pr);
t("v50: money covers a full tank", d100.capped && !d100.partial && d100.cost < 100, d100);
t("v50: dollars need prices", C.planForDollars({ ...A, dte: 35, sensor: 38, e85: 85, e85Sd: 2 }, 30, { gas: 3.89 }) === null && C.planForDollars({ ...A, dte: 35, sensor: 38, e85: 85, e85Sd: 2, gasOnly: true }, 30, { gas: 3.89 }) !== null, null);
// mpg, fill to full: miles since the last fill to full over every gallon put in since. Version 49 divided by the
// last fill's gallons only, so after a partial fill it read low.
const gasFill = (id, date, odometer, gallons, full) => ({ id, date, odometer, full, stops: [{ kind: "gas", gallons, price: 3.5 }] });
const mp = C.deriveRows([gasFill("a", "2026-05-01", 1000, 11, true), gasFill("b", "2026-05-04", 1200, 3, false), gasFill("c", "2026-05-08", 1400, 9, true)], {});
t("v50: mpg after a partial fill: 400 mi on 3 + 9 gal", Math.abs(mp[2].mpg - 400 / 12) < 1e-9 && mp[2].mpgMiles === 400 && mp[2].mpgGallons === 12 && Math.abs(C.summarize(mp).mpg - 400 / 12) < 1e-9, mp[2]);
t("v50: no mpg on the partial fill itself", mp[1].mpg === null && mp[0].mpg === null, mp.map((r) => r.mpg));
t("v50: no mpg when the last full fill has no odometer", rowsN[2].mpg === null, rowsN[2].mpg);
// Every fill to full: the same mpg as version 49, fill by fill and in the summary.
{
  const { readFileSync } = await import("node:fs"), vm = await import("node:vm");
  const live = {};
  vm.runInNewContext(readFileSync(new URL("../v49/calc.js", import.meta.url), "utf8"), { window: live });
  let s = 5, bad = null;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 100 && !bad; k++) {
    let odo = 20000, day = 1;
    const fs = Array.from({ length: 2 + Math.floor(rnd() * 20) }, (_, i) => {
      odo += 150 + Math.floor(rnd() * 250); day += 1 + Math.floor(rnd() * 6);
      const d = new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10);
      return { id: String(i), date: d, odometer: rnd() < 0.08 ? null : odo, full: true, sensor_after: 40,
        stops: [{ kind: "e85", gallons: 2 + Math.round(rnd() * 50) / 10, price: 2.4 }, { kind: "gas", gallons: 3 + Math.round(rnd() * 40) / 10, price: 4 }] };
    });
    const a = live.Calc.deriveRows(fs, {}), b = C.deriveRows(fs, {});
    if (a.some((r, i) => r.mpg !== b[i].mpg)) bad = { k, a: a.map((r) => r.mpg), b: b.map((r) => r.mpg) };
    else if (live.Calc.summarize(a).mpg !== C.summarize(b).mpg) bad = { k, a: live.Calc.summarize(a).mpg, b: C.summarize(b).mpg };
  }
  t("v50: every fill to full: same mpg as version 49 (100 histories)", !bad, bad);
}
// ---------- version 51 ----------
// A receipt's date only checks the fill's. A "12" read as "02" used to file December fills in February.
const rd = (read, form = "2026-12-21", now = "2026-12-21") => C.checkReceiptDate(read, form, now);
t("receipt date: Dec 21 read as Feb 21 is wrong", rd("2026-02-21") === "wrong", rd("2026-02-21"));
t("receipt date: today agrees, last week is offered", rd("2026-12-21") === "same" && rd("2026-12-14") === "recent", rd("2026-12-14"));
t("receipt date: across New Year", rd("2026-12-30", "2027-01-03", "2027-01-03") === "recent" && rd("2027-12-30", "2027-01-03", "2027-01-03") === "wrong", null);
t("receipt date: never in the future", rd("2026-12-22") === "wrong" && rd("2027-02-21") === "wrong", null);
t("receipt date: an old receipt once the form is near its date", rd("2026-10-23", "2026-10-20") === "recent" && rd("2026-10-23", "2026-10-23") === "same", rd("2026-10-23", "2026-10-20"));
t("receipt date: none, or not a real date", rd(null) === "none" && rd("2026-02-31") === "none" && rd("12/21/26") === "none", null);
{
  // Any day of the year, scanned the same day with only the month misread: never offered
  let bad = null;
  for (let k = 0; k < 365 && !bad; k++) {
    const now = new Date(Date.UTC(2026, 0, 1 + k)).toISOString().slice(0, 10);
    for (let m = 1; m <= 12; m++) { const read = `${now.slice(0, 5)}${String(m).padStart(2, "0")}${now.slice(7)}`; if (read !== now && !/wrong|none/.test(C.checkReceiptDate(read, now, now))) bad = { now, read }; }
  }
  t("receipt date: a misread month is never offered, any day of the year", !bad, bad);
}
