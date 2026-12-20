# Releasing ImgSea

The package version controls the app version and the version in installer filenames. The build workflow runs when a `v*` tag is pushed.

## First release: v0.0.0

Commit the release changes, then push the tag:

```bash
git tag v0.0.0
git push origin v0.0.0
```

GitHub Actions builds the installers and attaches them to the Release.

## Next patch release: v1.0.1, v1.0.2, ...

Start from a clean working tree and run:

```bash
npm version patch
git push origin HEAD --follow-tags
```

`npm version patch` increments the current package version (for example, `0.0.0` to `0.0.1`), updates `package.json` and `package-lock.json`, and creates the matching commit and `v` tag. The push triggers the installer workflow.

The tag-triggered workflow builds three platform jobs and publishes one GitHub Release containing six main downloads: the Windows installer and portable ZIP, macOS DMGs for arm64 and x64, and the Linux AppImage and tar.gz. It also uploads `SHA256SUMS.txt`. The portable Windows executable is used to create the ZIP, then removed from the upload set; macOS ZIPs are likewise excluded. A manual workflow run only builds temporary Actions artifacts; it does not publish a Release. Those artifacts expire after 30 days.

## Update the website's update manifest

After the Release is built, update the hosted `latest.json` using [`latest.json.example`](latest.json.example) as a template:

1. Set `version`, `tag`, `releasePage`, and the download URLs to the new Release. The version and tag must match the release, for example `1.0.1` and `v1.0.1`.
2. Keep the platform filenames in sync with the uploaded release assets. The updater manifest points to the Windows installer, matching macOS DMG (`arm64` / `x64`), and Linux AppImage. The portable ZIP and other archives remain downloadable directly from the Release.
3. Copy the SHA-256 values from `SHA256SUMS.txt` attached to the Release into each selected asset's `sha256` field.
4. Publish the updated file to the configured update website at `/updates/imgsea/latest.json` (and refresh its fallback copy if managed separately).

The app fetches this manifest to show update information; it does not download or install updates automatically. Replace the example owner/repository with the real GitHub repository before publishing.
