# GR Fuel Log

E85 blend math at the pump, a fill log that learns your E85, and community numbers from GR Corolla owners.
Live at https://fuel.shadyacres.my.

## What's here

| Path | What it is |
| --- | --- |
| `index.html`, `app.css`, `app.js` | The app: plain HTML, CSS and JavaScript, no build step |
| `calc.js` | Blend math, history and receipt text parsing (shared by the app and tests) |
| `service.js` | Cars and service schedules by model year, from Toyota's maintenance guides, and where each reminder stands (shared by the app and tests) |
| `config.js` | Public settings: Supabase URL, publishable key, Turnstile site key. No secrets. |
| `sw.js`, `manifest.webmanifest`, `icons/` | Install-to-home-screen and offline support |
| `supabase/functions/` | Server functions: `read-receipt` (Claude Haiku 5.5), `notify` (Fastmail warnings), `learn` (the model) |
| `limitplus1/` | LIMIT+1 Flex Fuel: a branded partner version of the app (its settings in `partner.js`, theme in `partner.css`) |
| `v49/` | GR Fuel Log 49's `app.js`, `calc.js`, `app.css` and `service.js`, kept as they were apart from version 51's date fix. The partner versions, the LIMIT+1 preview and the demos run these, so the version 50 changes never reach them. Don't edit |
| `next/` | Where version 50 was tested. It now forwards to the app and clears its own offline copy |
| `test/` | Tests for the math, the service schedules, the learning model, the UI and the LIMIT+1 version |
| `demo/` | The locked demos themselves, one folder per company, written by `node demos/build.js`: the app in that company's look on sample data, with no sign-in and nothing saved. Don't edit by hand |
| `demos/` | Mock-ups of the app in other flex fuel kit companies' looks, for approval before any locked demo is built: each company's look read from its website (`brands.js`) and a script that renders the real app with it on sample data (`shots.js`). `build.js` writes the locked demos into `demo/`, each with a copy of the company's logo. A company whose kits fit cars other than Toyotas gets `cars.js` (its cars and their makers' schedules, added without touching `v49/`) |
| `video/` | Scripts that record the how-to video and the LIMIT+1 sales video from the real app on sample data: `record.js`, `sales-record.js`, the frame they play in (`stage.html`), storyboard stills (`shots.js`, `sales-shots.js`) and the sales video's mock-ups of extras that aren't built (`mocks.js`) |

The database (tables, access rules, sign-up gate, admin functions) lives in the Supabase project `gr-fuel-log`
and its migration history.

### One pump or two

Setup asks "Do you mix E85 and gas at the pump?" (`settings.pumps`).

- **No, one pump**: for cars that adapt on their own, like OE flex fuel. A single
  Fill screen replaces Pump and Log: miles to empty, odometer, one pump stop (E85, or gas or another fuel that day),
  and an estimate of the gallons and cost to expect. Ethanol readings are optional; with both, the app still measures
  the station's E85. History shows each fill's own mpg and cost per mile, worked out once the next fill is in.
  For the odd day away from the usual station: a receipt photo replaces the station the app filled in (one the owner
  picked stays), "At Shell · Main St?" offers the station the phone is at (any station on file within 150 m, switching
  to gas when it has no E85), and "Add a second pump" logs a fill that mixes E85 and gas.
- **Yes, two pumps**: the pump plan, which works out how much E85 and gas to pump to hit a target blend.

New owners pick one; nothing is chosen for them (a partner version starts on its own `defaultPumps`). Owners from
before the question existed have no setting and keep two pumps.

## What's new in version 50

Version 50 went live on Dec 7, 2026, after testing at `/next/`. Members stay signed in, and anything saved on the
phone at `/next/` carries over (the app still names those notes `next-*`).

1. **The pump plan with no account.** "Try the pump plan" on the front page (or the `#try` link) runs the plan with
   the season's E85, or a strength typed in. The tune limit, gas and prices stay on the phone, and nothing is sent
   anywhere. Signing in adds saving and the learning.
2. **A safer limit check.** The likely range covers fuel left (±0.5 gal) and the sensor reading (±1.5 points), as
   well as the E85 strength. The plan trims the E85 until even the high end of the range stays under the tune's limit.
3. **When the target is out of reach,** it says the miles to empty at which a full fill gets there. **When the tank
   is too rich,** it says how far to burn it down.
4. **Partial, dollar and gas-only plans.** Fill to full, a set number of gallons, or a dollar amount, and "No E85
   here" for gas only. Dollar amounts show next to each pump, from members' latest prices at your stations or prices
   typed in.
5. **The pump screen.** Big type in pump order (E85 first, then gas), with the cost of each. The screen stays on while
   it's open, on phones that allow it.
