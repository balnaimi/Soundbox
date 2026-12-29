# Soundbox

[![CI](https://github.com/balnaimi/Soundbox/actions/workflows/ci.yml/badge.svg)](https://github.com/balnaimi/Soundbox/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/balnaimi/Soundbox)](https://github.com/balnaimi/Soundbox/releases)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-c9f560.svg)](LICENSE)
[![Website](https://img.shields.io/badge/website-balnaimi.github.io%2FSoundbox-c9f560.svg)](https://balnaimi.github.io/Soundbox/)

A desktop audio player for Linux that treats folders as first-class citizens.

**Desktop only.** Soundbox runs as a Linux desktop AppImage; there is no mobile,
tablet, or browser-based version.

**A personal project.** I built Soundbox for myself while learning to build
software. It is not a general-purpose product: it fits my own needs, not
everyone else's, and I cannot design for needs I do not know. I shared it in
case someone else wants something similar or wants to learn from it.

Soundbox scans a music folder, reads embedded tags and cover art, plays every
track in one queue, and lets you copy tracks into **Like**, **Dislike**, and as
many named **Collections** as you need. Copies keep their original folder
structure, and existing unrelated files are never overwritten.

![Soundbox library in light mode](docs/assets/screenshots/library-light.webp)

## Why I built Soundbox

I have a library of more than 1,000 audio files spread across folders. What I
always wanted was simple: keep the files I love together, in a collection of my
own.

But every time something caught my ear, it turned into a small ritual: pause,
check the filename, hunt through folders, find the file, copy it, put it in the
right place, then go back to listening. I had stopped feeling like a listener; I
had become a warehouse keeper.

The problem was never the listening. It was the collecting. And the bigger the
library grew, the bigger that chore became.

I looked for a tool that would let me do this while listening: hear a file,
love it, send it to the folder I want. Maybe it exists; I just couldn't find it.

So I built Soundbox.

It lets me enjoy my library and file away what I love without leaving the
moment. I made it for myself while learning to build software. It fits my own
needs, not everyone else's—I cannot design for needs I do not know—and I
shared it in case someone else wants something similar or wants to learn from
it.

*— balnaimi*

**Hear it. Love it. File it.**

<details dir="rtl" lang="ar">
<summary>اقرأ القصة بالعربية</summary>

لديّ مكتبة صوتية تضم أكثر من ألف ملف، موزعة على مجلدات كثيرة. وكانت لديّ رغبة
بسيطة: أن أجمع بعض الملفات التي تعجبني في مجلد خاص بي.

المشكلة أن الطريقة التي كنت أتبعها لم تكن عملية. كنت أشغّل مشغّل الصوت
وأستمع، وإذا أعجبني ملف أوقفت التشغيل، وقرأت اسمه، وذهبت إلى المجلد، وبحثت عنه
حتى وجدته، ونسخته، ووضعته في المكان الذي أريده، ثم عدت إلى الاستماع. أي أن كل
مرة كانت: استماع، ثم رحلة بحث ونسخ، ثم عودة إلى الاستماع. بدأت أشعر بأنني لم
أعد مستمعًا… بل أصبحت أمين مستودع.

المشكلة لم تكن في الاستماع، بل في التجميع. وكلما كبرت المكتبة، كبر معها هذا
التعب.

فبحثت في الإنترنت عن برنامج يمنحني هذه البساطة: أن أستمع، ثم أضيف الملف الذي
يعجبني إلى المجلد الذي أريده بضغطة زر. ربما يوجد حل مثل هذا، لكنني لم أجده.

فقلت: حسنًا، سأصنعه بنفسي. ومن هنا جاء Soundbox.

هو برنامج أستمع فيه إلى مكتبتي، فإذا أعجبني ملف أضفته إلى المكان الذي أريده
دون أن أخرج من جو الاستماع. صنعته لنفسي وأنا أتعلّم كيف أبني البرامج. بُني على
احتياجاتي أنا، لا على احتياجات الجميع؛ فلا أعرف احتياجاتهم حتى أصمّم لها.
وشاركته لعلّ أحدًا يريد شيئًا مشابهًا أو يريد أن يتعلّم منه.

— balnaimi

**Soundbox: اسمع، أعجبك، ضعه في مكانه.**

</details>

## What it does

- **Like and Dislike still work the way they should.** Rating a track copies it
  into the matching folder automatically. Un-rating removes only the copy
  Soundbox made.
- **Collections, without limits.** Add a destination folder, give it a name, and
  copy the playing track, selected rows, or a whole batch into one — or several —
  collections at once. A brief Undo in the toast removes newly added copies if
  you change your mind. This is the new way to split one library across five —
  or fifty — categories.
- **Folder structure preserved.** Every copy mirrors the subfolders under your
  library, so albums, artists, and projects stay together on a USB stick or
  drive.
- **Reads tags and cover art.** Embedded title, artist, album, genre, year and
  cover art are cached and shown in the library, player, queue, and copy dialog.
  Search and sorting understand the tags.
- **A guide built in.** Open **Guide** in the sidebar, or press `F1` or `?`, for
  an offline walkthrough of the library, playback, ratings, collections,
  backups, and keyboard shortcuts.
- **Updates from inside the app.** Soundbox checks GitHub when it starts. A dot
  on Settings marks a newer release; the update card downloads the AppImage
  with progress and a Cancel button, verifies its SHA-256 checksum, and offers
  to show the downloaded file.
- **Your originals are protected.** Conflicts are reported instead of
  overwritten. Moving an original to the trash requires a byte-for-byte verified
  copy first.
- **Made for large libraries.** Rescans only re-read files that changed, cached
  tags and covers avoid extra work, and search is tolerant of Arabic spelling
  variants.
- **Offline-first.** No account, no cloud, no telemetry. Only update checks and
  downloads use the network; everything else, including playback and copies,
  works on your machine.

More than a player, Soundbox includes an equalizer, playback speed, a spectrum
visualizer, an up-next queue, resume, duplicate detection, M3U export, JSON
backups, in-app update checks and downloads, a diagnostics log, and media-key /
MPRIS support.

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

Once running, Soundbox checks GitHub for updates when it starts. The **Updates**
card in Settings can download a newer AppImage inside the app.

No installer is needed. Every release also publishes a `SHA256SUMS` file so the
download can be verified.

Some distributions need the FUSE 2 library (often packaged as `libfuse2`) to
launch AppImage files. If it is not installed, run the file with
`--appimage-extract-and-run` or install that package first.

## Using Collections

1. Open **Collections** and choose **New collection**.
2. Pick a destination folder and give it a short name.
3. While a track is playing, use **Copy to** in the player dock, or select rows
   in the library and choose **Copy to…**. Choose one or more collections in the
   dialog.
4. The toast after a copy offers **Undo** for a few seconds. Undo removes only
   the files that action added, and leaves anything that changed since.
5. Each collection card shows how many tracks have been sent and keeps a copy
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
| `F1` or `?` | Open the user guide |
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

The main process and the renderer both read those files. In the app, Arabic
copy lives only in the Arabic locale files; it is not embedded in source code
or comments.

The website has the same layout:

- `docs/assets/i18n/en.json`
- `docs/assets/i18n/ar.json`

Language switches update `lang` and `dir` on the document, the page title, meta
descriptions, and every translated label.

## Development

Requirements: Node.js 26 or newer and npm.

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
`covers/` (cached album art), and `logs/soundbox.log`.

### Release process

Releases are automated. Update the version, move the changelog entry from
`Unreleased`, commit, push a `v<version>` tag, and GitHub Actions builds the
AppImage and attaches it (plus `SHA256SUMS`) to the release. The release body is
generated from that version's `CHANGELOG.md` section.

## Credits

Soundbox began as a project by [debe](https://git.majlis7.net/debe/soundbox).
This rewrite builds on the original playback and library-handling code. The
original MIT notice is retained in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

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

Soundbox is licensed under [GPL-3.0-or-later](LICENSE); see [NOTICE](NOTICE)
for the program notice. The original Soundbox code and earlier releases were
MIT-licensed; their notice is retained in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
