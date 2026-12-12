---
"@styleframe/scanner": minor
"@styleframe/core": patch
---

Add custom property utilities to the scanner. A class like `_--content-width:[40rem]` now sets `--content-width: 40rem`, with modifiers and `[@token]` values too, and `UTILITY_CLASS_PATTERN` and `createDynamicUtilities` pick it up with no config. `classNameToCssSelector` now escapes every printable ASCII character other than letters, digits, `-` and `_`, so a class like `_width:[@size.lg]` gets a valid selector. Every selector that was valid before stays the same. The `[@token]` form needs the `@styleframe/core` from the same release.
