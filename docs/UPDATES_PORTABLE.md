# Portable copies and updates
- Setup / AppImage copies update in the app as before (Setup .exe, .dmg, AppImage).
- A portable copy (unzipped Windows folder with no "Uninstall *.exe" next to it, or an extracted Linux tar.gz) is detected by `isPortableInstall` in electron/updates.cjs.
- It reads `platforms.<os>.portable.<arch>` from latest.json, shows "Download portable ZIP" (opens the browser), never auto-downloads and never runs the Setup. If no portable file is published it opens the release page.
- Website: rows marked "Extra download only" (Portable .zip, .tar.gz) are written to `portable`.

# Automatic updates (how it works)
- On start and then every hour while the app is open, the app checks latest.json (throttled to once an hour in the main process).
- If the update has a published SHA-256 (the release's SHA256SUMS.txt) it is downloaded quietly; when it is verified a card "Update ready - Install and restart" appears. Nothing is installed until you click.
- No checksum published, or a portable copy: no automatic download; the update window says why and offers the browser download.
