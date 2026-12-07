// What GR Fuel Log 50 added (tested at /next/ until it became the main app on Dec 7, 2026): the plan with no account,
// the safer limit check, partial and dollar plans, the pump screen, the setup questions, saving with no signal,
// spreadsheet export and account deletion. test/ui.test.js covers the rest of the app.
// Run: node test/v50.test.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const W = path.resolve(__dirname, "..");
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const PRESET = { setupDone: true, pumps: "two", target: 40, tuneLimit: 50, gasGrade: 87, primaryE85: "MotoMart · E Lloyd Expy", primaryE85Id: "st-moto", primaryGas: "Speedway · Main St", primaryGasId: "st-speedway", year: 2024, trans: "mt" };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.route("**/*", (route) => {
    const u = route.request().url();
    if (u.includes("supabase-js")) return route.fulfill({ contentType: "application/javascript", body: fs.readFileSync(W + "/test/next-mock-supabase.js", "utf8") });
    if (u.includes("challenges.cloudflare.com")) return route.fulfill({ contentType: "application/javascript", body: "window.turnstile={render:function(el,o){el.textContent='bot check ok';setTimeout(function(){o.callback('test-token');},10);return 'w1';}};" });
    if (u.startsWith("http://localhost:4173/")) { let p = W + new URL(u).pathname; if (p.endsWith("/")) p += "index.html"; return fs.existsSync(p) ? route.fulfill({ path: p }) : route.fulfill({ status: 404, body: "" }); }
    if (/fonts\.(googleapis|gstatic)/.test(u)) return route.continue();
    return route.abort();
  });
  const log = (...a) => console.log(...a);
  const text = async (sel) => (await page.locator(sel).innerText()).replace(/\s+/g, " ");
  const shot = (n) => page.screenshot({ path: `${W}/test/shot-v50-${n}.png`, fullPage: true });
  const calls = () => page.evaluate(() => window.__calls);
  const URL0 = "http://localhost:4173/index.html";

  // 1 Front page: the plan with no account, no testing tag now it's the main app, the disclaimer still at the bottom
  await page.goto(URL0); await page.waitForSelector("[data-act=tryPlan]");
  const tags = await page.locator(".nexttag").count(), fineBox = await page.locator("p.fine").boundingBox();
  log("1 front page: try button:", await text("[data-act=tryPlan]"), "| testing tags", tags, "| disclaimer bottom", Math.round(fineBox.y + fineBox.height));
  expect(tags === 0 && fineBox.y + fineBox.height > 760, "front page tag or disclaimer is wrong");
  await shot("front");

  // 2 The plan with no account matches the math, sends nothing and keeps its settings on the phone
  await page.click("[data-act=tryPlan]"); await page.waitForSelector("#readout");
  expect(page.url().endsWith("#try"), "the no-account plan should have its own link (#try)");
  await page.fill("#dte", "35"); await page.fill("#sensor", "38");
  const want = await page.evaluate(() => { const C = window.Calc, d = C.seasonalDefault(new Date().toLocaleDateString("en-CA")); return C.plan({ dte: 35, sensor: 38, target: 40, tuneLimit: 50, e85: d, e85Sd: 8, gasEth: 10, tank: 13.2 }); });
  const ro = await text("#readout");
  log("2 guest plan:", ro.slice(0, 120));
  expect(ro.includes(`${want.e85gal.toFixed(1)} gal`) && ro.includes(`likely E${Math.round(want.lo)} to E${Math.round(want.hi)}`), "the no-account plan doesn't match the math");
  expect(!(await page.locator("#tabs nav").isVisible().catch(() => false)), "no tabs without an account");
  await page.click("[data-act=target][data-d='1']");
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("next-guest")).target)) === 41, "the target should be kept on the phone");
  await page.click("[data-act=target][data-d='-1']");
  await shot("guest");

  // 3 Dollars: needs prices, then splits the money; the prices stay on the phone
  await page.click("[data-act=amtMode][data-v=usd]"); await page.fill("#amt", "30");
  expect(/Add both pump prices/.test(await text("#readout")), "dollar plan should ask for prices");
  await page.fill("#prE85", "2.39"); await page.fill("#prGas", "3.89");
  const usd = await text("#readout");
  log("3 dollars:", usd.slice(0, 110));
  const m = usd.match(/about \$(\d+\.\d\d)\./);
  expect(m && Number(m[1]) <= 30 && Number(m[1]) > 28.5 && /about \$\d+\.\d\d .*about \$\d+\.\d\d/.test(usd), "the $30 plan is wrong");
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("next-guest")).priceGas)) === "3.89", "prices should be kept on the phone");

  // 4 The pump screen: big numbers in pump order, and back
  await page.click("#bigBtn"); await page.waitForSelector(".bigview");
  const big = await text(".bigview"), fs1 = await page.locator(".bigline .bv").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  log("4 pump screen:", big, "| type", fs1 + "px");
  expect(/1 · E85/.test(big) && /2 · 93 OCTANE/i.test(big) && fs1 >= 56 && (await page.locator("#tabs").isHidden()), "the pump screen is wrong");
  await shot("pump-screen");
  await page.click("[data-act=bigClose]"); await page.waitForSelector("#readout");
  await page.click("[data-act=amtMode][data-v=full]");

  // 5 Limit: the high end of the range stays under the tune limit; the plan is trimmed to get there
  await page.click("#guestCar summary");
  for (let i = 0; i < 7; i++) await page.click("[data-act=target][data-d='1']");
  await page.fill("#dte", "35"); await page.fill("#sensor", "45");
  const lim = await text("#planWarn"), hi = Number((await text("#readout")).match(/to E(\d+)/)[1]);
  log("5 E47 target, E50 limit:", lim, "| high end E" + hi);
  expect(/Trimmed from/.test(lim) && hi < 50, "the plan should be trimmed to keep the high end under the limit");
  for (let i = 0; i < 7; i++) await page.click("[data-act=target][data-d='-1']");

  // 6 Out of reach: when to fill instead. Too rich: how far to burn down.
  await page.fill("#dte", "150"); await page.fill("#sensor", "10");
  const reach = await text("#planWarn");
  log("6a out of reach:", reach);
  expect(/fill at about \d+ miles to empty or lower/.test(reach), "out of reach should say when to fill");
  await page.fill("#dte", "200"); await page.fill("#sensor", "58");
  const burn = await text("#planWarn");
  log("6b too rich:", burn);
  expect(/Burn this tank down to about \d+ miles to empty/.test(burn) && /don't fill yet/.test(await text("#readout")), "too rich should say how far to burn down");

  // 7 Partial and gas only
  await page.fill("#dte", "35"); await page.fill("#sensor", "38");
  await page.click("[data-act=amtMode][data-v=gal]"); await page.fill("#amt", "5");
  const part = await text("#readout");
  log("7a 5 gallons:", part.slice(0, 90));
  expect(/^5\.0 gal in all/.test(part) && !/fill to full/.test(part), "a partial plan is wrong");
  await page.click("[data-act=amtMode][data-v=full]"); await page.check("#gasOnly");
  const gas = await text("#readout");
  log("7b gas only:", gas.slice(0, 80), "|", await text("#planWarn"));
  expect(/E85 0\.0 gal/.test(gas) && /Gas only/.test(await text("#planWarn")), "gas only is wrong");
  await page.uncheck("#gasOnly");
  const sent = (await calls()).filter((c) => c.table || (c.rpc && c.rpc !== "stations_known"));
  expect(!sent.length, "the plan with no account sent something: " + JSON.stringify(sent));

  // 8 Sign in from the plan; first-time setup asks plainly how you fill up and whether to share, with nothing picked
  await page.click("[data-act=guestSignin]"); await page.waitForSelector("#email");
  await page.waitForFunction(() => document.querySelector("#bot-check") && document.querySelector("#bot-check").textContent.includes("ok"));
  await page.fill("#email", "jason.a.church@shadyacres.my"); await page.click("text=Send me a code");
  await page.waitForSelector("#code"); await page.fill("#code", "123456"); await page.click("button:has-text('Sign in')");
  await page.waitForSelector("text=Set up your car");
  const pressed = await page.locator(".choice[aria-pressed=true]").count();
  log("8 setup:", await text("#pumpsQ"), "|", await text("#shareQ"), "| picked:", pressed);
  expect(pressed === 0, "setup shouldn't pick an answer for a new owner");
  await page.click("button:has-text('Save and start')");
  expect(/Choose how you fill up/.test(await text("#app")), "setup should ask how you fill up first");
  await page.click(".choice[data-k=pumps][data-v=two]"); await page.waitForSelector("h2:has-text('Blend')");
  await page.click("[data-k=year][data-v='2024']");
  await page.click("#c-e85"); await page.click('.srow:has-text("MotoMart")'); await page.waitForSelector("text=Set up your car");
  await page.click("button:has-text('Save and start')");
  expect(/share your fills/.test(await text("#app")), "setup should ask about sharing");
  await shot("setup");
  await page.click(".choice[data-k=share][data-v=no]"); await page.click("button:has-text('Save and start')");
  await page.waitForSelector("h1:has-text('Pump plan')");
  const st = await page.evaluate(() => window.__db.profiles[0].settings);
  log("8b saved:", JSON.stringify({ pumps: st.pumps, share: st.share }));
  expect(st.pumps === "two" && st.share === false, "setup answers didn't save");

  // 9 Signed in: prices come from members, and a partial plan carries into the fill form
  await page.evaluate((p) => { sessionStorage.setItem("__preset", JSON.stringify(p)); }, PRESET);
  await page.goto(URL0); await page.waitForSelector("#readout");
  await page.fill("#dte", "35"); await page.fill("#sensor", "38");
  log("9 prices:", await text("#priceLine"));
  expect(/E85 \$2\.49 \(members' latest\), 87 \$2\.89/.test(await text("#priceLine")) && /about \$/.test(await text("#readout")), "member prices should price the plan");
  await page.click("[data-act=amtMode][data-v=gal]"); await page.fill("#amt", "6");
  await page.click("#logPlan"); await page.waitForSelector("h1:has-text('Log a fill')");
  const full = await page.isChecked("#f-full"), ph = await page.getAttribute("#ga1", "placeholder");
  log("9b fill form from a 6 gal plan: filled to full", full, "| gas placeholder", ph);
  expect(!full && ph && !ph.startsWith("~"), "a partial plan should log as a partial fill");

  // 10 No signal: the fill is kept on the phone, marked in History, and uploads once, when the signal is back
  await page.fill("#f-odo", "12345"); await page.fill("#ga0", "2.4"); await page.fill("#ga1", "3.6");
  await page.evaluate(() => { window.__netDown = true; });
  await page.click("button:has-text('Save fill')"); await page.waitForSelector("h1:has-text('History')");
  const hist = await text("#app"), q = await page.evaluate(() => JSON.parse(localStorage.getItem("next-queue-u-test")));
  log("10 offline save:", (await text("#toast")), "| queued", q.length, "| tag", /Waiting to upload/.test(hist));
  expect(q.length === 1 && q[0].row.id && /Waiting to upload/.test(hist) && /No connection/.test(await text("#toast")), "an offline fill should wait on the phone");
  // It reached the server just as the signal dropped: the retry mustn't save it twice.
  await page.evaluate((row) => { window.__db.fills.push({ ...row, user_id: "u-test" }); window.__netDown = false; window.dispatchEvent(new Event("online")); }, q[0].row);
  await page.waitForFunction(() => !localStorage.getItem("next-queue-u-test"));
  const n = await page.evaluate((id) => window.__db.fills.filter((f) => f.id === id).length, q[0].row.id);
  log("10b back online: copies on the server", n, "| waiting tag gone", !/Waiting to upload/.test(await text("#app")));
  expect(n === 1, "the queued fill was saved twice");
  await page.evaluate(() => { window.__netDown = true; });
  await page.click("a[href='#pump']"); await page.waitForSelector("#readout");
  await page.click("a[href='#log']"); await page.fill("#f-odo", "12600"); await page.fill("#ga0", "4"); await page.click("button:has-text('Save fill')");
  await page.waitForSelector("h1:has-text('History')");
  await page.evaluate(() => { window.__netDown = false; window.dispatchEvent(new Event("online")); });
  await page.waitForFunction(() => !localStorage.getItem("next-queue-u-test"));
  expect((await page.evaluate(() => window.__db.fills.length)) === 2, "the second offline fill didn't upload");

  // 11 Opening with no signal and a sign-in that can't refresh: the member's own data, from the phone
  await page.evaluate(() => { sessionStorage.setItem("__expired", "1"); sessionStorage.setItem("__netDown", "1"); sessionStorage.setItem("__presetDb", JSON.stringify({ fills: window.__db.fills })); });
  await page.goto(URL0); await page.waitForSelector("#readout");
  const off = await text("#app");
  log("11 offline start:", off.slice(0, 160));
  expect(/Can't reach the app's server/.test(off) && /MotoMart/.test(off), "with no signal the plan should open with the member's own data");
  await page.fill("#dte", "30"); await page.fill("#sensor", "40");
  expect(/learned from/.test(await text("#readout")), "the offline plan should use the learned E85");
  await page.evaluate(() => { sessionStorage.removeItem("__expired"); sessionStorage.removeItem("__netDown"); window.__netDown = false; window.__refresh(); });
  await page.waitForFunction(() => !/Can't reach/.test(document.querySelector("#app").innerText));
  log("11b signal back: live again");

  // 12 Spreadsheet export
  await page.click("a[href='#more']"); await page.click("a[href='#car']"); await page.waitForSelector("[data-act=exportFills]");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("[data-act=exportFills]")]);
  const csv = fs.readFileSync(await dl.path(), "utf8").replace(/^﻿/, "").split("\r\n");
  log("12 export:", dl.suggestedFilename(), "|", csv[0].slice(0, 60), "| rows", csv.length - 1);
  expect(/^gr-fuel-log-fills-\d{4}-\d\d-\d\d\.csv$/.test(dl.suggestedFilename()) && csv[0].startsWith("Date,Odometer") && csv.length === 3, "the fills export is wrong");

  // 13 Delete account: says so plainly when the server can't yet; signs out with a note when it can
  await page.evaluate(() => { window.__noDeleteFn = true; });
  await page.click("[data-act=askDelAcct]"); await page.click("[data-act=deleteAccount]");
  expect(/isn't switched on yet\. Nothing was deleted/.test(await text("#app")), "a missing delete function should say nothing was deleted");
  await page.evaluate(() => { window.__noDeleteFn = false; });
  await page.click("[data-act=askDelAcct]"); await shot("delete-confirm"); await page.click("[data-act=deleteAccount]");
  await page.waitForSelector("#email");
  const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => /^next-(copy|queue)-/.test(k)));
  log("13 deleted:", await text(".note-ok"), "| phone copies left", left.length);
  expect(/Your account and everything in it were deleted/.test(await text(".note-ok")) && !left.length && (await page.evaluate(() => window.__deleted)), "account deletion is wrong");

  // 14 One pump: the pump screen shows what the tank takes and costs
  await page.evaluate((p) => { sessionStorage.setItem("__preset", JSON.stringify({ ...p, pumps: "one" })); }, PRESET);
  await page.goto(URL0); await page.waitForSelector("h1:has-text('Fill up')");
  await page.fill("#f-dte", "35"); await page.click("[data-act=bigOpen]"); await page.waitForSelector(".bigview");
  const one = await text(".bigview");
  log("14 one pump:", one);
  expect(/To fill ~\d+\.\d gal/i.test(one), "one-pump pump screen is wrong");

  log("errors:", errors.length ? errors : "none");
  expect(!errors.length, "page errors");
  await browser.close();
  log("PASS version 50");
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
