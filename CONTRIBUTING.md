# Contributing

Thanks for taking the time to help Soundbox.

## Getting set up

Requirements: Node.js 26 or newer and npm.

```bash
npm install
npm run dev
```

Before opening a pull request, run:

```bash
npm run typecheck
npm test
npm run build
```

## Guidelines

- Keep source, comments, documentation, and package metadata in English.
- Put user-facing copy in `src/shared/locales/en.json` and
  `src/shared/locales/ar.json`; keep both files in sync. Do not hard-code UI
  strings in components.
- Keep website copy in `docs/assets/i18n/en.json` and
  `docs/assets/i18n/ar.json`.
- Add or update tests for behaviour changes. The existing suite is a good map
  of what must keep working.
- Do not commit generated output (`out/`, `release/`, `node_modules/`,
  screenshots not intended for the site, or local caches).
- For icon changes, edit `build/icon.svg`, then run `npm run icons`.  Do not
  hand-edit the generated PNGs.

## UI changes

The renderer is React + TypeScript and uses plain CSS in
`src/renderer/src/styles/`. The interface must work in both left-to-right and
right-to-left layouts, in light and dark themes, and at the minimum window
size.

If you add a screenshot for the website, add it to
`docs/assets/screenshots/`, use it from `docs/index.html`, and include
translated alt text in both site dictionaries.

## Releases

The version lives in `package.json`. Releases are tag-driven:

1. Update `package.json` and `CHANGELOG.md`.
2. Commit and push the change.
3. Push a tag named `v<version>` (for example `v1.0.1`).
4. The **Release** workflow builds the AppImage, generates `SHA256SUMS`, and
   attaches both to the GitHub release. Release notes are generated from the
   matching section of `CHANGELOG.md`.

## Licensing

Soundbox is licensed under GPL-3.0-or-later. By contributing, you agree that
your contribution may be distributed under those terms.

## Questions

Open an issue or email [bghub@balnaimi.com](mailto:bghub@balnaimi.com).
