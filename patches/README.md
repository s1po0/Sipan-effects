# EffectCraft Pocket mobile UX changes

The complete source for [duplexspy/effectscraft-unofficial-mobile-port](https://github.com/duplexspy/effectscraft-unofficial-mobile-port) is now included in this working branch at upstream commit `0b0084a7eab9a53be4483553c5e176094b51e04`. The Mobile UX changes in `effectcraft-pocket-mobile-ux.patch` have already been applied to the source files in this checkout; the patch is retained as a portable copy for reapplying to a clean checkout of that same upstream commit.

## Included changes

- Adds a **Mobile** workspace with the Composition viewer above the Timeline and task navigation for Media, Audio, Text, Effects, and Export.
- Adds a touch-friendly app bar for Undo, Redo, Play/Pause, and switching back to the Desktop workspace, with compact icon controls on narrow phones.
- Applies a larger UI scale, spacing, and interaction height in the Mobile workspace while leaving desktop layout sizing intact.
- Makes the Project panel practical to tap: larger item rows, search/status controls, and footer actions, with matching mobile-aware scrolling and selection geometry; also increases Timeline row height for easier finger selection and dragging.
- Starts narrow, unsaved default layouts in Mobile mode, while respecting saved desktop layouts and later workspace choices.
- Enlarges panel tabs in narrow layouts and adds a phone-friendly viewport default and Phone/Tablet/Desktop/Wide presets.

The generated Android WebAssembly runtime is intentionally omitted to keep this checkout small. Build it with `cargo xtask web`, then follow the steps in [`packaging/android/README.md`](../packaging/android/README.md) before building an APK.
