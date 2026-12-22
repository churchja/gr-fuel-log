// What GR Fuel Log 51 fixed: a receipt dated 12/21 read as 02/21 saved the fill in February. It sat at the bottom of
// History, and the pump screen never asked for the ethanol % after it. The clock is set, and the numbers are made up. Run: node test/v51.test.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const W = path.resolve(__dirname, "..");
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const MOTO = "MotoMart · E Lloyd Expy", COSTCO = "Costco · Cross Pointe";
const PRESET = { setupDone: true, pumps: "two", target: 40, tuneLimit: 50, gasGrade: 93, primaryE85: MOTO, primaryE85Id: "st-moto", primaryGas: COSTCO, primaryGasId: "st-costco", year: 2024, trans: "mt", receiptMode: "claude", serviceStart: 20000 };
const fill = (id, date, odometer, before, after) => ({ id, user_id: "u-test", date, odometer, dte: 30, sensor_before: before, sensor_after: after, full: true, target: 40, plan: null, notes: null,
  stops: [{ kind: "e85", gallons: 5, price: 2.5, total: 12.5, station: MOTO, station_id: "st-moto" }, { kind: "gas", grade: 93, gallons: 5, price: 3.8, total: 19, station: COSTCO, station_id: "st-costco" }] });
const E85 = { station: "MOTOMART", fuel: "E85", octane: null, gallons: 6, price_per_gallon: 2.5, total: 15 };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Chicago" });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date("2026-12-21T22:56:00Z"));
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", (route) => {
    const u = route.request().url();
    if (u.includes("supabase-js")) return route.fulfill({ contentType: "application/javascript", body: fs.readFileSync(W + "/test/next-mock-supabase.js", "utf8") });
    if (u.includes("challenges.cloudflare.com")) return route.fulfill({ contentType: "application/javascript", body: "window.turnstile={render:function(el,o){setTimeout(function(){o.callback('test-token');},10);return 'w1';}};" });
    if (u.startsWith("http://localhost:4173/")) { const p = W + "/" + (new URL(u).pathname.slice(1) || "index.html"); return fs.existsSync(p) ? route.fulfill({ path: p }) : route.fulfill({ status: 404, body: "" }); }
    return route.abort();
  });
  const log = (...a) => console.log(...a);
  const text = async (sel) => (await page.locator(sel).innerText()).replace(/\s+/g, " ");
  const db = () => page.evaluate(() => window.__db.fills);
  const scan = async (i, receipt) => {
    await page.evaluate((r) => { window.__receipt = r; }, receipt);
    await page.setInputFiles(`#ph${i}`, W + "/icons/icon-192.png");
    await page.waitForFunction(([n, g]) => document.querySelector(`#ga${n}`) && document.querySelector(`#ga${n}`).value === g, [i, String(receipt.gallons)]);
  };
  await page.goto("http://localhost:4173/index.html"); await page.waitForSelector("#email");
  await page.evaluate(([p, f]) => { sessionStorage.setItem("__preset", JSON.stringify(p)); sessionStorage.setItem("__presetDb", JSON.stringify({ fills: f, oil_changes: [] })); },
    [PRESET, [fill("f1", "2026-11-08", 20200, 8, 38), fill("f2", "2026-11-25", 20450, 38, 40)]]);
  await page.reload(); await page.waitForSelector("h1:has-text('Pump plan')"); // the preset starts signed in

  // 1 The receipt's month is misread: the fill keeps today's date, and the note says why
  await page.evaluate(() => { location.hash = "log"; }); await page.waitForSelector("h1:has-text('Log a fill')");
  await page.fill("#f-odo", "20720"); await page.fill("#f-dte", "20"); await page.fill("#f-before", "40");
  await scan(0, { ...E85, date: "2026-02-21" });
  const note = (await page.locator("#stops .stop").first().locator(".note-ok").innerText());
  log("1 date box:", await page.inputValue("#f-date"), "| note:", note);
  expect(await page.inputValue("#f-date") === "2026-12-21", "a receipt date 10 months back shouldn't move the fill");
  expect(/read as Feb 21, 2026/.test(note) && /stays on Dec 21, 2026/.test(note) && !(await page.locator("[data-act=useReceiptDate]").count()), "the note should say the receipt's date was ignored, with no button to use it");

  // 2 A Costco receipt that starts with the city is still the usual Costco, still on the shared station list
  await scan(1, { station: "EVANSVILLE COSTCO", fuel: "gas", octane: 93, gallons: 5, price_per_gallon: 3.8, total: 19, date: "2026-02-21" });
  await page.click("button:has-text('Save fill')"); await page.waitForSelector("h1:has-text('History')");
  let f = (await db()).find((x) => x.odometer === 20720);
  log("2 saved:", f.date, "| stops:", JSON.stringify(f.stops.map((s) => [s.station, s.station_id])));
  expect(f.date === "2026-12-21", "the fill should be saved under Dec 21");
  expect(f.stops[1].station === COSTCO && f.stops[1].station_id === "st-costco", "the usual Costco should keep its link");

  // 3 It's at the top of History, and the pump screen asks for the ethanol % after it
  expect(/^Dec 21, 2026/.test(await text(".card.list .item >> nth=0")), "the new fill should be first in History");
  await page.evaluate(() => { location.hash = "pump"; }); await page.waitForSelector("form.after-ask");
  log("3 pump screen:", await text("form.after-ask label"));
  expect(/Dec 21 fill/.test(await text("form.after-ask label")), "the pump screen should ask for the reading after the Dec 21 fill");
  await page.fill("#afterNow", "41"); await page.click("form.after-ask button[type=submit]");
  await page.waitForFunction(() => window.__db.fills.some((x) => x.odometer === 20720 && x.sensor_after === 41));

  // 4 A date typed or picked by hand that doesn't fit the odometer is asked about once
  await page.evaluate(() => { location.hash = "log"; }); await page.waitForSelector("h1:has-text('Log a fill')");
  await page.fill("#f-odo", "20900"); await page.fill("#f-date", "2026-02-22");
  const hint = await text("#f-odo-hint");
  await page.fill("#ga0", "5"); await page.click("button:has-text('Save fill')"); await page.waitForSelector(".note-err");
  const first = await text(".note-err");
  log("4 hint:", hint, "| Save:", first);
  expect(/Check the date/.test(hint) && /Check the date.*tap Save fill again/.test(first) && !(await db()).some((x) => x.odometer === 20900), "a February date with December's miles should be asked about");
  await page.fill("#f-date", "2026-12-21");
  expect(!/Check the date/.test(await text("#f-odo-hint")), "the warning should clear once the date is fixed");

  // 5 Yesterday's receipt: the fill stays on today, with one tap to use the receipt's day
  await scan(0, { ...E85, date: "2026-12-20" });
  log("5 yesterday's receipt:", await page.inputValue("#f-date"), "|", await page.locator("#stops .stop").first().locator(".note-ok").innerText(), "| button:", await text("[data-act=useReceiptDate]"));
  expect(await page.inputValue("#f-date") === "2026-12-21" && /receipt says Dec 20, 2026/.test(await page.locator("#stops .stop").first().locator(".note-ok").innerText()), "a receipt should never change the date by itself");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  await page.click("[data-act=useReceiptDate]");
  expect(await page.inputValue("#f-date") === "2026-12-20" && !(await page.locator("[data-act=useReceiptDate]").count()), "the button should set the receipt's day");
  // Its 20,900 mi are more than the Dec 21 fill's 20,720, so this one gets asked about too, and a second tap saves it
  await page.click("button:has-text('Save fill')"); await page.waitForSelector(".note-err");
  await page.click("button:has-text('Save fill')"); await page.waitForSelector("h1:has-text('History')");
  expect((await db()).some((x) => x.odometer === 20900 && x.date === "2026-12-20"), "a second tap should save it");

  // 6 A form opened on Dec 21 and picked up again on Dec 23 is dated Dec 23; a date the owner chose stays
  await page.evaluate(() => { location.hash = "log"; }); await page.waitForSelector("h1:has-text('Log a fill')");
  const opened = await page.inputValue("#f-date"), wake = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.clock.setFixedTime(new Date("2026-12-23T18:00:00Z")); await wake();
  const picked = await page.inputValue("#f-date");
  await page.fill("#f-date", "2026-12-22"); await wake();
  log("6 form opened", opened, "| picked up later:", picked, "| owner's own date:", await page.inputValue("#f-date"));
  expect(opened === "2026-12-21" && picked === "2026-12-23" && await page.inputValue("#f-date") === "2026-12-22", "an open form should move to the actual day, but never off a date the owner chose");
  log("errors:", errors.length ? errors : "none"); expect(!errors.length, "page errors");
  log("PASS version 51"); await browser.close();
})().catch((e) => { console.error("FAIL", e.message.split("\n")[0]); process.exit(1); });
