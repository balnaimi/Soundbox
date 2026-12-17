# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Added the story behind Soundbox to the README and the bilingual website.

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
