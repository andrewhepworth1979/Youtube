# Patches

Small edits to vendored code that are kept as patch files, so the app can be
rebuilt from this repo without vendor/ being pushed.

## adi-studio-rebrand.patch

Rebrands `vendor/aya` (upstream: darkzOGx/youtube-automation-agent, pinned in
`tools/bootstrap-vendor.sh`) to **ADI Communications Studio** in YouTube colours:

- `dashboard/index.html`: title, theme colour, brand "ADI Studio", footer brand tag
- `dashboard/styles.css`: YouTube colours (#ff0000 accent, #0f0f0f background),
  `.brand-tag` and brand mark glow
- `dashboard/mark.svg`: brand mark colour
- `dashboard/app.js`: product name in UI text
- `index.js`: startup banner text

No logic changes. No keys or secrets.

How it is applied:

- `tools/bootstrap-vendor.sh` applies it after cloning `vendor/aya`.
- `tools/build-app.sh` applies it to the app copy when it is not there yet.

Manual use, from the repo root:

```bash
git -C vendor/aya apply "$(pwd)/patches/adi-studio-rebrand.patch"
# undo:
git -C vendor/aya apply --reverse "$(pwd)/patches/adi-studio-rebrand.patch"
```

If upstream `vendor/aya` changes, regenerate the patch from the edited tree:

```bash
(cd vendor/aya && git diff) > patches/adi-studio-rebrand.patch
```
