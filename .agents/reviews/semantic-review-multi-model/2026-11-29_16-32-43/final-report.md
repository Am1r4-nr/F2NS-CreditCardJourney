# Final consolidated issues report — browser-local accounts, credit score history, CCRIS PDF import, phone shell and PWA (The commit range 248d315..HEAD on branch main (git diff 248d315 HEAD). The working tree is clean, so review these committed changes, not uncommitted ones. They add: accounts, Google sign-in (simulated), profile and settings pages (src/pages/Account.tsx, src/pages/Settings.tsx, src/lib/account.ts, src/components/auth.tsx, GoogleButton.tsx); credit score tracking (src/components/CreditScore.tsx, src/lib/score.ts); CCRIS summary and PDF upload (src/components/CcrisReport.tsx, CcrisUpload.tsx, src/lib/ccris.ts, ccrisPdf.ts); the phone layout and tab bar (src/components/mobile.tsx, src/App.tsx, src/index.css); and the PWA files (public/sw.js, public/manifest.webmanifest, src/main.tsx). Look for real bugs, security or privacy problems (accounts are browser-only localStorage by design), accessibility problems, and anything that would break on a phone.)

Issues are sorted from highest to lowest combined importance/confidence.

---

## 1. Score trend and chart mix readings from different bureaus

