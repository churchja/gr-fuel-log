// One-pump mode, in a demo with sample data: setup starts on one pump, the Fill screen replaces Pump and Log, the
// estimate follows miles to empty, a fill saves with one stop and no blend, and History shows each fuel's own numbers.
// Run: node test/onepump.test.js (with the site served at http://localhost:4173, e.g. python3 -m http.server 4173)
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const W = path.resolve(__dirname, "..");
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errors = [], outside = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.route("**/*", (r) => {
    const u = r.request().url();
    if (u.startsWith("http://localhost:4173/")) { const f = W + new URL(u).pathname; return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: "" }); }
    if (/fonts\.(googleapis|gstatic)/.test(u)) return r.continue();
    outside.push(u); return r.abort();
  });
  const text = async () => (await page.locator("#app").innerText()).replace(/\s+/g, " ");
  const data = () => page.evaluate(() => window.__preview.data());

  // 1 Setup starts on one pump, with no blend card
  await page.goto("http://localhost:4173/demo/dsx/index.html");
  await page.click("[data-act=previewStart]"); await page.waitForSelector("text=Set up your car");
  const pressed = await page.locator("[data-k=pumps][aria-pressed=true]").innerText();
  console.log("1 setup:", pressed, "| blend card:", await page.locator("h2:has-text('Blend')").count());
  expect(/one pump/.test(pressed) && !(await page.locator("h2:has-text('Blend')").count()), "setup should start on one pump, with no blend card");
  await page.click("[data-k=pumps][data-v=two]"); await page.waitForSelector("h2:has-text('Blend')");
  await page.click("[data-k=pumps][data-v=one]"); await page.waitForFunction(() => !document.querySelector("h2") || ![...document.querySelectorAll("h2")].some((h) => h.textContent === "Blend"));
  await page.click("[data-k=model][data-v=grc]"); await page.click("[data-k=year][data-v='2024']");
  await page.click("#c-e85"); await page.click('.srow:has-text("911 Tek Dr")'); await page.waitForSelector("text=Set up your car");
  await page.click("button:has-text('Save and start')"); await page.waitForSelector("h1:has-text('Fill up')");
  // What the app learns arrives a few seconds after setup; it must not redraw the form under someone typing
  await page.click("#f-dte"); await page.keyboard.type("3"); await page.waitForTimeout(4600);
  const kept = await page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, value: document.querySelector("#f-dte").value }));
  console.log("1b typing through the learning update:", JSON.stringify(kept));
  expect(kept.focus === "f-dte" && kept.value === "3", "the Fill screen redrew while miles to empty was being typed");
  await page.fill("#f-dte", "");

  // 2 Four tabs, and a sample log of single-pump fills with no ethanol readings
  const tabs = await page.locator("#tabs nav a span").allInnerTexts();
  const d = await data(), kinds = d.fills.map((f) => f.stops.map((s) => s.kind).join("+"));
  console.log("2 tabs:", tabs.join(" | "), "| sample fills:", kinds.join(","));
  expect(tabs.join() === "Fill,History,Community,More", "one pump should have Fill, History, Community and More");
  expect(d.fills.length === 12 && kinds.every((k) => k === "e85" || k === "gas") && kinds.filter((k) => k === "gas").length === 1 && d.fills.every((f) => f.sensor_before === null && f.sensor_after === null && f.target === null), "the one-pump sample log is wrong");

  // 3 Miles to empty drives the estimate, the gallons hint and (in the demo) the odometer
  const last = Math.max(...d.fills.map((f) => f.odometer));
  expect(/Enter miles to empty/.test(await page.locator("#fillEst").innerText()), "the estimate should wait for miles to empty");
  await page.fill("#f-dte", "35");
  const est = (await page.locator("#fillEst").innerText()).replace(/\s+/g, " "), odo = Number(await page.inputValue("#f-odo")), hint = await page.locator("#f-odo-hint").innerText();
  console.log("3 DTE 35:", est, "| odometer", odo, "|", hint, "| gallons hint", await page.getAttribute("#ga0", "placeholder"));
  expect(/~10\.5 gal/.test(est) && /\$25\.1\d/.test(est) && /\$2\.39 a gallon/.test(est) && /2\.7 gal are left at 35 miles to empty/.test(est), "the estimate is wrong");
  expect(odo - last > 180 && odo - last < 260 && /mi since your last fill/.test(hint) && (await page.getAttribute("#ga0", "placeholder")) === "10.5", "the odometer or gallons hint doesn't follow the estimate");

  // 4 Gas for this fill: the estimate uses the gas price. Ethanol readings are there when wanted.
  await page.click("[data-act=stopKind][data-k=gas]"); await page.waitForFunction(() => /\$3\.89 a gallon/.test(document.querySelector("#fillEst").innerText));
  await page.click("[data-act=stopKind][data-k=e85]"); await page.waitForFunction(() => /\$2\.39 a gallon/.test(document.querySelector("#fillEst").innerText));
  expect(!(await page.locator("#f-before").count()), "ethanol readings should be tucked away");
  await page.click("[data-act=showEth]"); await page.waitForSelector("#f-before");
  expect(await page.locator("#f-after").count() === 1, "both ethanol readings should show");

  // 5 Save: one stop, no target or plan
  await page.click("button:has-text('Save fill')"); await page.waitForSelector(".note-err");
  const noGal = await page.locator(".note-err").innerText();
  await page.fill("#ga0", "10.48"); await page.fill("#pr0", "2.39");
  await page.click("button:has-text('Save fill')"); await page.waitForSelector("h1:has-text('History')");
  const saved = (await data()).fills.find((f) => f.odometer === odo);
  console.log("5 saved:", noGal, "|", JSON.stringify({ odo: saved.odometer, dte: saved.dte, stops: saved.stops.map((s) => [s.kind, s.gallons, s.price]), target: saved.target, plan: saved.plan }));
  expect(noGal === "Enter the gallons." && saved.dte === 35 && saved.stops.length === 1 && saved.stops[0].kind === "e85" && saved.target === null && saved.plan === null, "the one-pump fill saved wrong");

  // 6 History: no blend numbers; each fill shows its own fuel's mpg and cost per mile
  const h = await text(), gasRow = h.slice(h.indexOf("Gas · 93"), h.indexOf("Gas · 93") + 90);
  const fl = (await data()).fills.sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer), gi = fl.findIndex((f) => f.stops[0].kind === "gas");
  const g = fl[gi], n = fl[gi + 1], want = ((g.stops[0].total / g.stops[0].gallons) * n.stops[0].gallons / (n.odometer - g.odometer)).toFixed(3);
  console.log("6 history:", h.slice(0, 200), "| gas row:", gasRow, "| expected $" + want + "/mi");
  expect(!/average blend|on target/i.test(h) && /average fill/i.test(h) && gasRow.includes("$" + want + "/mi"), "History should show gallons and each fuel's own cost per mile");

  // 7 Editing a fill uses the same form, with Cancel and Delete
  await page.click(".card.list .item >> nth=1"); await page.waitForSelector("h1:has-text('Edit fill')");
  expect(await page.locator("[data-act=cancelFill]").count() === 1 && await page.locator("[data-act=askDeleteFill]").count() === 1 && !(await page.locator("#fillEst").count()), "the edit form is wrong");
  await page.click("[data-act=cancelFill]"); await page.waitForSelector("h1:has-text('History')");

  // 8 What it learned: no sensor or accuracy sections
  await page.evaluate(() => { location.hash = "learned"; }); await page.waitForSelector("h1:has-text('What the app has learned')");
  const ln = await text();
  expect(!/Your flex sensor/i.test(ln) && !/Accuracy/i.test(ln) && /Add ethanol readings to a fill/.test(ln), "Learned should skip the sensor and accuracy for one pump");

  // 9 Switching to two pumps brings the pump plan back
  await page.evaluate(() => { location.hash = "car"; }); await page.waitForSelector("h1:has-text('Your car')");
  await page.click("[data-k=pumps][data-v=two]"); await page.waitForSelector("h2:has-text('Blend')");
  await page.click("button:has-text('Save')"); await page.waitForSelector("h1:has-text('Pump plan')");
  const tabs2 = await page.locator("#tabs nav a span").allInnerTexts();
  console.log("9 two pumps:", tabs2.join(" | "));
  expect(tabs2.join() === "Pump,Log,History,Community,More", "two pumps should bring back Pump and Log");
  await page.evaluate(() => { location.hash = "log"; }); await page.waitForSelector("h1:has-text('Log a fill')");
  expect(await page.locator("[data-act=addStop]").count() === 1 && await page.locator("#f-before").count() === 1, "after switching to two pumps, Log should be the two-pump form");

  console.log("outside:", outside.length ? outside : "none", "| errors:", errors.length ? errors : "none");
  expect(!outside.length && !errors.length, "reached outside or threw errors");
  await browser.close();
  console.log("one-pump checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
