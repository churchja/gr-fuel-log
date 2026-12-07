// Unlisted file pages for the companies we send demos to: share/<id>-<random>/ holds that company's sales slide show,
// a PDF of the same slides, and a page linking both and the live demo. The page is linked only from the email to that
// company, not from the app or the site, and asks search engines not to index it. The site's code is public on GitHub,
// so these pages are unlisted, not private: they hold nothing but the sample-data slides.
// Run after video/sales-slides.js: node demos/share.js [id ...]   (no id: every built demo except those in KEEP)
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { execFileSync } = require("child_process");
const BRANDS = require("./brands");
const FRAME = require("./frames");
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "video", "out");
const LINKS = path.join(__dirname, "share-links.json");
// eFlexFuel's page (slides plus six screenshots) is kept by hand: updated Dec 7, 2026 for the one-pump app.
const KEEP = new Set(["eflex"]);

const links = fs.existsSync(LINKS) ? JSON.parse(fs.readFileSync(LINKS, "utf8")) : {};
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const possessive = (name) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
const mb = (f) => (fs.statSync(f).size / 1048576).toFixed(1) + " MB";

// The PDF is made from the pictures inside the slide show, one page per slide.
function pdfFrom(ppsx, pdf) {
  execFileSync("python3", ["-I", "-c", `
import sys, zipfile, io, re
from PIL import Image
z = zipfile.ZipFile(sys.argv[1])
media = sorted([n for n in z.namelist() if n.startswith("ppt/media/")], key=lambda n: int(re.search(r"image-(\\d+)", n).group(1)))
imgs = [Image.open(io.BytesIO(z.read(m))).convert("RGB").resize((1920, 1080), Image.LANCZOS) for m in media]
imgs[0].save(sys.argv[2], save_all=True, append_images=imgs[1:], resolution=144, quality=88)
print(len(imgs))
`, ppsx, pdf]).toString().trim();
  return Number(execFileSync("python3", ["-I", "-c", "import sys,zipfile;print(len([n for n in zipfile.ZipFile(sys.argv[1]).namelist() if n.startswith('ppt/media/')]))", ppsx]).toString().trim());
}

function page(id, b, files, slides) {
  const [accent, plate, scale] = FRAME[id] || ["#ff5500"];
  const logo = fs.readdirSync(path.join(ROOT, "demo", id)).find((f) => /^logo\./.test(f));
  const h = Math.round(34 * (scale || 1));
  const logoTag = `<img src="logo${path.extname(logo)}" alt="${esc(b.title)}" style="height:${h}px;width:auto;max-width:280px;display:block">`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${b.generic ? "Flex Fuel App" : `${esc(b.title)} Flex Fuel`} · Slides</title>
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<link rel="icon" href="../../icons/icon-192.png" type="image/png">
<style>
/* Built by demos/share.js: the slides sent to ${esc(b.title)}, linked only from that email. */
:root { --bg: #0b0b0b; --card: #161616; --line: #2a2a2a; --ink: #f2f2f2; --soft: #b9b9b9; --dim: #8a8a8a; --accent: ${accent}; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 400 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
main { max-width: 760px; margin: 0 auto; padding: 32px 16px 56px; display: grid; gap: 28px; }
header { display: grid; gap: 12px; }
.plate { justify-self: start; ${plate ? `background: ${plate}; border-radius: 8px; padding: 8px 12px;` : ""} }
h1 { margin: 0; font: 700 30px/1.15 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
p { margin: 0; color: var(--soft); }
a { color: var(--accent); }
.files { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); }
.file { display: grid; gap: 6px; padding: 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); text-decoration: none; color: var(--ink); }
.file:hover { border-color: var(--accent); }
.file span { color: var(--dim); font-size: 14px; }
.file .go { color: var(--accent); font-weight: 600; font-size: 15px; }
footer { color: var(--dim); font-size: 13px; border-top: 1px solid var(--line); padding-top: 16px; }
</style>
</head>
<body>
<main>
  <header>
    <div class="plate">${logoTag}</div>
    <h1>${b.generic ? "A flex fuel app in your shop's name: the slides" : `${esc(b.title)} Flex Fuel: the slides`}</h1>
    <p>${b.generic ? `A two-minute look at an app for a flex fuel shop's customers, from Jason Church, Shady Acres Ventures LLC. "Your Shop" and its logo and products are placeholders that show where yours would go.` : `A two-minute look at a concept app for ${esc(possessive(b.title))} flex fuel customers, from Jason Church, Shady Acres Ventures LLC.`} Click through at your own pace. You can also try the app itself on a phone, with no sign-in: <a href="https://fuel.shadyacres.my/demo/${id}/">fuel.shadyacres.my/demo/${id}</a>.</p>
  </header>
  <section class="files">
    <a class="file" href="${esc(files.pdf)}" download><b>Slides as a PDF</b><span>${slides} pages · ${mb(path.join(files.dir, files.pdf))} · opens anywhere, easy to forward</span><span class="go">Download PDF</span></a>
    <a class="file" href="${esc(files.ppsx)}" download><b>Slides as a PowerPoint show</b><span>${slides} slides · ${mb(path.join(files.dir, files.ppsx))} · opens straight into the presentation</span><span class="go">Download slide show</span></a>
  </section>
  <footer>${b.generic ? "A sample by Shady Acres Ventures LLC, made to show flex fuel shops what the app could do for their customers." : `A concept by Shady Acres Ventures LLC, made to show ${esc(b.title)} what the app could do for its customers. Not an official ${esc(b.title)} product.`} Screens show sample data. Questions: <a href="mailto:jason.a.church@shadyacres.my">jason.a.church@shadyacres.my</a></footer>
</main>
</body>
</html>
`;
}

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(BRANDS).filter((id) => !BRANDS[id].mockup && !KEEP.has(id));
for (const id of ids) {
  const b = BRANDS[id], label = b.title.replace(/[^A-Za-z0-9]+/g, "-");
  const deck = path.join(OUT, `${label}-Flex-Fuel-sales-landscape.ppsx`);
  if (!fs.existsSync(deck)) { console.log(`skip ${id}: no slide show built (${path.basename(deck)})`); continue; }
  if (!links[id]) links[id] = `${id}-${crypto.randomBytes(8).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10)}`;
  const dir = path.join(ROOT, "share", links[id]); fs.mkdirSync(dir, { recursive: true });
  const files = { dir, ppsx: `${label}-Flex-Fuel-sales-landscape.ppsx`, pdf: `${label}-Flex-Fuel-slides.pdf` };
  fs.copyFileSync(deck, path.join(dir, files.ppsx));
  const slides = pdfFrom(deck, path.join(dir, files.pdf));
  const logo = fs.readdirSync(path.join(ROOT, "demo", id)).find((f) => /^logo\./.test(f));
  fs.copyFileSync(path.join(ROOT, "demo", id, logo), path.join(dir, "logo" + path.extname(logo)));
  fs.writeFileSync(path.join(dir, "index.html"), page(id, b, files, slides));
  console.log(`${id}: https://fuel.shadyacres.my/share/${links[id]}/  (${slides} slides)`);
}
links.eflex = links.eflex || "eflex-ikf29gvfv9";
fs.writeFileSync(LINKS, JSON.stringify(Object.fromEntries(Object.entries(links).sort()), null, 2) + "\n");
