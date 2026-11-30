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

  // 6b The odd mixed fill: a second pump on the Fill screen, removable, saved as E85 + gas
  await page.evaluate(() => { location.hash = "pump"; }); await page.waitForSelector("h1:has-text('Fill up')");
  await page.fill("#f-dte", "30");
  expect(!(await page.locator(".stop-head").count()) && /^\d+\.\d$/.test(await page.getAttribute("#ga0", "placeholder") || ""), "a single pump shouldn't show stop headers, and should hint the tank's gallons");
  await page.click("[data-act=addStop]"); await page.waitForSelector(".stop[data-i='1']");
  expect(await page.locator(".stop-head").count() === 2 && !(await page.locator("[data-act=addStop]").count()), "two pumps should show both stops and hide the link");
  expect(!(await page.getAttribute("#ga0", "placeholder")) && !(await page.getAttribute("#ga1", "placeholder")), "with two pumps, neither stop should show the whole tank's gallons as a hint");
  await page.click("[data-act=askRemoveStop][data-i='1']"); await page.click("[data-act=removeStop]"); await page.waitForSelector("[data-act=addStop]");
  expect(await page.locator(".stop").count() === 1 && !(await page.locator(".stop-head").count()), "removing the second pump should bring back the single-pump form");
  await page.click("[data-act=addStop]"); await page.waitForSelector(".stop[data-i='1']");
  const kind2 = await page.locator("[data-act=stopKind][data-i='1'][aria-pressed=true]").innerText();
  await page.fill("#ga0", "4.2"); await page.fill("#pr0", "2.39"); await page.fill("#ga1", "6.3"); await page.fill("#pr1", "3.89");
  await page.click("button:has-text('Save fill')"); await page.waitForSelector("h1:has-text('History')");
  const top = (await page.locator(".card.list .item").first().innerText()).replace(/\s+/g, " ");
  const mixed = (await data()).fills.find((f) => f.stops.length === 2 && f.dte === 30);
  console.log("6b mixed fill:", kind2, "| saved", JSON.stringify(mixed && mixed.stops.map((s) => [s.kind, s.gallons])), "| row:", top);
  expect(/gas/i.test(kind2) && mixed && mixed.target === null && /E85 \+ gas/.test(top) && /4\.20 E85 \+ 6\.30 gas/.test(top), "the mixed fill saved or showed wrong");
  await page.click(".card.list .item >> nth=0"); await page.waitForSelector("h1:has-text('Edit fill')");
  expect(await page.locator(".stop").count() === 2 && !(await page.locator("[data-act=addStop]").count()), "editing a mixed one-pump fill should keep the Fill form with both stops");
  await page.click("[data-act=cancelFill]"); await page.waitForSelector("h1:has-text('History')");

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

  // A fresh one-pump owner in their own tab, set up on the usual E85 station (optionally standing somewhere).
  const fresh = async (at = null, usual = "911 Tek") => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e))); p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await p.route("**/*", (r) => {
      const u = r.request().url();
      if (u.startsWith("http://localhost:4173/")) { const f = W + new URL(u).pathname; return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: "" }); }
      if (/fonts\.(googleapis|gstatic)/.test(u)) return r.continue();
      // The phone's own reading finds no text here, so the app hands the photo on to the demo's stand-in reader.
      if (/tesseract/.test(u)) return r.fulfill({ contentType: "application/javascript", body: "window.Tesseract={createWorker:async()=>({recognize:async()=>({data:{text:'WELCOME\\nTHANK YOU FOR STOPPING'}}),terminate:async()=>{}})};" });
      outside.push(u); return r.abort();
    });
    await p.goto("http://localhost:4173/demo/dsx/index.html");
    if (at) await p.evaluate((a) => { window.__preview.here = a; }, at); // the demo's phone, standing here
    await p.click("[data-act=previewStart]"); await p.waitForSelector("text=Set up your car");
    await p.click("[data-k=model][data-v=grc]"); await p.click("[data-k=year][data-v='2024']");
    const row = usual === "911 Tek" ? "911 Tek Dr" : "800 NW Hwy";
    await p.click("#c-e85"); await p.fill("#pickQ", usual); await p.click(`.srow:has-text("${row}")`); await p.waitForSelector("text=Set up your car");
    await p.click("button:has-text('Save and start')"); await p.waitForSelector("h1:has-text('Fill up')");
    return { ctx, p };
  };

  // 10 A gas receipt from a Shell replaces the usual E85 station the app filled in, and sets the fuel to gas
  {
    const { ctx, p } = await fresh();
    const before = (await p.locator("#st0").innerText()).replace(/\s+/g, " ");
    await p.evaluate(() => { window.__preview.nextReceipt = { station: "SHELL", fuel: "gas", octane: 91, gallons: 10.2, price_per_gallon: 3.79, total: 38.66, date: null }; });
    await p.setInputFiles("#pl0", { name: "receipt.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
    await p.waitForFunction(() => /Read by Claude/.test(document.querySelector(".stop") ? document.querySelector(".stop").innerText : ""), null, { timeout: 15000 });
    const after = (await p.locator("#st0").innerText()).replace(/\s+/g, " "), fuel = await p.locator("[data-act=stopKind][data-i='0'][aria-pressed=true]").innerText();
    console.log("10 receipt:", before, "->", after, "| fuel:", fuel, "| gallons", await p.inputValue("#ga0"));
    expect(/911 Tek Dr/.test(before) && /Shell/i.test(after) && !/911 Tek Dr|WELCOME/i.test(after) && /Gas/.test(fuel) && await p.inputValue("#ga0") === "10.2", "a Shell gas receipt should set the station and the fuel (and the phone's junk reading shouldn't)");
    // A station the owner picked stays put, whatever the receipt says
    await p.click("#st0"); await p.fill("#pickQ", "911 Tek"); await p.click('.srow:has-text("911 Tek Dr")'); await p.waitForSelector("h1:has-text('Fill up')");
    await p.evaluate(() => { window.__preview.nextReceipt = { station: "SHELL", fuel: "gas", octane: 91, gallons: 9.8, price_per_gallon: 3.79, total: 37.14, date: null }; });
    await p.setInputFiles("#pl0", { name: "receipt.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
    await p.waitForFunction(() => document.querySelector("#ga0") && document.querySelector("#ga0").value === "9.8", null, { timeout: 15000 });
    const kept = (await p.locator("#st0").innerText()).replace(/\s+/g, " ");
    console.log("10b picked station kept:", kept);
    expect(/911 Tek Dr/.test(kept), "a station the owner picked should stay when a receipt is read");
    await ctx.close();
  }

  // 12 The usual station's own receipt keeps that station, even when another of the brand is nearer or busier
  {
    const { ctx, p } = await fresh(null, "800 NW");
    await p.evaluate(() => { window.__preview.nextReceipt = { station: "THORNTONS", fuel: "e85", octane: null, gallons: 10.4, price_per_gallon: 2.39, total: 24.86, date: null }; });
    await p.setInputFiles("#pl0", { name: "receipt.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
    await p.waitForFunction(() => document.querySelector("#ga0") && document.querySelector("#ga0").value === "10.4", null, { timeout: 15000 });
    const same = (await p.locator("#st0").innerText()).replace(/\s+/g, " ");
    console.log("12 same-brand receipt:", same);
    expect(/800 NW Hwy/.test(same), "a receipt from the usual station's brand should keep the usual station");
    // A fill saved at a station the owner picked, then edited: switching the fuel away and back keeps that station
    await p.click("#st0"); await p.fill("#pickQ", "911 Tek"); await p.click('.srow:has-text("911 Tek Dr")'); await p.waitForSelector("h1:has-text('Fill up')");
    await p.fill("#f-dte", "32"); await p.fill("#pr0", "2.39");
    await p.click("button:has-text('Save fill')"); await p.waitForSelector("h1:has-text('History')");
    await p.click(".card.list .item >> nth=0"); await p.waitForSelector("h1:has-text('Edit fill')");
    await p.click("[data-act=stopKind][data-i='0'][data-k=other]"); await p.click("[data-act=stopKind][data-i='0'][data-k=e85]");
    const kept = (await p.locator("#st0").innerText()).replace(/\s+/g, " ");
    console.log("12b edit, fuel switched and back:", kept);
    expect(/911 Tek Dr/.test(kept), "a station picked on a saved fill should survive a fuel switch while editing");
    await ctx.close();
  }

  // 11 Standing at a station: "At Shell · 395 Higgins Rd?" sets it for this fill with one tap
  {
    const { ctx, p } = await fresh({ lat: 42.10297, lon: -88.36031 });
    await p.waitForSelector("text=Use it for this fill", { timeout: 15000 });
    const banner = (await p.locator("#fillSuggest").innerText()).replace(/\s+/g, " ");
    await p.click("[data-act=useFillSuggest]"); await p.waitForFunction(() => !document.querySelector("#fillSuggest") || !document.querySelector("#fillSuggest").innerText.trim());
    const st = (await p.locator("#st0").innerText()).replace(/\s+/g, " ");
    console.log("11 suggestion:", banner, "| station now:", st);
    expect(/At Shell · 395 Higgins Rd\?/.test(banner) && /Shell · 395 Higgins Rd/.test(st), "the station suggestion should set this fill's station");
    await ctx.close();
  }

  // 13 A blend-kit company's demo opens on "Yes, two pumps"; either choice works, switching swaps the sample log, and
  // Start over opens on the company's default again
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e))); p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await p.route("**/*", (r) => {
      const u = r.request().url();
      if (u.startsWith("http://localhost:4173/")) { const f = W + new URL(u).pathname; return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: "" }); }
      if (/fonts\.(googleapis|gstatic)/.test(u)) return r.continue();
      outside.push(u); return r.abort();
    });
    const stops = () => p.evaluate(() => [...new Set(window.__preview.data().fills.map((f) => f.stops.length))].join());
    await p.goto("http://localhost:4173/demo/csg/index.html"); await p.click("[data-act=previewStart]"); await p.waitForSelector("text=Set up your car");
    const def = await p.locator("[data-k=pumps][aria-pressed=true]").innerText();
    expect(/two pumps/.test(def) && await p.locator("h2:has-text('Blend')").count() === 1, "CounterSpace's demo should open on two pumps");
    await p.click("[data-k=pumps][data-v=one]"); await p.click("[data-k=model][data-v=grc]"); await p.click("[data-k=year][data-v='2024']");
    await p.click("#c-e85"); await p.fill("#pickQ", "911 Tek"); await p.click('.srow:has-text("911 Tek Dr")'); await p.waitForSelector("text=Set up your car");
    await p.click("button:has-text('Save and start')"); await p.waitForSelector("h1:has-text('Fill up')");
    const oneLog = await stops();
    await p.evaluate(() => { location.hash = "car"; }); await p.waitForSelector("h1:has-text('Your car')");
    await p.click("[data-k=pumps][data-v=two]"); await p.waitForSelector("h2:has-text('Blend')"); await p.click("button:has-text('Save')"); await p.waitForSelector("h1:has-text('Pump plan')");
    const twoLog = await stops();
    await p.evaluate(() => { location.hash = "history"; }); await p.waitForSelector("h1:has-text('History')");
    const blendHistory = /average blend/i.test(await p.locator("#app").innerText());
    await p.evaluate(() => { location.hash = "car"; }); await p.waitForSelector("h1:has-text('Your car')");
    await p.click("[data-k=pumps][data-v=one]"); await p.click("button:has-text('Save')"); await p.waitForSelector("h1:has-text('Fill up')");
    const backLog = await stops();
    await p.click("[data-preview-reset]"); await p.waitForSelector("[data-act=previewStart]"); await p.click("[data-act=previewStart]"); await p.waitForSelector("text=Set up your car");
    const again = await p.locator("[data-k=pumps][aria-pressed=true]").innerText();
    console.log("13 CounterSpace: opens on", def, "| one-pump log stops:", oneLog, "| after switching to two:", twoLog, blendHistory ? "(blend History)" : "", "| back to one:", backLog, "| after Start over:", again);
    expect(oneLog === "1" && twoLog === "2" && blendHistory && backLog === "1" && /two pumps/.test(again), "switching between one and two pumps should swap the sample log, and Start over should open on the company's default");
    await ctx.close();
  }

  console.log("outside:", outside.length ? outside : "none", "| errors:", errors.length ? errors : "none");
  expect(!outside.length && !errors.length, "reached outside or threw errors");
  await browser.close();
  console.log("one-pump checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
