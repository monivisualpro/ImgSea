# Universal update system: decision log, security report, owner checklist

Covers the website (admin panel + Cloudflare Worker + Firebase Hosting) and the ImgSea desktop app. Written after the audit of
`moni-visual-pro-v82` (the copy you uploaded) and ImgSea v1.0.1.

## 1. Audit findings (Phase 0)

| Question | Finding | Where |
|---|---|---|
| Why did a deploy have to be run every time? | The Firebase copy `/updates/<id>/latest.json` is a **static file written at build time** by `scripts/generate-update-manifests.ts` from Firestore. Hosting (Spark) cannot run code, so nothing changed until `npm run build` + `firebase deploy`. | `scripts/generate-update-manifests.ts`, `firebase.json` |
| Why is Cloudflare "Immediate"? | The Worker serves `/updates/<id>/latest.json` live from R2 (and Firestore) on every request. | `cloudflare-worker/src/updates.ts` `handlePublicManifestGet`, `index.ts` |
| How does Preview & Publish write? | Admin page writes the approved manifest to Firestore `updateManifests/<id>`, then calls the Worker `/api/updates/mirror` (R2). Hosting was only marked "pending deploy". | `src/lib/firestoreData.ts` `publishSoftwareReleaseToFirestore`, `src/admin/AdminUpdates.tsx` |
| Is page data baked at build time? | Update manifests: yes (static). Product pages read Firestore at runtime. | |
| Caching | Hosting: `max-age=60, must-revalidate` for `/updates/**`; Worker: per-IP rate limit on public manifest reads. | `firebase.json`, `index.ts` |
| Credentials | Worker secrets (`FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY`, signing secret); nothing secret in the repo or the app. | `wrangler.toml` (only public vars) |
| Does the app use both sources? | Before: **only one at a time**: Hosting first, the Worker only if Hosting failed. A stale-but-valid Hosting file hid new versions. | `electron/updates.cjs` (old `check`) |
| App download | Before: the button opened the browser; no in-app download. | `src/components/UpdateDetails.tsx` |

## 2. Decisions

**Phase 1 - Option A (Worker publishes to Hosting through the Hosting REST API).** Chosen because it needs no rebuild, no Blaze plan and
no Functions, reuses the service account already used for Firestore, and keeps Cloudflare as the first, authoritative write.
B (mirror only) leaves the same lag; C (runtime product pages) does not fix manifests; D needs Blaze.
- `/api/updates/mirror` writes R2 first, then clones the live Hosting version, replaces only `/updates/<id>/latest.json`, finalizes and releases (`cloudflare-worker/src/hostingPublish.ts`). Fully slug-driven, nothing software-specific.
- Partial failure: a Hosting error never undoes the Cloudflare copy; the admin page shows "Pending Hosting Deploy" plus the error and the existing **Retry sync** button repeats it. The previous live manifest stays in place until a new version is released.
- Delete: R2 object removed and Hosting gets a harmless **tombstone** (`version 0.0.0, withdrawn`), so installed apps polling a deleted manifest get "no update", never an error.
- Off by default (`HOSTING_PUBLISH = "false"`), so nothing changes until you do the owner steps below.
- Verify Live (existing button) fetches the Hosting file and compares version + softwareId; it stays the check that Hosting really serves the approved version.

**Phase 2 - dual source in the app.** Both addresses are asked in parallel; the **highest version wins** (never the first responder), a tie keeps the primary,
a failed source is ignored, both failing gives the normal "could not reach the update server" message. Same version with **different installer SHA-256** on the two sources sets `conflict` and removes the direct download (release page only). Never downgrades. A withdrawn software (`0.0.0`) never offers an update. Existing 12-hour throttle, timeouts and manifest schema are unchanged. The app does not poll GitHub.

**Phase 3 - in-app install** (`electron/updateInstaller.cjs`, main process only). Download to the system temp folder, SHA-256 required (from the approved manifest), re-hash right before start, host allow-list (GitHub release hosts, your site, your Worker), safe file name + extension per OS, one download at a time, cancel, progress. The installer address comes from the last update check held in the main process, not from the window. "Install and restart" is a click; it refuses while a picture is being made.
- **Windows:** starts the downloaded setup `.exe` (it asks to close the app itself), then the app quits gracefully.
- **macOS:** opens the `.dmg`; the person drags the app over the old one (builds are unsigned, so silent replacement is not possible).
- **Linux AppImage:** replaces the running AppImage atomically (`$APPIMAGE`) and relaunches it; if not run as an AppImage it launches the downloaded file.

