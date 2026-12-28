# Releasing ImgSea

The package version controls the app version and the version in installer filenames. The build workflow runs when a `v*` tag is pushed.

## Current release: v0.0.3

Commit the release changes, then push the tag:

```bash
git tag v0.0.3
git push origin v0.0.3
```

GitHub Actions builds the installers and attaches them to the Release.

## Next patch releases: v0.0.4, v0.0.5, ...

Start from a clean working tree and run:

```bash
npm version patch
git push origin HEAD --follow-tags
```

`npm version patch` increments the current package version (for example, `0.0.3` to `0.0.4`), updates `package.json` and `package-lock.json`, and creates the matching commit and `v` tag. The push triggers the installer workflow.

## Update the website's update manifest

After the Release is built, update the hosted `latest.json` using [`latest.json.example`](latest.json.example) as a template:

1. Set `version`, `tag`, `releasePage`, and the download URLs to the new Release. The version and tag must match the release, for example `0.0.4` and `v0.0.4`.
2. Keep the platform filenames in sync with the uploaded release assets. The updater manifest points to the Windows installer, matching macOS DMG (`arm64` / `x64`), and Linux AppImage. The portable ZIP and other archives remain downloadable directly from the Release.
3. Copy the SHA-256 values from `SHA256SUMS.txt` attached to the Release into each selected asset's `sha256` field.
4. Publish the updated file to the configured update website at `/updates/imgsea/latest.json` (and refresh its fallback copy if managed separately).

The app fetches this manifest to show update information; it does not download or install updates automatically. Replace the example owner/repository with the real GitHub repository before publishing.


## The 6 release files (v0.0.3 onward)

| # | System | File |
|---|---|---|
| 1 | Windows 64-bit installer | `ImgSea-Windows-x64-Setup-vX.Y.Z.exe` |
| 2 | Windows 64-bit portable (unzip and run, no install) | `ImgSea-Windows-x64-Portable-vX.Y.Z.zip` |
| 3 | macOS Apple silicon | `ImgSea-macOS-arm64-vX.Y.Z.dmg` |
| 4 | macOS Intel | `ImgSea-macOS-x64-vX.Y.Z.dmg` |
| 5 | Linux 64-bit AppImage | `ImgSea-Linux-x86_64-vX.Y.Z.AppImage` |
| 6 | Linux 64-bit archive | `ImgSea-Linux-x64-vX.Y.Z.tar.gz` |

There is no 32-bit (x86) build: the image and chat engines the app runs are 64-bit only, so a 32-bit app could not use them. The in-app updater downloads file 1, 3/4 or 5 for the computer it runs on. The workflow also uploads `SHA256SUMS.txt`.
