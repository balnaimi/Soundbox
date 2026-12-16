# Soundbox

[![CI](https://github.com/balnaimi/Soundbox/actions/workflows/ci.yml/badge.svg)](https://github.com/balnaimi/Soundbox/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/balnaimi/Soundbox)](https://github.com/balnaimi/Soundbox/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-c9f560.svg)](LICENSE)
[![Website](https://img.shields.io/badge/website-balnaimi.github.io%2FSoundbox-c9f560.svg)](https://balnaimi.github.io/Soundbox/)

A desktop audio player for Linux that treats folders as first-class citizens.

Soundbox scans a music folder, plays every track in one queue, and lets you copy
tracks into **Like**, **Dislike**, and as many named **Collections** as you need.
Copies keep their original folder structure, and existing unrelated files are
never overwritten.

![Soundbox library in light mode](docs/assets/screenshots/library-light.webp)

## Why Soundbox

- **Like and Dislike still work the way they should.** Rating a track copies it
  into the matching folder automatically. Un-rating removes only the copy
  Soundbox made.
- **Collections, without limits.** Add a destination folder, give it a name, and
  copy the playing track, selected rows, or a whole batch into it. This is the
  new way to split one library across five — or fifty — categories.
- **Folder structure preserved.** Every copy mirrors the subfolders under your
  library, so albums, artists, and projects stay together on a USB stick or
  drive.
- **Your originals are protected.** Conflicts are reported instead of
  overwritten. Moving an original to the trash requires a byte-for-byte verified
  copy first.
- **Made for large libraries.** Rescans only measure changed files, the list
  loads as you scroll, and search is tolerant of Arabic spelling variants.
- **Offline-first.** No account, no cloud, no telemetry. Files stay on your
  machine.

More than a player, Soundbox includes an equalizer, playback speed, a spectrum
visualizer, an up-next queue, resume, duplicate detection, M3U export, JSON
backups, a diagnostics log, and media-key / MPRIS support.

## Screenshots

| Light | Dark |
| --- | --- |
| ![Library in light mode](docs/assets/screenshots/library-light.webp) | ![Library in dark mode](docs/assets/screenshots/library-dark.webp) |

| Collections | Copy a track |
| --- | --- |
| ![Collections page](docs/assets/screenshots/collections-dark.webp) | ![Copy to collection dialog](docs/assets/screenshots/send-dialog-light.webp) |

| Visualizer | Arabic interface |
| --- | --- |
| ![Full-screen visualizer](docs/assets/screenshots/visualizer-dark.webp) | ![Arabic interface](docs/assets/screenshots/library-ar.webp) |

## Install

Download the latest `soundbox-<version>-x86_64.AppImage` from the
[Releases](https://github.com/balnaimi/Soundbox/releases) page (or from the
[website](https://balnaimi.github.io/Soundbox/)), then:

```bash
chmod +x soundbox-*.AppImage
./soundbox-*.AppImage
```

No installer is needed. Every release also publishes a `SHA256SUMS` file so the
download can be verified.

Some distributions need the FUSE 2 library (often packaged as `libfuse2`) to
launch AppImage files. If it is not installed, run the file with
`--appimage-extract-and-run` or install that package first.

## Using Collections

1. Open **Collections** and choose **New collection**.
2. Pick a destination folder and give it a short name.
3. While a track is playing, use **Copy to** in the player dock, or select rows
   in the library and choose **Copy to…**.
4. Each collection card shows how many tracks have been sent and keeps a copy
   history. Its folder stays in your control; removing a collection does not
   touch the files.

Collections are independent of Like and Dislike. A track can be liked, disliked,
and copied to any number of collections.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / pause |
| `←` / `→` | Seek back / forward 5 seconds |
| `N` / `P` | Next / previous track |
| `L` / `D` | Like / dislike the current track |
| `S` | Copy the current track to a collection |
| `Esc` | Close the open dialog or overlay |

## What changed in this rewrite

This repository is a fresh 1.0.0 rewrite of the original
[Soundbox](https://git.majlis7.net/debe/soundbox) with a new interface, a new
transparent icon, an English-first experience, Arabic in its own locale file,
and the new multi-folder Collections feature.

Highlights:

- New visual identity and a transparent SVG/PNG icon set.
- New React interface: library rail, track list with selection, player dock,
  collections, drawers, dialogs, toasts, and a full-screen visualizer.
- Multi-destination Collections with copy history and conflict protection.
- English is the default language; Arabic switches the whole interface to RTL.
- English and Arabic are the only languages in the app, with all copy stored in
  locale files.
- Rebuilt GitHub Pages site with an English default and an Arabic toggle.
- GitHub Actions for tests and release AppImage builds.

## Localization

The app is English by default. Every interface string lives in one of two JSON
files:

- `src/shared/locales/en.json`
- `src/shared/locales/ar.json`

The main process and the renderer both read those files. Arabic copy lives only
in the Arabic locale files; it is not embedded in source code or comments.

The website has the same layout:

- `docs/assets/i18n/en.json`
- `docs/assets/i18n/ar.json`

Language switches update `lang` and `dir` on the document, the page title, meta
descriptions, and every translated label.

## Development

Requirements: Node.js 22.12 or newer and npm.

```bash
npm install
npm run dev          # Electron app in development
npm test             # unit tests
npm run typecheck    # main + renderer TypeScript checks
npm run build        # electron-vite production build
npm run icons        # regenerate every PNG icon from build/icon.svg
npm run dist         # build the Linux AppImage into release/
```

### Project layout

```text
src/main/           Electron main process: IPC, scanning, copying, storage
src/preload/        contextBridge API exposed to the renderer
src/renderer/       React renderer
src/shared/         Shared TypeScript types and locale JSON
tests/              Vitest unit tests
docs/               GitHub Pages site and screenshots
build/              Icon source and generated icon files
scripts/            Icon and release helpers
```

The app stores its data in Electron's user-data folder (on Linux usually
`~/.config/soundbox`): `settings.json`, `liked.json`, `disliked.json`,
`collections.json`, `collection-copies.json`, `folders.json`, `metadata.json`,
and `logs/soundbox.log`.

### Release process

Releases are automated. Update the version, move the changelog entry from
`Unreleased`, commit, push a `v<version>` tag, and GitHub Actions builds the
AppImage and attaches it (plus `SHA256SUMS`) to the release. The release body is
generated from that version's `CHANGELOG.md` section.

## Credits

Soundbox began as a project by [debe](https://git.majlis7.net/debe/soundbox).
This rewrite keeps the original MIT license and builds on the original
playback and library-handling code.

The interface uses [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk),
[Inter](https://fonts.google.com/specimen/Inter), and
[Alexandria](https://fonts.google.com/specimen/Alexandria), all under the SIL
Open Font License.

## Contact

Questions, bugs, and feature requests:

- GitHub: [balnaimi](https://github.com/balnaimi)
- Email: [bghub@balnaimi.com](mailto:bghub@balnaimi.com)
- Issues: [github.com/balnaimi/Soundbox/issues](https://github.com/balnaimi/Soundbox/issues)

## License

[MIT](LICENSE)
