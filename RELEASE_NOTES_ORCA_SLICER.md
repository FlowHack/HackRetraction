What's new in HackRetraction 0.2.2

- Choose printer, filament and process profiles for a single test. Recommendations update without overwriting manual edits or changing the active OrcaSlicer profiles.
- Check your test ranges and block height in the guide. Open a worked example from the preview and use the troubleshooting section to diagnose strings and gaps.
- Set the retraction distance increment in steps of 0.01 mm.
- Set a separate speed for the base and lettering on layers 1–4. Leave it blank to keep the previous default of half the tower print speed.
- Klipper now receives the base outline before the start macro runs, enabling adaptive bed meshing.
- Find the original Calibration Generator project in the toolbar and the G-code header.

Fixes

- Corrected temperature substitution in the start macro when switching filaments.
- The save dialog now suggests a full path, explains path errors and asks before replacing a file.
- Fixed automatic theme handling in OrcaSlicer.
- Fixed release uploads to OrcaCloud. The plugin page now receives its description from the release.
