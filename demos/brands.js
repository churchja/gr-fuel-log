// Branded demo mock-ups for other flex fuel kit companies. Each entry is that company's look, read from its own
// website (logo, colors, fonts) on Nov 25, 2026. demos/shots.js renders the real app with it, on sample data.
// These are mock-ups for approval: no company here has agreed to anything, and nothing is published.
const base = (name, short) => ({
  name: `${name} Flex Fuel`, product: "Flex Fuel", poweredBy: "Powered by Shady Acres Ventures LLC",
  concept: `A concept by Shady Acres Ventures LLC, made to show ${short} what the app could do for its customers. Not an official ${short} product.`,
  tagline: `Exactly how much E85 to pump for your ${short} flex fuel kit and tune, a fill log that learns your station's real E85, and service reminders for your car.`,
  models: [{ id: "grc", name: "GR Corolla" }, { id: "gr86", name: "GR86 / BRZ" }],
});

// A brand marked `mockup` only gets mock-up screens (demos/shots.js); demos/build.js skips it until Jason approves it.
// A brand marked `lookOnly` is approved, but its cars (BMW, Honda, GM) aren't in the app yet: its demo runs on the
// GR Corolla sample and says so in the ribbon.
module.exports = {
  csg: {
    title: "CounterSpace Garage", site: "https://counterspacegarage.com",
    logo: "https://www.counterspacegarage.com/skin/frontend/base/default/images/web-header-logo-hq.png",
    scheme: "light",
    fonts: "family=Roboto:wght@400;500;700&family=Roboto+Condensed:wght@500;700",
    partner: { ...base("CounterSpace Garage", "CounterSpace Garage"), id: "csg", storageKey: "csg",
      contact: { phone: "714-987-2740", website: "https://counterspacegarage.com", info: "sales@counterspacegarage.com" },
      promo: { items: [{ name: "CSG Spec CANBUS Flex Fuel Kit for GR Corolla", url: "https://counterspacegarage.com", models: ["grc"] }, { name: "CSG Spec brake pads", url: "https://counterspacegarage.com", models: ["grc", "gr86"] }, { name: "86 & BRZ maintenance guide", url: "https://counterspacegarage.com", models: ["gr86"] }] } },
    css: `:root { --bg: #f4f4f4; --surface: #ffffff; --sunken: #ececec; --ink: #333333; --muted: #606569; --line: #dddddd; --accent: #333333; --accent-ink: #ffffff; --accent-text: #333333; --highlight: #fde3e7;
        --go: #333333; --go-ink: #ffffff; --go-edge: #333333; --readout: #1c1c1c; --readout-ink: #ffffff; --brand: #ee001c; --promo-bg: #1c1c1c;
        --display: "Roboto Condensed", "Arial Narrow", sans-serif; --body: Roboto, Arial, sans-serif; }
      h1, h2, .btn.primary { text-transform: uppercase; letter-spacing: .02em; }
      .brandbar { background: #1c1c1c; margin: calc(-1 * max(14px, env(safe-area-inset-top, 0px))) -16px 0; padding: 8px 16px; border: 0; } .brandbar span { color: #cfcfcf; }
      .brandbar img { height: 34px; } .signin .brandmark img, .brandmark img { height: 62px; }`,
  },
  visconti: {
    title: "Visconti Tuning", site: "https://vtune.us",
    logo: "https://www.viscontituning.com/cdn/shop/files/vtuning-red_360x.png?v=1613158470",
    scheme: "light",
    fonts: "family=PT+Serif:wght@400;700&family=Source+Sans+3:wght@400;600;700",
    partner: { ...base("Visconti Tuning", "Visconti Tuning"), id: "visconti", storageKey: "visconti",
      contact: { website: "https://vtune.us", info: "john@vtune.us" },
      promo: { items: [{ name: "Visconti CANBOX Flex Fuel Kit for GR Corolla", url: "https://vtune.us", models: ["grc"] }, { name: "EcuTek tuning", url: "https://vtune.us", models: ["grc", "gr86"] }] } },
    css: `:root { --bg: #ffffff; --surface: #ffffff; --sunken: #f1f3f2; --ink: #000000; --muted: #555555; --line: #d9dedb; --accent: #b00000; --accent-ink: #ffffff; --accent-text: #b00000; --highlight: #fbe4e4;
        --go: #59756f; --go-ink: #ffffff; --go-edge: #47605b; --readout: #1a1a1a; --readout-ink: #ffffff; --brand: #b00000; --promo-bg: #59756f;
        --display: "Source Sans 3", "Helvetica Neue", sans-serif; --body: "PT Serif", Georgia, serif; }
      h1, h2 { text-transform: uppercase; letter-spacing: .03em; }
      .btn, .field, .seg, .tabs, .chip, input, select { font-family: var(--display); }
      body.signin { background: #ffffff; } body.signin #app { color: #000000; }
      body.signin .soft, body.signin #app > p { color: #555555 !important; } body.signin .powered { color: #555555; } body.signin .brandmark b { color: #000000; }
      body.signin .card { border: 1px solid #d9dedb; } body.signin .fine { color: #555555; }
      .brandbar img { height: 30px; } .signin .brandmark img, .brandmark img { height: 56px; }
      .promo .sep { background: #cbd5cc; }`,
  },
  delicious: {
    title: "Delicious Tuning", site: "https://www.delicioustuning.com",
    logo: "https://www.delicioustuning.com/sites/all/themes/theme687/logo.png",
    scheme: "dark",
    fonts: "family=Oswald:wght@400;500;600&family=Arimo:wght@400;600;700",
    partner: { ...base("Delicious Tuning", "Delicious Tuning"), id: "delicious", storageKey: "delicious",
      contact: { phone: "408-480-0995", website: "https://www.delicioustuning.com" },
      promo: { items: [{ name: "CAN Enabled Flex Fuel Kit V3 for GR Corolla", url: "https://www.delicioustuning.com", models: ["grc"] }, { name: "Stage 1 (91 oct) + Flex Fuel Complete Package", url: "https://www.delicioustuning.com", models: ["grc"] }, { name: "GR86 / BRZ CAN Flex Fuel Kit", url: "https://www.delicioustuning.com", models: ["gr86"] }] } },
    css: `:root { --bg: #0c1116; --surface: #161b21; --sunken: #20262d; --ink: #f0f0f0; --muted: #a2a6aa; --line: #2b3239; --dash: #3a424a; --accent: #e01020; --accent-ink: #ffffff; --accent-text: #ff5a66; --highlight: #3a1418;
        --go: #e01020; --go-ink: #ffffff; --go-edge: #e01020; --readout: #000000; --readout-ink: #ffffff; --readout-text: #f0f0f0; --brand: #e01020; --promo-bg: #000000;
        --good: #63cf96; --good-bg: #15301f; --warn: #f2a66c; --warn-bg: #382315; --danger: #ff7088; --danger-bg: #3c1520; --low: #8fb3ff; --high: #ff8a8a;
        --display: Oswald, "Arial Narrow", sans-serif; --body: Arimo, Arial, sans-serif; color-scheme: dark; }
      h1, h2, .btn.primary, .tabs span { text-transform: uppercase; letter-spacing: .04em; } h1 { font-weight: 500; }
      .brandbar img { height: 24px; } .signin .brandmark img, .brandmark img { height: 44px; }`,
  },
  e555: {
    title: "555 Engineering", site: "https://555engineer.com",
    logo: "https://www.555engineer.com/cdn/shop/files/Centered_555_Engineering.svg?v=1731027067",
    scheme: "light",
    fonts: "family=Archivo:wght@500;600;700&family=Questrial",
    partner: { ...base("555 Engineering", "555 Engineering"), id: "e555", storageKey: "e555",
      models: [{ id: "grc", name: "GR Corolla" }],
      contact: { website: "https://555engineer.com", info: "info@555engineer.com" },
      promo: { items: [{ name: "555 x CSG Flex Fuel Power Pack", url: "https://555engineer.com", models: ["grc"] }, { name: "GR Corolla track-tested parts", url: "https://555engineer.com", models: ["grc"] }] } },
    css: `:root { --bg: #eff0f5; --surface: #ffffff; --sunken: #e3e5ee; --ink: #0e1b4d; --muted: #4b557d; --line: #d5d8e6; --accent: #4770db; --accent-ink: #ffffff; --accent-text: #2f55b8; --highlight: #dfe7fb;
        --go: #0e1b4d; --go-ink: #ffffff; --go-edge: #0e1b4d; --readout: #010309; --readout-ink: #ffffff; --brand: #4770db; --promo-bg: #0e1b4d;
        --display: Archivo, "Segoe UI", sans-serif; --body: Questrial, "Segoe UI", sans-serif; }
      .btn { border-radius: 41px; } .stepper { border-radius: 41px; }
      .brandbar { background: #010309; margin: calc(-1 * max(14px, env(safe-area-inset-top, 0px))) -16px 0; padding: 8px 16px; border: 0; } .brandbar span { color: #c9cde0; }
      .brandbar img { height: 44px; margin-left: -4px; } .signin .brandmark img, .brandmark img { height: 92px; width: auto; margin: -16px 0 -18px 0; justify-self: start; }`,
  },
  burger: {
    lookOnly: true, title: "Burger Motorsports", site: "https://burgertuning.com",
    logo: "https://burgertuning.com/cdn/shop/files/burger-motorsports-logo_4438a390-bd5a-4300-b16f-440ec30b6db6.png?height=136",
    scheme: "light", screens: ["welcome", "pump", "history", "about"],
    fonts: "family=Inter:wght@400;500;600&family=Montserrat:wght@600;700",
    partner: { ...base("Burger Motorsports", "Burger Motorsports"), id: "burger", storageKey: "burger",
      contact: { website: "https://burgertuning.com", info: "sales@burgertuning.com" },
      promo: { items: [{ name: "Fuel-It! Bluetooth flex fuel kits", url: "https://burgertuning.com", models: ["grc"] }, { name: "JB4 tuners", url: "https://burgertuning.com", models: ["grc"] }] } },
    css: `:root { --bg: #f3f4f6; --surface: #ffffff; --sunken: #e9ebee; --ink: #1f1f1f; --muted: #5a5f66; --line: #d9dce1; --accent: #dd2525; --accent-ink: #ffffff; --accent-text: #c01818; --highlight: #fde3e3;
        --go: #000000; --go-ink: #ffffff; --go-edge: #000000; --readout: #000000; --readout-ink: #ffffff; --brand: #dd2525; --promo-bg: #000000;
        --display: Montserrat, "Segoe UI", sans-serif; --body: Inter, "Segoe UI", sans-serif; }
      .brandbar { background: #000000; margin: calc(-1 * max(14px, env(safe-area-inset-top, 0px))) -16px 0; padding: 8px 16px; border: 0; } .brandbar span { color: #d0d0d0; }
      .brandbar img { height: 34px; } .signin .brandmark img, .brandmark img { height: 62px; }`,
  },
  hondata: {
    lookOnly: true, title: "Hondata", site: "https://www.hondata.com",
    logo: "https://hondata.com/image/catalog/opencart-logo.png",
    scheme: "light", screens: ["welcome", "pump", "history", "about"],
    fonts: "family=Open+Sans:wght@400;600;700",
    partner: { ...base("Hondata", "Hondata"), id: "hondata", storageKey: "hondata",
      contact: { phone: "310-782-8278", website: "https://www.hondata.com" },
      promo: { items: [{ name: "CANFlex flex fuel kit", url: "https://www.hondata.com", models: ["grc"] }, { name: "FlashPro", url: "https://www.hondata.com", models: ["grc"] }] } },
    css: `:root { --bg: #ffffff; --surface: #ffffff; --sunken: #f0f0f0; --ink: #333333; --muted: #666666; --line: #e2e2e2; --accent: #d12323; --accent-ink: #ffffff; --accent-text: #c82222; --highlight: #fbe3e3;
        --go: #d12323; --go-ink: #ffffff; --go-edge: #b01c1c; --readout: #212529; --readout-ink: #ffffff; --brand: #d12323; --promo-bg: #d12323;
        --display: "Open Sans", "Segoe UI", sans-serif; --body: "Open Sans", "Segoe UI", sans-serif; }
      body.signin { background: #ffffff; } body.signin #app { color: #333333; }
      body.signin .soft, body.signin #app > p { color: #666666 !important; } body.signin .powered { color: #666666; } body.signin .brandmark b { color: #333333; }
      body.signin .card { border: 1px solid #e2e2e2; } body.signin .fine { color: #666666; }
      .promo .sale, .promo .tag { color: #ffffff; } .promo .sep { background: #f0b3b3; }
      .brandbar img { height: 22px; } .signin .brandmark img, .brandmark img { height: 40px; }`,
  },
  prl: {
    lookOnly: true, title: "PRL Motorsports", site: "https://www.prlmotorsports.com",
    logo: "https://prlmotorsports.com/cdn/shop/files/PRL_Logo_Black_500x140_d42eb9cc-8c99-402d-a898-5921e87c9a02_500x.png?v=1655920976",
    scheme: "light", screens: ["welcome", "pump", "history", "about"],
    fonts: "family=Barlow:wght@400;500;600;700",
    partner: { ...base("PRL Motorsports", "PRL Motorsports"), id: "prl", storageKey: "prl",
      contact: { website: "https://www.prlmotorsports.com", info: "support@prlmotorsports.com" },
      promo: { items: [{ name: "PRL WiFi flex fuel kits", url: "https://www.prlmotorsports.com", models: ["grc"] }, { name: "PRL intakes and engine mounts", url: "https://www.prlmotorsports.com", models: ["grc"] }] } },
    css: `:root { --bg: #ffffff; --surface: #ffffff; --sunken: #eef1f3; --ink: #394046; --muted: #5b6670; --line: #dde2e6; --accent: #0079ad; --accent-ink: #ffffff; --accent-text: #0079ad; --highlight: #dff3fb;
        --go: #394046; --go-ink: #ffffff; --go-edge: #394046; --readout: #1f2428; --readout-ink: #ffffff; --brand: #00a0df; --promo-bg: #00a0df;
        --display: Barlow, "Segoe UI", sans-serif; --body: Barlow, "Segoe UI", sans-serif; }
      body.signin { background: #ffffff; } body.signin #app { color: #394046; }
      body.signin .soft, body.signin #app > p { color: #5b6670 !important; } body.signin .powered { color: #5b6670; } body.signin .brandmark b { color: #394046; }
      body.signin .card { border: 1px solid #dde2e6; } body.signin .fine { color: #5b6670; }
      .tabs .promo a { color: #06222e; font-weight: 600; } .promo .sep { background: #06222e; }
      .brandbar img { height: 30px; } .signin .brandmark img, .brandmark img { height: 58px; }`,
  },
  dsx: {
    lookOnly: true, title: "DSX Tuning", site: "https://dsxtuning.com",
    logo: "https://dsxtuning.com/cdn/shop/files/DSX-Logo-Invert.svg?v=1749179520",
    scheme: "light", screens: ["welcome", "pump", "history", "about"],
    fonts: "family=Tomorrow:wght@500;600&family=Source+Code+Pro:wght@400;500;600",
    partner: { ...base("DSX Tuning", "DSX Tuning"), id: "dsx", storageKey: "dsx",
      // DSX's customers run OE flex fuel, so the welcome and About lines lead with the one-pump app.
      tagline: "What each fill will take and cost, what E85 really costs per mile, and service reminders for your car. Made for OE flex fuel, with a blend plan for anyone who mixes at the pump.",
      contact: { phone: "314-396-7333", website: "https://dsxtuning.com" },
      promo: { items: [{ name: "DSX flex fuel kits", url: "https://dsxtuning.com", models: ["grc"] }, { name: "Atlas port controllers", url: "https://dsxtuning.com", models: ["grc"] }] } },
    css: `:root { --bg: #fdfdfd; --surface: #ffffff; --sunken: #eef1f6; --ink: #0c1e37; --muted: #48566b; --line: #d8dee8; --accent: #063980; --accent-ink: #ffffff; --accent-text: #223e7c; --highlight: #dbe9fb;
        --go: #063980; --go-ink: #ffffff; --go-edge: #063980; --readout: #0c1e37; --readout-ink: #ffffff; --brand: #2f8fdc; --promo-bg: #063980;
        --display: Tomorrow, "Segoe UI", sans-serif; --body: "Source Code Pro", ui-monospace, monospace; }
      h1, h2, .btn.primary { text-transform: uppercase; letter-spacing: .03em; } body { font-size: 15px; }
      .brandbar { background: #063980; margin: calc(-1 * max(14px, env(safe-area-inset-top, 0px))) -16px 0; padding: 10px 16px; border: 0; } .brandbar span { color: #c7d6ee; }
      .brandbar img { height: 20px; } .signin .brandmark img, .brandmark img { height: 34px; }`,
    // Matt Koenig (Nov 30, 2026): DSX uses OE integrated flex fuel, so the car adapts and there's no blend to plan.
    // The deck shows one-pump mode: the fill screen's estimate and each fuel's own cost per mile.
    slides: { pumps: "one", order: ["open", "problem", "fill", "costs", "service", "brand", "sale", "support", "tuner", "shop", "cars", "share", "runs", "close"],
      captions: {
        problem: ["ask", "The question at the pump", "What will this fill cost?", "OE flex fuel adapts on its own, so there's nothing to blend. Owners still want to know what the tank will take, what it costs, and whether E85 pays off."],
        fill: ["yours", "For your customers", "One screen per fill", "They enter miles to empty. The app shows about how many gallons the tank will take and what that costs, then logs the fill from a receipt photo."],
        costs: ["yours", "For your customers", "What E85 really costs", "Each fill shows its own mpg and cost per mile, so E85 and gas sit side by side."],
        service: ["yours", "For your customers", "Service reminders for their car", "The maker's schedule for their car. What's due soon shows on the fill screen."],
        cars: ["limit", "For DSX Tuning", "Your cars come first", "This demo runs on a GR Corolla. The GM cars and trucks you tune are added before any customer uses it."],
      } },
  },
  // Integrated Engineering (read Nov 28, 2026). Built at Jason's request for a second approach after their first "not now".
  ie: {
    lookOnly: true, title: "Integrated Engineering", site: "https://performancebyie.com",
    logo: "https://performancebyie.com/cdn/shop/files/logo_x54_2x_b81995ec-10d1-46b9-a653-5aa22ae1f0c5_small@2x.png?v=1743432674",
    scheme: "dark", screens: ["welcome", "pump", "history", "about"],
    fonts: "family=Barlow:wght@400;500;600;700",
    partner: { ...base("Integrated Engineering", "Integrated Engineering"), id: "ie", storageKey: "ie",
      contact: { phone: "801-484-2021", website: "https://performancebyie.com", info: "sales@performancebyie.com" },
      promo: { items: [{ name: "IE TrueFlex sensor kit", url: "https://performancebyie.com", models: ["grc"] }, { name: "IE POWERlink", url: "https://performancebyie.com", models: ["grc"] }] } },
    css: `:root { --bg: #0b0b0b; --surface: #171717; --sunken: #232323; --ink: #f1efee; --muted: #a7a5a3; --line: #2e2e2e; --dash: #3d3d3d; --accent: #f0461c; --accent-ink: #ffffff; --accent-text: #ff7a55; --highlight: #3a1a10;
        --go: #f0461c; --go-ink: #ffffff; --go-edge: #f0461c; --readout: #000000; --readout-ink: #ffffff; --readout-text: #f1efee; --brand: #f0461c; --promo-bg: #000000;
        --good: #3fd2a4; --good-bg: #10302a; --warn: #f2a66c; --warn-bg: #382315; --danger: #ff7088; --danger-bg: #3c1520; --low: #8fb3ff; --high: #ff8a8a;
        --display: Barlow, "Segoe UI", sans-serif; --body: Barlow, "Segoe UI", sans-serif; color-scheme: dark; }
      h1, h2, .btn.primary { text-transform: uppercase; letter-spacing: .05em; font-weight: 700; }
      .dark, .readout { border: 1px solid #2e2e2e; }
      .brandbar img { height: 30px; } .signin .brandmark img, .brandmark img { height: 52px; }`,
  },
  // Batch 3 (read Nov 25, 2026; approved Nov 30): look-only, their cars aren't in the app either. COBB Tuning's site blocks automated visits, so it isn't here.
  eflex: {
    lookOnly: true, title: "eFlexFuel", site: "https://eflexfuel.com",
    logo: "https://eflexfuel.com/pub/media/images/logo/logo-eflexfuel-inverted.svg",
    scheme: "light", screens: ["welcome", "pump", "history", "about"],
    fonts: "family=Oswald:wght@500;600&family=Public+Sans:wght@400;500;600;700",
    partner: { ...base("eFlexFuel", "eFlexFuel"), id: "eflex", storageKey: "eflex",
      // eFlexPro runs any blend on its own, so the welcome and About lines lead with the one-pump app.
      tagline: "What each fill will take and cost, each station's real E85, what E85 really costs per mile, and service reminders for your car. Made for kits that run any blend, with a blend plan for anyone who mixes at the pump.",
      contact: { phone: "833-539-3835", website: "https://eflexfuel.com" },
      promo: { items: [{ name: "eFlexPro E85 conversion kit", url: "https://eflexfuel.com", models: ["grc"] }, { name: "eFlexPlus", url: "https://eflexfuel.com", models: ["grc"] }] } },
    // Pekka Salo (CTO, StepOne Tech) replied Nov 30: eFlexPro already adjusts the engine for any blend, and eFlexGauge shows
    // the ethanol content. So the demo opens on the one-pump app (Dec 7), and the deck skips the tune-limit pitch and
    // shows what the app adds next to their kit, with the blend plan as the other way. (No "learns" slide: the
    // one-pump sample log has no gauge readings, so its Learned page has no station measured yet.)
    slides: {
      pumps: "one",
      tuneLimit: 85, // the kit runs any blend, so no red line at E50
      order: ["open", "problem", "fill", "gauge", "costs", "other", "service", "brand", "sale", "support", "cars", "runs", "close"],
      captions: {
        problem: ["ask", "The question at the pump", "What will this fill take and cost?", "eFlexPro runs well on any blend, so there's nothing to work out. Your customers still want to know what the tank will take, what it costs, and how strong each station's E85 really is."],
        fill: ["yours", "For your customers", "One screen per fill", "They enter miles to empty. The app shows about how many gallons the tank will take and what that costs, then logs the fill from a receipt photo."],
        gauge: ["yours", "For your customers", "Made to sit next to eFlexGauge", "They can add the eFlexGauge reading from before and after a fill. With both, the app measures that station's real E85."],
        costs: ["yours", "For your customers", "What E85 really costs", "Each fill shows its own mpg and cost per mile, so E85 and gas sit side by side."],
      },
    },
    css: `:root { --bg: #f4f4f4; --surface: #ffffff; --sunken: #ececec; --ink: #111111; --muted: #5c5c5c; --line: #dcdcdc; --accent: #e04a00; --accent-ink: #ffffff; --accent-text: #c23f00; --highlight: #ffe6d9;
        --go: #000000; --go-ink: #ffffff; --go-edge: #000000; --readout: #000000; --readout-ink: #ffffff; --brand: #ff5500; --promo-bg: #000000;
        --display: Oswald, "Arial Narrow", sans-serif; --body: "Public Sans", "Segoe UI", sans-serif; }
      h1, h2, .btn.primary { text-transform: uppercase; letter-spacing: .02em; }
      .brandbar { background: #000000; margin: calc(-1 * max(14px, env(safe-area-inset-top, 0px))) -16px 0; padding: 12px 16px; border: 0; } .brandbar span { color: #d0d0d0; }
      .brandbar img { height: 14px; } .signin .brandmark img, .brandmark img { height: 22px; }`,
  },
  afd: {
    lookOnly: true, title: "Advanced Fuel Dynamics", site: "https://www.advancedfueldynamics.com",
    logo: "https://www.advancedfueldynamics.com/cdn/shop/files/logo_1024x1024.png?v=1613534490",
    scheme: "light", screens: ["welcome", "pump", "history", "about"],
    fonts: "family=Lato:wght@400;700;900&family=Roboto:wght@700;800",
    partner: { ...base("Advanced Fuel Dynamics", "Advanced Fuel Dynamics"), id: "afd", storageKey: "afd",
      contact: { phone: "866-902-3835", website: "https://www.advancedfueldynamics.com" },
      promo: { items: [{ name: "ProFlex DXI flex fuel system", url: "https://www.advancedfueldynamics.com", models: ["grc"] }, { name: "AFD E-Sense fuel content sensor", url: "https://www.advancedfueldynamics.com", models: ["grc"] }] } },
    css: `:root { --bg: #ffffff; --surface: #ffffff; --sunken: #f1f3ee; --ink: #333333; --muted: #666666; --line: #e1e4dc; --accent: #3f8a1c; --accent-ink: #ffffff; --accent-text: #3a7d1a; --highlight: #e6f4d9;
        --go: #3f8a1c; --go-ink: #ffffff; --go-edge: #35751a; --readout: #1c2118; --readout-ink: #ffffff; --brand: #84c44c; --promo-bg: #84c44c;
        --display: Roboto, "Segoe UI", sans-serif; --body: Lato, "Segoe UI", sans-serif; }
      .btn { border-radius: 25px; }
      body.signin { background: #ffffff; } body.signin #app { color: #333333; }
      body.signin .soft, body.signin #app > p { color: #666666 !important; } body.signin .powered { color: #666666; } body.signin .brandmark b { color: #333333; }
      body.signin .card { border: 1px solid #e1e4dc; } body.signin .fine { color: #666666; }
      .tabs .promo a { color: #14240a; font-weight: 700; } .promo .sep { background: #14240a; }
      .preview-ribbon, .preview-ribbon a { color: #14240a !important; }
      .brandbar img { height: 40px; } .signin .brandmark img, .brandmark img { height: 76px; }`,
  },
  m034: {
    lookOnly: true, title: "034Motorsport", site: "https://www.034motorsport.com",
    logo: "https://www.034motorsport.com/media/fishpig/webp/logo/stores/1/034motorsport_logo_medium.webp",
    scheme: "light", screens: ["welcome", "pump", "history", "about"],
    fonts: "family=Open+Sans:wght@400;600;700",
    partner: { ...base("034Motorsport", "034Motorsport"), id: "m034", storageKey: "m034",
      contact: { website: "https://www.034motorsport.com", info: "contact@034motorsport.com" },
      promo: { items: [{ name: "Dynamic+ flex fuel tuning", url: "https://www.034motorsport.com", models: ["grc"] }, { name: "034Motorsport performance parts", url: "https://www.034motorsport.com", models: ["grc"] }] } },
    css: `:root { --bg: #ffffff; --surface: #ffffff; --sunken: #f0f0f0; --ink: #333333; --muted: #5f5f5f; --line: #dddddd; --accent: #000000; --accent-ink: #fff200; --accent-text: #006bb4; --highlight: #fff9a6;
        --go: #000000; --go-ink: #fff200; --go-edge: #000000; --readout: #000000; --readout-ink: #fff200; --brand: #fff200; --promo-bg: #fff200;
        --display: "Open Sans", "Segoe UI", sans-serif; --body: "Open Sans", "Segoe UI", sans-serif; }
      .brandbar { background: #000000; margin: calc(-1 * max(14px, env(safe-area-inset-top, 0px))) -16px 0; padding: 8px 16px; border: 0; } .brandbar span { color: #d0d0d0; }
      .tabs .promo a { color: #000000; font-weight: 600; } .promo .sep { background: #000000; }
      .preview-ribbon, .preview-ribbon a { color: #000000 !important; }
      .brandbar img { height: 30px; } .signin .brandmark img, .brandmark img { height: 46px; }`,
  },
  zzp: {
    lookOnly: true, title: "ZZPerformance", site: "https://zzperformance.com",
    logo: "https://zzperformance.com/cdn/shop/files/zzp-sh-PIRUL.png?v=1676559426&width=400",
    scheme: "light", screens: ["welcome", "pump", "history", "about"],
    fonts: "family=Francois+One&family=Open+Sans:wght@400;600;700",
    partner: { ...base("ZZPerformance", "ZZPerformance"), id: "zzp", storageKey: "zzp",
      contact: { website: "https://zzperformance.com", info: "customerservice@zzperformance.com" },
      promo: { items: [{ name: "ZZP flex fuel kits", url: "https://zzperformance.com", models: ["grc"] }, { name: "ZZP intercoolers and downpipes", url: "https://zzperformance.com", models: ["grc"] }] } },
    css: `:root { --bg: #f5f5f5; --surface: #ffffff; --sunken: #ebebeb; --ink: #000000; --muted: #555555; --line: #dcdcdc; --accent: #000000; --accent-ink: #ffffff; --accent-text: #000000; --highlight: #e4e4e4;
        --go: #000000; --go-ink: #ffffff; --go-edge: #000000; --readout: #111111; --readout-ink: #ffffff; --brand: #000000; --promo-bg: #000000;
        --display: "Francois One", "Arial Narrow", sans-serif; --body: "Open Sans", "Segoe UI", sans-serif; }
      h1, h2, .btn.primary { text-transform: uppercase; letter-spacing: .02em; font-weight: 400; }
      .brandbar { background: #000000; margin: calc(-1 * max(14px, env(safe-area-inset-top, 0px))) -16px 0; padding: 12px 16px; border: 0; } .brandbar span { color: #d0d0d0; }
      .preview-ribbon { background: #333333 !important; }
      .brandbar img { height: 16px; } .signin .brandmark img, .brandmark img { height: 24px; }`,
  },
  // Read Dec 7, 2026, after Alex Forte' asked about price: look-only, the Focus ST and Mazdaspeed 3 and 6 aren't in the
  // app yet. The look is the site's dark header (#101010) and green (#058f33); its logo file is only 225 x 59.
  graveyard: {
    // Its Gravedigger kit fits the Focus ST and Mazdaspeed 3 and 6, so its demo runs on those cars (demos/cars.js).
    cars: true, title: "Graveyard Performance", site: "https://www.graveyardperformance.com",
    logo: "https://www.graveyardperformance.com/cdn/shop/files/logo_gray.png?v=1745580418",
    scheme: "dark", screens: ["welcome", "pump", "history", "about"],
    fonts: "family=Roboto:wght@400;500;700",
    partner: { ...base("Graveyard Performance", "Graveyard Performance"), id: "graveyard", storageKey: "graveyard",
      models: [{ id: "focusst", name: "Focus ST" }, { id: "ms3", name: "Mazdaspeed 3" }, { id: "ms6", name: "Mazdaspeed 6" }],
      contact: { phone: "801-769-6929", website: "https://www.graveyardperformance.com", info: "sales@graveyardperformance.com" },
      promo: { items: [{ name: "Gravedigger Focus ST & Mazdaspeed ethanol content sensor kit", url: "https://www.graveyardperformance.com/products/gravedigger-focus-st-ethanol-content-sensor-kit", models: ["focusst", "ms3", "ms6"] },
        { name: "Focus ST parts", url: "https://www.graveyardperformance.com/collections/focus-st", models: ["focusst"] },
        { name: "Mazdaspeed 3/6 parts", url: "https://www.graveyardperformance.com/collections/mazdaspeed-3-6", models: ["ms3", "ms6"] },
        { name: "Gravedigger parts", url: "https://www.graveyardperformance.com/collections/gravedigger", models: ["focusst", "ms3", "ms6"] },
        { name: "Fueling upgrades", url: "https://www.graveyardperformance.com/collections/fueling", models: ["focusst", "ms3", "ms6"] }] } },
    css: `:root { --bg: #101010; --surface: #1a1a1a; --sunken: #242424; --ink: #f2f2f2; --muted: #a8a8a8; --line: #2e2e2e; --dash: #3d3d3d; --accent: #058f33; --accent-ink: #ffffff; --accent-text: #34c063; --highlight: #0f2a17;
        --go: #058f33; --go-ink: #ffffff; --go-edge: #058f33; --readout: #000000; --readout-ink: #ffffff; --readout-text: #f2f2f2; --brand: #058f33; --promo-bg: #000000;
        --good: #63cf96; --good-bg: #15301f; --warn: #f2a66c; --warn-bg: #382315; --danger: #ff7088; --danger-bg: #3c1520; --low: #8fb3ff; --high: #ff8a8a;
        --display: Roboto, "Segoe UI", Arial, sans-serif; --body: Roboto, "Segoe UI", Arial, sans-serif; color-scheme: dark; }
      h1, h2, .btn.primary { text-transform: uppercase; letter-spacing: .04em; font-weight: 700; }
      .dark, .readout { border: 1px solid #2e2e2e; }
      .brandbar img { height: 26px; } .signin .brandmark img, .brandmark img { height: 46px; }`,
  },
  // Not a company: a sample in the app's own look, for the companies that don't have a demo of their own yet.
  // "Your Shop", its logo (demo/sample/logo.png, drawn here, not fetched), sale, products and phone number are
  // placeholders that show where a company's own would go. The support request reaches Jason.
  sample: {
    generic: true, title: "Your Shop", site: "https://fuel.shadyacres.my", logo: "logo.png",
    scheme: "light",
    fonts: "family=Barlow:wght@400;500;600;700&family=Saira+Condensed:wght@500;600;700",
    partner: { ...base("Your Shop", "a flex fuel shop"), id: "sample", storageKey: "sample",
      concept: "A sample by Shady Acres Ventures LLC. \"Your Shop\" and its logo, products and phone number stand in for a flex fuel shop's own.",
      tagline: "Exactly how much E85 to pump for your flex fuel kit and tune, a fill log that learns your station's real E85, and service reminders for your car.",
      contact: { phone: "555-555-0100", phoneNote: "Your shop's number goes here", support: "jason.a.church@shadyacres.my", website: "https://fuel.shadyacres.my" },
      promo: { sale: { title: "Your sale", detail: "Your current offer shows here first", url: "https://fuel.shadyacres.my" },
        items: [{ name: "Your flex fuel kit", url: "https://fuel.shadyacres.my", models: ["grc", "gr86"] }, { name: "Your tunes", url: "https://fuel.shadyacres.my", models: ["grc", "gr86"] }, { name: "Your parts that fit their car", url: "https://fuel.shadyacres.my", models: ["grc", "gr86"] }] } },
    slides: { captions: { sale: ["limit", "For Your Shop", "Your sale and your parts at every fill", "A slim bar shows your current sale, then products that fit their car. One tap opens your store."] } },
    css: `:root { --brand: #f0c000; --promo-bg: #14181b; }
      .preview-ribbon, .preview-ribbon a { color: #1d1700 !important; } .promo .tag { color: #1d1700; }
      .brandbar img { height: 30px; } .signin .brandmark img, .brandmark img { height: 60px; }`,
  },
};