**Severity: High** · *(cluster: credit score sources — see also #13)*

- **User impact:** A user who checks CTOS once and RAM Credit next is told their score went "Down 40 since your last check", in red, and the chart draws a line between the two. The number is meaningless because the scales differ, and the same page tells the user not to make that comparison.
- **Issue:** `src/lib/score.ts` stores a `source` on every entry (`SCORE_SOURCES`: CTOS, RAM Credit, Other), but `CreditScore` (`src/components/CreditScore.tsx`) passes the unfiltered `state.scores` into `scoreTrend`, `sortedScores`, `chartPoints` and `chartRange`, so the trend is just the two newest entries by date whatever bureau they came from. The logic checks in `scripts/check-logic.ts` only use `source: 'CTOS'` entries, so nothing catches it.
- **Recommendation:** Partition history by source: compute the trend and chart within one selected source, or at minimum suppress the change figure and break the chart line when consecutive readings come from different sources. Add a check with interleaved sources asserting that no cross-bureau delta or line segment is produced.

## 2. Google ID token is accepted as identity without any verification

**Severity: High**

- **User impact:** With `VITE_GOOGLE_CLIENT_ID` set, the app shows what looks like a genuine Google sign-in button but performs no real authentication. Anyone able to hand the callback a crafted token can sign in as, or create, an account with someone else's name and email and reach that account's CCRIS facilities and score history.
- **Issue:** `decodeToken` in `src/components/GoogleButton.tsx` base64-decodes the JWT payload and passes `name` and `email` straight to `signInWithGoogle` in `src/lib/account.ts`. There is no signature, `aud`, `iss`, expiry or nonce check; the only hard requirement is that `email` is present, and an absent `email_verified` claim passes because the test is `p.email_verified === false`. `signInWithGoogle` then selects any existing local account with that email.
- **Recommendation:** Keep the simulated mode as the only shipped path. Add a build-time guard (or a prominent in-UI warning) so enabling the client id cannot silently turn the simulation into an apparent real sign-in, and do not treat the flow as authentication until a server verifies the credential and its claims.

## 3. PDF parser merges two facilities into one row

**Severity: High** · *(cluster: CCRIS PDF parsing — see also #4, #21)*

- **User impact:** Uploading a report whose facility headings appear before their amounts produces a facility that does not exist: one lender's name, that heading's type, and a different facility's limit and balance. The user is asked to check each number, but a fabricated facility is not something they can check against their report.
- **Issue:** `parseCcrisLines` in `src/lib/ccrisPdf.ts` only starts a new block when a type keyword is seen *and* the current block already has figures (`if (startsFacility && (!cur || hasFigures(cur)))`). Headings that arrive back-to-back are appended to the open block, so the first set of figures in the document claims all of them. Input `Credit Card / Lender: Bank A / Hire Purchase / Lender: Bank B / Approved Amount RM 45,000.00 / Outstanding Balance RM 31,200.00` yields one card facility for Bank A carrying the hire purchase amounts. A report with a facility-type index at the front collapses the same way.
- **Recommendation:** Start a new block on every type keyword regardless of whether the current block has figures, and discard figure-less blocks at the end. Add a parser check where a heading precedes its figures.

## 4. PDF parser silently drops facilities when a label and its amount land on different rows

**Severity: High** · *(cluster: CCRIS PDF parsing — see also #3, #21)*

- **User impact:** A facility is missing from the imported draft with no warning, so the summary understates total debt and the debt-to-income finding built on top of it. If all facilities are lost the UI says so; losing one of three is invisible.
- **Issue:** `itemsToLines` in `src/lib/ccrisPdf.ts` buckets text items by `Math.round(it.transform[5] / 3) * 3`, so two items on the same visual row (e.g. y=700.5 and y=699.4) can fall into different buckets. The amount regexes (`OUT_RE` and siblings) use `[^\d\n]{0,25}` and never cross a newline, so the split facility yields no amounts and is dropped by `if (outstanding === null && limit === null) continue`.
- **Recommendation:** Cluster rows by the gap between consecutive y values instead of snapping to a fixed 3-unit grid, or let the amount regexes look at the following line. Add a parser check where a label and its amount sit on separate rows.

## 5. A missing instalment is imported as RM 0 per month

**Severity: High** · *(cluster: CCRIS import accuracy — see also #31)*

- **User impact:** When the parser misses an instalment label, the facility is imported with a monthly payment of zero, which passes validation and needs no attention from the user. It lowers the debt-to-income percentage the summary leads with and can remove the "a new card may be harder to get" finding, in a flow built around checking every number.
- **Issue:** `src/components/CcrisUpload.tsx` fills draft rows with `limit: fmt(d.limit)` and `outstanding: fmt(d.outstanding)` (null becomes `''`, which fails validation and forces the user to fill it) but `monthly: fmt(d.monthly ?? 0)`, which turns a miss into a valid `'0'`. `monthly` feeds `totalMonthly` and `debtToIncome` in `src/lib/ccris.ts`.
- **Recommendation:** Leave `monthly` blank when the parser found nothing, exactly like `limit` and `outstanding`, so the user has to supply it before the row can be saved.

## 6. Password hashing changes algorithm with the page's security context

**Severity: High**

- **User impact:** An account created while the dev build is served to a phone over LAN http cannot log in from https or localhost; the user is told "The email or password is not right" with no way to recover. Those accounts also store a password hash that is reversible by brute force in milliseconds, and users reuse passwords.
- **Issue:** `hashPassword` in `src/lib/account.ts` uses SHA-256 when `globalThis.crypto?.subtle` exists and falls back to a 32-bit DJB2 loop (`weak-<h>`) otherwise. `crypto.subtle` is absent on insecure origins while `crypto.getRandomValues` used by `newSalt` is not, so sign-up succeeds over http and stores the weak value. Nothing records which scheme produced the stored hash, and `logIn` compares strings.
- **Recommendation:** Refuse to create an account when `crypto.subtle` is unavailable and say why, or store the scheme in the account record and re-hash on the next successful login. Note the single-round SHA-256 as a prototype trade-off to replace with a real password KDF when a server exists.

## 7. Marking a facility settled also erases its late-payment history

**Severity: High** · *(cluster: settled facility handling — see also #12)*

- **User impact:** Pressing "Mark settled" removes a facility's arrears from the summary along with its balance, so adverse repayment history that a real CCRIS report still carries disappears. A report containing only that facility can show "No open facilities" with no late-payment warning at all.
- **Issue:** `summariseCcris` in `src/lib/ccris.ts` derives a single `open` subset and uses it for balances, monthly repayments, utilisation, total late months and accounts-with-arrears alike. The logic check codifies late months "across open facilities" (`scripts/check-logic.ts`) and the browser UAT only asserts that settling lowers debt.
- **Recommendation:** Keep debt and monthly-payment totals open-only, but compute repayment-history findings over every facility whose report still carries those months. Update both the logic check and the UAT to assert that arrears warnings survive settlement while balances do not.

## 8. Signing in from the apply flow does not return to the homepage

**Severity: Medium**

- **User impact:** The requested behaviour is that login and sign-up land the user on the homepage. That happens from the account route, but a user who signs up or logs in at the apply gate is dropped straight into the application wizard instead, so the same action produces two different destinations.
- **Issue:** `src/pages/Account.tsx` redirects to Home after authentication, while the gate in `src/pages/Apply.tsx` passes an `onDone` callback that calls `beginApplication()`.
- **Recommendation:** Route every successful authentication to Home, including the Apply gate. If returning into the wizard is wanted as a deliberate exception, state it in the docs and cover it with a UAT step so it is not read as a regression.

## 9. The phone home page has no focus target for the skip link or route changes

**Severity: Medium** · *(cluster: phone layout — see also #19, #20)*

- **User impact:** On the first page every phone user lands on, "Skip to content" does nothing and returning Home never moves focus to the new heading, so keyboard and screen-reader users are left where they were with no announcement of the page change.
- **Issue:** `src/App.tsx` moves focus with `document.getElementById('page-title')?.focus()` on route change, and its skip-link handler targets the same id while always calling `preventDefault()` on the `#main` anchor. `MobileHome` in `src/components/mobile.tsx` renders its heading as `id="mh-title"` instead.
- **Recommendation:** Give the mobile heading the shared `page-title` id, and have the skip handler fall back to focusing a `tabindex="-1"` `<main>` before preventing the default anchor navigation. Add a phone skip-link regression to the UAT.

## 10. The service worker stores error responses as the offline shell

**Severity: Medium** · *(cluster: service worker caching — see also #14, #15, #29)*

- **User impact:** If a navigation lands on a 500, a 404 or a maintenance page, that page becomes the app shell served on every offline start until a successful navigation replaces it, so the installed app looks permanently broken.
- **Issue:** In `public/sw.js`, the `req.mode === 'navigate'` branch clones and `put`s the response at `/` with no status check, while the asset branch below it correctly guards with `if (res.ok)`.
- **Recommendation:** Apply the same `res.ok` check before caching a navigation response, and add a UAT step that serves an error status and confirms the cached shell is unchanged.

## 11. The desktop journey stepper still renders on phone routes

**Severity: Medium** · *(cluster: phone layout — see also #9)*

- **User impact:** Ready, Compare, Cost and Apply show the full desktop journey timeline above the new phone sheet, so the redesigned phone screens are topped by chrome meant for a wide viewport and duplicate what the bottom tabs already convey.
- **Issue:** `src/App.tsx` picks `MobileHeader` and `MobileHome` through `isMobile`, but renders `Stepper` from `showStepper` alone. The phone UAT step in `scripts/uat/run.mjs` claims the desktop timeline is absent while only checking the Guide button and the `html.mobile` class.
- **Recommendation:** Gate `Stepper` with `!isMobile`, or substitute a compact phone progress component. Extend the UAT assertion to check that the stepper element is not present on a phone journey route.

## 12. Imported CCRIS facilities are always marked open

**Severity: Medium** · *(cluster: settled facility handling — see also #7)*

- **User impact:** A report that includes settled accounts imports them as live debt, inflating total balances, monthly repayments and the debt-to-income finding until the user notices and marks each one settled by hand.
- **Issue:** `toAccount` in `src/components/CcrisUpload.tsx` hard-codes `settled: false`, and `parseCcrisLines` in `src/lib/ccrisPdf.ts` has no notion of a closed or settled facility, so the information is never extracted even when the PDF carries it.
- **Recommendation:** Detect settled/closed markers in the parser and carry the flag into the draft row with a visible, editable control, so the user confirms rather than corrects the default.

## 13. One 300–850 range is enforced for every score source

**Severity: Medium** · *(cluster: credit score sources — see also #1)*

- **User impact:** A user entering a score from a bureau on another scale is rejected with "A score is between 300 and 850. Please check your report.", which tells them their own report is wrong and leaves them unable to record the reading.
- **Issue:** `validateScore` in `src/lib/score.ts` hard-codes the CTOS 300–850 bounds for all of `SCORE_SOURCES`, including `Other`.
- **Recommendation:** Make the valid range a property of the source, and for `Other` either widen the bounds or let the user state the scale; word the error in terms of the selected source.

## 14. The PDF reader's code is unavailable on first use offline

**Severity: Medium** · *(cluster: service worker caching — see also #10, #15)*

- **User impact:** A user who installs the app, opens it offline and picks a local CCRIS PDF gets the generic "unreadable file" message telling them to download the report from eCCRIS again, even though the file is fine and only the reader could not load.
- **Issue:** `public/sw.js` precaches only `/` and `/manifest.webmanifest` at install, while `src/lib/ccrisPdf.ts` pulls pdf.js and its worker through dynamic `import()` on first use.
- **Recommendation:** Precache the build's asset manifest, or at least the pdf.js chunk and worker; failing that, detect a chunk-load failure and state that the first PDF read needs a connection. Add a PWA UAT step that parses a PDF offline from a fresh service-worker install.

## 15. A new service worker claims open tabs and deletes the cache they depend on

**Severity: Medium** · *(cluster: service worker caching — see also #10, #14)*

- **User impact:** After a deploy, a tab still running the previous build loses any chunk it has not yet loaded. The CCRIS upload is the clearest case: opening it fetches pdf.js from a server that no longer has that file, and the user sees the "download the report again" error.
- **Issue:** `public/sw.js` calls `skipWaiting()` and then, in `activate`, deletes every other cache before `clients.claim()`, so the new worker takes over existing clients and removes the assets those pages were loaded from.
- **Recommendation:** Drop `clients.claim()`, or keep it and prompt the user to reload on `controllerchange` instead of swapping the cache underneath a live page.

## 16. Every PDF failure except a wrong password is reported as an unreadable file

**Severity: Medium** · *(cluster: CCRIS PDF parsing — see also #14)*

- **User impact:** A failure to load the PDF library (offline, blocked chunk, extension interference) tells the user to download their report from eCCRIS again, sending them off to redo work that was never the problem.
- **Issue:** `readPdfLines` in `src/lib/ccrisPdf.ts` distinguishes only `PasswordException` from everything else and maps the rest to `unreadable`. The `%PDF-` magic-byte check ahead of the dynamic import already shows the pattern of giving a specific cause its own message.
- **Recommendation:** Give the `import('pdfjs-dist')` failure its own error kind and message ("the PDF reader could not load — check your connection and try again"), separate from a file the parser genuinely cannot read.

## 17. Signing in has no session boundary

**Severity: Medium** · *(cluster: localStorage persistence — see also #18, #23)*

- **User impact:** On a shared phone or computer, closing the browser and reopening the app resumes the previous user's session with no re-authentication, exposing their CCRIS facilities, lender names, arrears counts and score history. The only mitigation is the advice to log out.
- **Issue:** The signed-in `account` is part of the persisted journey state written to the shared `kaf-first-card-v1` key by `src/state/store.tsx`, so hydration restores the session along with the data.
- **Recommendation:** Keep the session marker out of the persisted journey blob — store it separately with an expiry, or require re-authentication on load before the per-account data is hydrated.

## 18. The stored account is not validated when state is hydrated

**Severity: Medium** · *(cluster: localStorage persistence — see also #17, #23)*

- **User impact:** A corrupt or older-format stored account leaves the user with a blank page and no route back except clearing browser storage.
- **Issue:** `hydrate` in `src/state/store.tsx` filters `scores`, `ccris` and `compare.selected` element by element, then spreads `...parsed` through untouched, so `account` is trusted. `src/pages/Settings.tsx` (`account.name.trim()[0]`), `ProfileOverview` and `MobileHome` all assume `name` is a string and throw during render.
- **Recommendation:** Validate `account` with the same shape check applied to `scores` and `ccris`, falling back to `null` (signed out) when it does not match. Add a hydrate check for a malformed `account` value.

## 19. The walkthrough panel completely covers the compare bar on phones

**Severity: Medium** · *(cluster: phone layout — see also #9, #20)*

- **User impact:** With the walkthrough open on a phone, the compare bar — the "Compare (2/3)" list and the button that opens the comparison table — is entirely hidden behind the guide panel, so a selected comparison cannot be opened.
- **Issue:** On desktop the compare bar moves to `bottom-60` while the walkthrough is open, specifically to clear the guide panel. `html.mobile .compare-bar { bottom: 6rem !important }` in `src/index.css` overrides that unconditionally onto the same 6rem offset the guide panel occupies, and the guide panel's `z-40` beats the compare bar's `z-30`. Measured at 375×800, the guide occupies y 350–704 and the compare bar y 502–704.
- **Recommendation:** Give the mobile rule the same two-state offset as the Tailwind classes it overrides (raise it while the guide is open). While there, reconsider the compare bar's 202px height on a phone, which with the 68px tab bar takes a third of the screen.

## 20. Profile sections open below the fold on a phone

**Severity: Medium** · *(cluster: phone layout — see also #19)*

- **User impact:** Tapping "Credit score" or "CCRIS summary" on the profile page changes nothing the user can see, so the buttons read as dead. Screen-reader users get no announcement either.
- **Issue:** At 375px the `src/pages/Settings.tsx` layout stacks and the left nav (avatar, Overview, two dropdowns with up to five children each, five settings rows, Log out) measures 744px tall, so the content panel starts at y=744 in an 800px viewport while `scrollY` stays at 0 and focus stays on the nav button.
- **Recommendation:** Move focus to the selected panel's heading on selection (which also provides the announcement), or scroll the panel into view. Add the `account` route to the 375px horizontal-overflow sweep in the UAT, which still lists only ten routes.

## 21. The parser has only been validated against invented fixtures

**Severity: Medium** · *(cluster: CCRIS PDF parsing — see also #3, #4)*

- **User impact:** A real eCCRIS export may produce no facilities at all, or attach plausible-looking amounts to the wrong facility, while the UI presents the result as a draft that just needs checking.
- **Issue:** The only fixtures are the synthetic PDFs from `scripts/uat/make-fixtures.mjs`, whose layout is described as a guess in `docs/UAT.md`, and `docs/CCRIS-integration.md` itself says the upload should be validated against a real redacted report before shipping.
- **Recommendation:** Validate plain and password-protected redacted real exports across current layouts. Until that is done, label the upload feature itself as experimental rather than labelling only the extracted rows as a draft.

## 22. PDF parsing has no size or page budget on phones

**Severity: Medium**

- **User impact:** Selecting a very large or malformed PDF can freeze or kill the browser tab on a phone before any error message is shown, losing whatever the user had entered.
- **Issue:** `src/components/CcrisUpload.tsx` reads the whole selected file via `file.arrayBuffer()`, and `readPdfLines` in `src/lib/ccrisPdf.ts` walks every page and retains every extracted line with no caps.
- **Recommendation:** Reject oversized files before `arrayBuffer()`, cap the page count and the total extracted text, and give each limit a specific recovery message.

## 23. Journey saves fail silently when storage is unavailable

**Severity: Medium** · *(cluster: localStorage persistence — see also #17, #18)*

- **User impact:** The auth screen promises that answers are saved as you go. When the quota is full or storage is blocked (private browsing, locked-down iOS settings), nothing is saved and nothing is said, so the user loses the work they were told was safe.
- **Issue:** `saveUserData` in `src/lib/account.ts` catches and discards storage errors on the grounds that in-memory state still works, while the sign-up path in the same file surfaces the same failure properly ("We could not save your account on this device…").
- **Recommendation:** Propagate the failure and show a persistent warning that changes are not being saved on this device, matching the sign-up path's wording.

## 24. The sign-up/login switch claims to be a tablist

**Severity: Low**

- **User impact:** Screen-reader users are told they are on tabs that control nothing, arrow keys do not move between them, and the profile dropdown toggles reference ids that do not exist while collapsed.
- **Issue:** `src/components/auth.tsx` renders a `div role="tablist"` with two `role="tab"` buttons and `aria-selected`, but there is no `role="tabpanel"`, no `aria-controls` and no arrow-key handling. In `src/pages/Settings.tsx`, both dropdown toggles set `aria-controls` to `settings-menu` / `activity-menu`, which are only rendered while expanded.
- **Recommendation:** Use two plain buttons with `aria-pressed` (or a radio group) for the sign-up/login choice, and either render the menu containers permanently or drop the dangling `aria-controls`.

## 25. Imported draft rows fire validation alerts on mount

**Severity: Low**

- **User impact:** As soon as an import finishes, a screen reader announces one alert per field the parser missed — four or more at once — before the user has typed anything, burying the rest of the panel's content.
- **Issue:** Every included draft row in `src/components/CcrisUpload.tsx` is validated immediately on mount and renders its errors with `role="alert"`.
- **Recommendation:** Render the initial messages with `role="status"`, or withhold the alert role until the field has been touched.

## 26. The phone palette is applied after the first paint

**Severity: Low** · *(cluster: phone layout — see also #28)*

- **User impact:** On a handset the app flashes the desktop cyan palette, and content sits under the tab bar for a frame, before the orange phone theme and bottom padding take effect.
- **Issue:** `src/App.tsx` toggles the `html.mobile` class in a passive effect, and `src/index.css` hangs both the palette override and the 6.5rem bottom padding off that class.
- **Recommendation:** Set the class before paint (inline script in `index.html` or a layout effect), or key the mobile styles off the same media query in CSS so no JavaScript is involved.

## 27. The whole app state is serialised twice on every keystroke

**Severity: Low** · *(cluster: localStorage persistence — see also #23)*

- **User impact:** Typing in the apply wizard or the CCRIS facility form feels sluggish on a mid-range phone, which is the device class this change targets.
- **Issue:** `src/state/store.tsx` writes the full state to the shared `kaf-first-card-v1` key on every state change and, while signed in, writes the same state again to `kaf-user-data-v1:<email>`, both synchronously.
- **Recommendation:** Debounce both writes (or coalesce them into one keyed write) so a burst of keystrokes produces a single serialisation.

## 28. Large text does not scale the phone tab bar

**Severity: Low** · *(cluster: phone layout — see also #26)*

- **User impact:** A user who turns on large text gets bigger headings and body copy, but the bottom tab labels stay at their smallest size, so the navigation remains hard to read for exactly the users who enabled the setting.
- **Issue:** The `largeText` effect in `src/state/store.tsx` scales the `html` font-size, which rem-based type follows, but the tab bar in `src/components/mobile.tsx` uses `text-xs` labels inside fixed `h-16` chrome.
- **Recommendation:** Size the tab bar labels and container in rem so they follow the root font-size, and check tap targets at the largest setting.

## 29. Cache writes are not wrapped in waitUntil

**Severity: Low** · *(cluster: service worker caching — see also #10)*

- **User impact:** Occasionally the offline shell or a revalidated asset is never actually stored, so the installed app serves stale content or fails offline with no visible cause.
- **Issue:** Both branches of the `fetch` handler in `public/sw.js` call `caches.open(CACHE).then((c) => c.put(...))` without `e.waitUntil(...)`, so the browser may terminate the worker after the response is returned but before the write completes.
- **Recommendation:** Wrap each cache write in `e.waitUntil()`.

## 30. The manifest locks the installed app to portrait

**Severity: Low**

- **User impact:** Users who mount their phone in a holder, type in landscape, or rely on landscape for readability cannot rotate the installed app at all.
- **Issue:** `public/manifest.webmanifest` sets `"orientation": "portrait"`.
- **Recommendation:** Remove the `orientation` lock unless a specific screen genuinely breaks in landscape, in which case fix that screen instead.

## 31. A CCRIS import never updates the pending-application count

**Severity: Low** · *(cluster: CCRIS import accuracy — see also #5)*

- **User impact:** After importing a report that lists recent credit applications, the summary still reports zero pending applications, so the "chasing credit" finding never appears even when the report supports it.
- **Issue:** `ccrisApplications` in the state (`src/state/types.ts`) drives that finding in `src/lib/ccris.ts`, but neither `parseCcrisLines` in `src/lib/ccrisPdf.ts` nor the save path in `src/components/CcrisUpload.tsx` touches it.
- **Recommendation:** Extract the application-count section during parsing and include it in the reviewable draft, or prompt the user for it as part of the import step so the finding is based on something.
