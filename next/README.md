# GR Fuel Log, next version

The next version of GR Fuel Log, built on the live app and kept apart from it while it's tested.

- **The live app is untouched.** Everything one folder up (`index.html`, `app.js`, `calc.js` and the rest) is exactly what members use at fuel.shadyacres.my. This folder has its own copies.
- **It lives on the `next` branch only.** GitHub Pages publishes `main`, so nothing here is on the site until it's merged. Once merged, it would open at fuel.shadyacres.my/next/ and the live app would stay the same.
- **Same accounts and data.** It signs in to the same Supabase project, so a member sees their own fills in both versions. It adds no new settings fields, so the live app reads everything it saves.
- **Its own space on the phone.** Its offline cache (`grfl-next-*`) and phone storage (`next-*`) never touch the live app's.

## What's new

1. **The pump plan with no account.** "Try the pump plan" on the front page (or the `#try` link) runs the plan with the season's E85, or a strength you type in. Your tune limit, gas and prices stay on the phone, and nothing is sent anywhere. Signing in adds saving and the learning.
2. **A safer limit check.** The likely range now covers fuel left (±0.5 gal) and the sensor reading (±1.5 points), as well as the E85 strength. The plan trims the E85 until even the high end of the range, as shown, stays under the tune's limit.
3. **When the target is out of reach,** it says the miles to empty at which a full fill gets there. **When the tank is too rich,** it says how far to burn it down.
4. **Partial, dollar and gas-only plans.** You can choose fill to full, a set number of gallons, or a dollar amount, and tick "No E85 here" for gas only. Dollar amounts show next to each pump, using members' latest prices at your stations, or prices you type in.
5. **The pump screen.** Big type in pump order (E85 first, then gas), with the cost of each. The screen stays on while it's open, on phones that allow it.
6. **Offline.**
   - The phone keeps a copy of what the app last loaded, so the plan opens with your car and stations even with no signal, or when the sign-in can't refresh.
   - Fills saved with no signal wait on the phone and show "Waiting to upload" in History. They upload when the signal is back.
   - Each fill carries its own id, so one is never saved twice.
7. **Clearer setup.**
   - "When you fill up, do you mix E85 and gas?" comes first, with nothing picked for a new owner.
   - Setup also asks plainly whether to share fills with other owners.
8. **Your data.** You can download your fills and service log as spreadsheet files (CSV), and delete your account.
9. **mpg after a partial fill.** History's mpg counts every gallon since the last fill to full, so a partial fill no longer makes it read low. The live app divides the miles by the last fill's gallons only: 400 miles on 3 + 9 gallons shows 22.2 mpg there and 33.3 here. When every fill is to full, both show the same numbers. The community "Cost per mile by blend" table works mpg out the same way since Dec 7 (`supabase/migrations/20261207_community_stats_fill_to_full_mpg.sql`); it's a database function, so both versions see it.

## Delete account

- **On since Dec 7, 2026.** The database function in `supabase/migrations/20261207_delete_my_account.sql` is applied. Members can call it, signed-out visitors can't, and it only ever deletes the caller's own account. The live app never calls it.

## Tests

```
node test/next-calc.test.mjs
node test/next.test.js
```

`next-calc` runs every check the live app's math passes, plus the new ones. `next.test.js` drives this version in a browser with `test/next-mock-supabase.js`. The live app's 10 tests (README one folder up) still cover the live app.