6. **Offline.** The phone keeps a copy of what the app last loaded, so the plan opens with the car and stations even
   with no signal. Fills saved with no signal wait on the phone ("Waiting to upload" in History) and upload when the
   signal is back. Each fill carries its own id, so one is never saved twice.
7. **Clearer setup.** "When you fill up, do you mix E85 and gas?" comes first, and setup asks plainly whether to share
   fills with other owners.
8. **Your data.** Download fills and the service log as spreadsheet files (CSV), and delete the account
   (`supabase/migrations/20261207_delete_my_account.sql`; it only ever deletes the caller's own account).
9. **mpg after a partial fill.** History's mpg counts every gallon since the last fill to full. Version 49 divided the
   miles by the last fill's gallons only, so 400 miles on 3 + 9 gallons showed 22.2 mpg instead of 33.3. The community
   "Cost per mile by blend" table works mpg out the same way
   (`supabase/migrations/20261207_community_stats_fill_to_full_mpg.sql`).

## What's new in version 51

Version 51 went live on Dec 22, 2026. A receipt's "12" could be read as "02", which saved a December fill in February: at
the bottom of History, and never asked about on the pump screen.

1. **A fill gets the actual day.** A receipt never sets the date; it only checks it. A receipt from another recent day
   gets a "Use Dec 20" button. A date that can't be right (in the future, or over 27 days back) is ignored, and the note
   says so. A form left open since another day moves to today, unless the owner chose the date.
2. **A date that doesn't fit the odometer is asked about once:** more miles than a fill dated after it.
3. **The usual station keeps its place on the shared list** when its receipt names it another way ("EVANSVILLE COSTCO").

The first two are in the partner versions as well (`v49/app.js`).

## How the learning works

Each fill is a noisy measurement of the E85 strength at the station where it was pumped. The `learn` function
tracks every station's strength over time with a Kalman filter, spots blend switches within a fill or two,
and estimates each car's flex-sensor offset from how its readings compare with other owners' at the same
stations. Accuracy is measured honestly: each fill is predicted before its reading is used. See
`supabase/functions/learn/model.ts`.

## Station lists

Members pick stations from one shared list, named Brand · Street. Two public E85 lists fill it in, and each
station from either list shows up for every member:

- **U.S. DOE Alternative Fuels Data Center**, loaded Mondays by `supabase/functions/afdc` (`afdc-weekly`).
- **E85prices.com** (Renewable Fuels Association), used with RFA's permission. RFA allows the download once a week,
  Sundays between 11 PM and 4 AM Central. `supabase/functions/e85prices` runs Sundays at 11:30 PM Central
  (`e85prices-weekly`, scheduled at both 04:30 and 05:30 UTC Monday to cover daylight saving time). The function
  does nothing outside that window or a second time in the same week. It reads one page
  (`https://e85prices.com/e85map`) into `e85p_stations`, and `link_e85p()` ties each listing to a DOE or member
  station at the same place (within 300 m sharing the brand or street number, or within 3 km sharing both;
  a matching street number wins over a nearer listing) or adds it as a station of its own. A listing at the
  same brand, street number, city and state as a DOE station (even with its pin up to 200 km off) is that DOE
  station: it moves onto it, or is set aside if that station already has a listing. A listing is also set aside
  when a listed station of the same brand is within 300 m, or at the same street number within 3 km: these are
  repeats or pins copied from another station. Pins we found in the wrong state are listed in `e85p_suppressed`
  (by listing and coordinates, so a corrected listing comes back by itself). The parser repairs swapped
  coordinates and a missing minus sign, and skips listings outside the U.S. or with unusable coordinates. The
  weekly job runs at 04:30-08:30 UTC Mondays; the function only acts inside RFA's window, so the first slot in
  the window runs and later ones retry only if it failed. Their last E85 price shows only if it was reported in the last 3 months.
  Usernames on the site are never kept.
- **Pausing E85prices.com.** One switch hides their stations, prices and listings from members:
  `update public.app_config set e85p_enabled = false where id = 1;` plus `select cron.unschedule('e85prices-weekly');`
  to stop the download. The stored copy stays, so resuming is instant: set `e85p_enabled = true` and re-run the
  `cron.schedule('e85prices-weekly', ...)` from the `e85prices_resume` migration. To remove their data entirely,
  delete the `source = 'e85prices'` stations, clear `e85p_id`/`e85p` on the rest, and empty `e85p_stations`.

## Running the tests

```
node test/calc.test.mjs
node test/v49-calc.test.mjs
node test/v50.test.js
node test/v51.test.js
node test/lp1-dates.test.js
node --experimental-strip-types test/model.test.ts
node --experimental-strip-types test/afdc.test.ts
node --experimental-strip-types test/e85prices.test.ts
node test/ui.test.js
node test/service.test.mjs
node test/partner.test.js
node test/preview.test.js
node test/demo.test.js
node test/onepump.test.js
```

`calc.test.mjs` checks version 50's math, including that it gives version 49's mpg whenever every fill is to full;
`v49-calc.test.mjs` keeps checking the pinned copy in `v49/`. `v50.test.js` drives the new features in a browser with
`test/next-mock-supabase.js`. `onepump`, `partner` and `preview` load the app from a local server: run
`python3 -m http.server 4173` in this folder first.

## One-time setup (Supabase dashboard)

- Edge Functions → Secrets: `ANTHROPIC_API_KEY` and `FASTMAIL_APP_PASSWORD`.
- Authentication → SMTP: `smtp.fastmail.com`, port 465, sender `fuel@shadyacres.my`.
- Authentication → Email templates: show `{{ .Token }}` so emails carry the 6-digit code.
- Authentication → URL configuration: site URL `https://fuel.shadyacres.my`.
- Authentication → Attack protection: Cloudflare Turnstile secret key; put the site key in `config.js`.

## Backups

Every Sunday at 23:41 UTC the database runs the `backup` function. If members' data changed since the last
backup, it emails the admin (`app_config.admin_email`) a file named `gr-fuel-log-backup-YYYY-MM-DD.json.gz`:
gzipped JSON with one list per table (`users`, `profiles`, `fills`, `oil_changes`, `member_stations`,
`app_config`, `signup_log`, `alerts`, `devices`, `partners`, `partner_access`, `e85p_suppressed`,
`disposable_domains`). Each week the function asks the database for its list of tables (`backup_table_names()`):
a table it doesn't know yet goes in whole, under its own name, and the email names it, so a new table is never left
out. The tables it leaves out are rebuilt on their own (learned values, station lists, ZIP and state lists, receipt
read counts). Weeks with no changes send nothing. If a backup fails, the admin
gets a warning email instead.

To send one right now, run this in the Supabase SQL editor:

```sql
select net.http_post(
  url := 'https://szmxucbaomgcfkeqbuoc.supabase.co/functions/v1/backup',
  body := '{"force": true}'::jsonb,
  headers := jsonb_build_object('Content-Type', 'application/json',
    'x-fn-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'fn_secret')),
  timeout_milliseconds := 120000);
```

### Restoring

1. Unzip the attachment: `gunzip gr-fuel-log-backup-YYYY-MM-DD.json.gz`.
2. Recreate each account in `users` with the Supabase admin API (`auth.admin.createUser({ email, email_confirm: true })`).
   New accounts get new ids, so map each old `id` to the new one by email.
3. With that mapping, insert `profiles`, `fills` and `oil_changes` (rewrite `id` and `user_id`), then the
   `member_stations` rows (rewrite `created_by`, `std_by` and `local_named_by`), `partners`, then `partner_access`
   (rewrite `user_id`), using the service role. `e85p_suppressed` and `disposable_domains` go back as they are, and
   so does any table the backup email named as new.
4. Everything else rebuilds itself: map, DOE and E85prices.com stations reload on their own, and the `learn` function
   recomputes E85 strength, sensor offsets and fuel-left curves after the first fill is saved.

The file holds members' email addresses and fill history; keep it private.

## Partner versions

A partner version is a folder with its own `index.html`, `partner.js`, `partner.css`, icons, manifest and `sw.js`,
loading `app.js`, `calc.js`, `service.js` and `app.css` from `v49/` (GR Fuel Log 49) and the shared `config.js`. `partner.js` sets `window.PARTNER`: name, logo, the cars
offered, package presets, contact details, the promo bar and the how-to video linked from More (`howTo`). Every account must be approved for the partner in Admin
(`public.partner_access`); requests are emailed to the app's own address. Partners stay on version 49 until it's
agreed to move them: to move one, point its `index.html` and `sw.js` (and `limitplus1/preview/index.html`, and
`demos/build.js` for the demos) at the root files with the root's `?v=` number, and change its `sw.js` cache name.

`limitplus1/preview/` is a preview of LIMIT+1 Flex Fuel for videos and for showing LIMIT+1: the same app with no
sign-in and no database. `preview.js` stands in for supabase-js with sample data kept in the browser tab
(sessionStorage), so nothing is sent anywhere and nothing is saved. Its stations are a snapshot of the DOE's public
E85 list around Crystal Lake, IL; the community, the owner's fills and the prices are made up. Setting up a car
creates about ten weeks of fills for that car (one lands low after the station's winter blend switch) and an oil
change and tire rotation coming due. "Start over" or Sign out wipes it.

