# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.4.4] - 2026-12-29

### Changed

- Corrected the project note on the website and README: Soundbox is a personal
  tool built for the author's own needs while learning, not a general-purpose
  product covering everyone's needs, and is shared for inspiration and learning.

## [1.4.3] - 2026-12-29

### Changed

- Clarified on the website and in the README that Soundbox is a personal project
  shared for personal use and learning.

## [1.4.2] - 2026-12-28

### Fixed

- Toast actions such as Undo are now readable in both themes. The action uses a
  high-contrast accent pill, and the check and close icons match the toast
  surface.
- Danger buttons, error toasts, and form errors now use a theme-aware
  foreground color instead of white text on a light danger surface.
- Light-theme secondary text and input placeholders are darker so they stay
  readable on rails, tracks, selected rows, and dialogs.

## [1.4.1] - 2026-12-26

### Changed

- Made the desktop-only scope explicit. The app no longer carries a mobile
  viewport meta tag or phone/tablet layout breakpoints, and the site now labels
  the Linux x64 AppImage as desktop-only.

## [1.4.0] - 2026-12-25

### Added

- Automatic update checks when Soundbox starts, with a dot on Settings while a
  newer stable release is available.
- In-app update downloads with progress and cancellation. The AppImage is
  verified against the release's SHA-256 checksum, made executable, and can be
  shown in the file manager or downloaded again.

### Changed

- The update card now downloads inside the app instead of opening the browser;
  Release notes still opens the GitHub release page.
- Settings and the built-in guide now describe automatic update checks and
  verified downloads.

## [1.3.0] - 2026-12-25

### Added

- A built-in bilingual user guide, available from the sidebar, Settings → About,
  and with F1 or ?. It covers library scanning, playback, ratings, collections
  and undo, search, duplicates, backups, shortcuts, and troubleshooting.

## [1.2.1] - 2026-12-23

### Changed

- Soundbox is now licensed under GPL-3.0-or-later. The original Soundbox
  project's MIT notice is preserved in `THIRD_PARTY_NOTICES.md`, and older
  releases remain MIT-licensed.

## [1.2.0] - 2026-12-18

### Added

- Undo after a send: when new files are added to one or more collections, the
  toast offers an Undo action. It removes only those freshly added copies and
  their history rows; files that changed or were overwritten in the meantime
  are left alone. The undo token is kept in memory for a short time.

## [1.1.0] - 2026-12-18

### Added

- Embedded metadata: title, artist, album, genre and year are read once, cached,
  and shown in the library, player dock, queue, send dialog and visualizer.
  Search and sorting now understand these tags.
- Embedded cover art: the front cover is extracted into a content-addressed
  cache and served safely to the interface. Files without artwork keep the
  generated covers.
- Multi-collection sending: choose one or more collections in the copy dialog
  and send the playing track, selected rows or a batch to all of them in one
  action.
- An Artist sort option in the library; untagged tracks sort after tagged ones.

### Changed

- The player dock and library rows prefer embedded titles and show artist and
  album as their secondary line. MPRIS now reports the embedded title and artist.
- Rescanning reuses cached metadata and covers, and metadata entries written by
  the previous version are refreshed once.

## [1.0.1] - 2026-12-18

### Changed

- Added the story behind Soundbox to the README and the bilingual website.
- Refreshed dependencies and development tooling to the latest stable releases:
  Electron 45.8.2, React 19.3.1, Vite 8.4.4, electron-vite 6.0.0, TypeScript
  7.1.2, Vitest 5.1.2, music-metadata 13.6.1, i18next 27.2.15, and
  react-i18next 18.0.3.
- Updated the supporting toolchain as well: `@testing-library/jest-dom` 8.0.0,
  `@vitejs/plugin-react` 6.3.1, `@vitest/coverage-v8` 5.1.2, `lucide-react`
  1.94.0, `jsdom` 31.3.0, and `@types/node` 26.6.12.
- Build and test configuration files are now ESM `.mts` files, ready for Vite's
  native config loader.
- Development now targets Node.js 26 LTS.

## [1.0.0] - 2026-12-17

### Added

- **Collections**: named destination folders above and beyond Like and Dislike.
  Add any number of folders in **Collections**, then copy the current track,
  selected rows, or a batch of tracks into one. Every copy keeps the source's
  subfolder structure, and a per-collection history records what was sent.
- Collection folder editing, removal, a per-collection copy history, and
  protection against overwriting unrelated files.
- A fully redesigned interface with a navigation rail, library selection,
  floating player dock, copy-target dialogs, queue drawer, toasts, and a new
  full-screen visualizer.
- New transparent icon set, generated from a single SVG source.
- English-first interface with a complete Arabic (RTL) translation. All copy
  lives in `src/shared/locales/en.json` and `src/shared/locales/ar.json`.
- New bilingual GitHub Pages site, English by default with an Arabic toggle.
- New tests for collection validation and copying, ratings, folder identity,
  library scanning, localization parity, the site dictionaries, and the IPC
  contract.
- GitHub Actions workflows for tests and AppImage release builds.

### Changed

- The default language is now English. Arabic is one click away in the
  navigation rail and in Settings.
- The visual identity, colour system, typography, iconography, and layout are
  new.
- Folder-identity rebinding now also covers collection folders and copy
  history.
- Backup, diagnostic, and file-dialog labels follow the selected language.
- The documentation, source code, comments, file names, and package metadata
  are written in English.

### Fixed

- Un-rating a track removes only the copy Soundbox itself made.
- Copying into a destination with a name collision reports a conflict instead
  of overwriting an unrelated file.
- A moved or renamed destination folder is re-pointed in settings, rated lists,
  collections, and copy history.
- Scanning excludes all configured destination folders.

## Versioning policy

- **Major** (`X.0.0`) — breaking changes to storage, behaviour, or the IPC API.
- **Minor** (`0.X.0`) — new features and notable improvements.
- **Patch** (`0.0.X`) — bug fixes, small UI tweaks, and documentation.