## 3. Security report (Phase 4)

| Check | Result |
|---|---|
| Manifests publicly readable, not writable | Firestore `updateManifests`: `read: if true`, create/update/delete **admin only** with shape validation (`firestore.rules`). Hosting is public read only. R2 writes happen only inside the Worker. |
| Worker admin endpoints | `/api/updates/mirror`, `/unpublish`, `/check` call `requireUser` + `isAdmin` first (`index.ts`). Public manifest GET is rate-limited. |
| Add / delete / publish need an admin | Yes (rules + Worker). Manual approval cannot be skipped: only the admin page's Preview & Publish writes the approved manifest. |
| Secrets in code or Git | App repo (full history that could be fetched, 12 commits): **no private keys, tokens or API-key patterns found**. Website folder: only setup docs mention the words "private key"; no key material. Not a Git repo, so no history to scan. |
| Secrets in the app | None. The optional Hugging Face token is stored only in the user's local config, never in the repo or manifests. |
| Manifest contents | Version, notes, links, sizes, SHA-256 only. |
| New risk introduced | The Worker service account needs **Firebase Hosting Admin** to publish. Least-privilege advice below. |

Nothing exposed, so **no key rotation is required**. (If you ever pasted a service-account key or token into a chat, a file in Git or a screenshot, rotate it.)
Recommended: create a **separate** service account only for Hosting publishing and give the Worker that key as `HOSTING_SERVICE_ACCOUNT_*` (small code change) rather than widening the Firestore one; today the code reuses the existing account for simplicity.

## 4. Owner checklist (in this order)

1. Back up: copy the website folder and the app folder (or `git commit`).
2. Website: copy the changed files into your project (see the list in the delivery message), then
   `npm install` (no new packages) -> `npx tsc --noEmit` -> `npx vitest run`.
3. Google Cloud console -> IAM: give `firebase-adminsdk-fbsvc@monivisualpro.iam.gserviceaccount.com` the role **Firebase Hosting Admin**.
4. Run **one normal** `npm run build` + `firebase deploy --only hosting` (Hosting needs a first release to clone from).
5. In `cloudflare-worker/wrangler.toml` set `HOSTING_PUBLISH = "true"`, then `cd cloudflare-worker && npx wrangler deploy`.
6. Rebuild/deploy the website once more so the admin page has the new publish code.
7. Admin -> Software Updates -> ImgSea -> **Retry sync** (or publish a new version). The card should turn "Synced" for both; open `https://monivisualpro.web.app/updates/imgsea/latest.json` to confirm.
8. App: push the tag (`git tag v1.0.2 && git push origin v1.0.2`) so installers contain the new update logic. Old installs (v1.0.0 / v1.0.1 before this change) keep the old behaviour, so keep the Hosting copy current for them (step 7 does).

## 5. Rollback

- Worker: `HOSTING_PUBLISH = "false"` and `npx wrangler deploy` restores the old behaviour at once (R2 publishing is unchanged).
- Hosting: Firebase console -> Hosting -> Release history -> **Rollback** to any earlier release.
- Website code: restore your backup copy. App: reinstall the previous version; update logic is in `electron/updates.cjs` and `electron/updateInstaller.cjs`.

## 6. Test results

Run here: website `tsc` clean; website + Worker `vitest` all pass (includes 4 new tests with a faked Hosting API: clone, upload only the manifest, finalize, release; failure handling; disabled flag; unsafe id; tombstone). App: `tsc` clean; `tests/updates.test.cjs` (18 checks incl. stale Hosting copy, hash conflict, withdrawn software), `tests/updateinstaller.test.cjs` (6 checks: allow-list, checksum required, mismatch deleted, file changed after check, duplicate/cancel, per-OS install with a fake spawn), browser test for the new buttons.

**Not tested (cannot be from here):** the real Firebase Hosting REST calls (the exact request/response shape of `versions:clone` and `populateFiles` was written from the API documentation and is only tested against a fake), a real Worker deploy, a real installer run, macOS/Linux, a signed installer. First live publish may show an API message: send it to me and I will adjust.
