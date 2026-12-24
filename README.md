# Shuwaikh Leasing Plan

Floor plan of the 14 ground-floor shops and the single-tenant basement in Shuwaikh Industrial. Each space shows whether it is free, has interest or is leased, with its rent (KD per month) and the tenant or prospect. Summary tiles show leased spaces, contract rent, interest and free spaces. Part of meshari.app.

- Live: https://leasing.meshari.app
- Files: `index.html` (the app), `meshari-auth.js` (shared sign-in for all meshari.app apps, v1.2.2, unchanged copy) and `vendor/supabase-js-2.120.0.js` (the Supabase library that the sign-in file loads). Keep them together: the `vendor` folder sits beside `meshari-auth.js`.
- No code comes from an outside server: the Supabase library is this app's own file since 25 Dec 2026 (it used to be loaded from jsDelivr). Where it came from and how it was checked: `vendor/README.md`. Only the fonts still come from Google Fonts.
- Icons: `apple-touch-icon.png` (iPhone Home Screen), `icon-192.png` / `icon-512.png` / `icon-maskable-512.png` + `manifest.webmanifest` (Android, installed app), `icon.svg` (browser tab).
- Data lives only in Supabase (project "Meshari Applications", table `leasing_records`, kind `units`, one row per space `G01`–`G14`, `B01`: label, status, name, rent, area, notes, updated), protected by row level security: only the owner's account, on a signed-in device, can read or write it. The publishable key in the code is meant to be public. The plan drawing itself (unit shapes, stairs, courtyard) is fixed in the code.
- A new device asks for email and password once; after that it opens without a password. Devices and sign-out are in Settings.
- No service worker. Changes from other devices arrive live (Supabase Realtime) and the whole plan is re-read when the app comes back to the screen after 30 seconds away. The browser keeps only the sign-in and the last floor and filter shown.
