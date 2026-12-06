HackRetraction is an OrcaSlicer plugin that generates a smart retraction calibration tower with recommended parameters calculated automatically for your profile.

The test is built from blocks: each new block or perimeter dot uses slightly different values, so you can find the perfect balance between stringing and underextrusion.

## ✨ Features

### 🧪 Retraction calibration test

The tower tests retraction at 16 positions around its perimeter. Each block of layers changes one further setting of your choice — retraction speed, nozzle temperature or fan speed.

### ⚙️ Profile integration

Expand **Profiles used for recommendations** to choose a printer, filament and process for this test. The selection applies only inside the plugin. Recommendations update while manual edits are kept. A field with only one available profile is read-only. Use **Load start G-code** or **Load end G-code** to read the corresponding script from the chosen printer.

**Bottom layer speed** controls the base and lettering on layers 1–4. Leave it blank to use half the tower print speed.

For Klipper, the plugin defines the base outline before the start macro runs. To probe the print area, enable `[exclude_object]` in Klipper and call `BED_MESH_CALIBRATE ADAPTIVE=1` in your start macro.

### 🧮 Recommended parameters

The plugin suggests starting retraction settings when it recognizes a Bowden or direct-drive extruder. Fill in any missing required values before generating the tower.

### 👁️ Live visual preview

The top view shows retraction distances around the perimeter. The side view shows each block's speed, cooling and temperature. Both views update as you type. The raised “HACKRETRACTION” label on the base marks the front of the print.

### 🔒 Step locking

Only one incremental parameter can be non-zero at a time (retraction speed, temperature or fan). The other two step fields are locked with an explanation in the tooltip, and generation is validated before running.

### 💾 Export

After "Generate GCODE" choose between copying to the clipboard or saving to a file. The save dialog suggests a full path. To change it, enter an existing folder and a file name. Choose **Replace file** to confirm an overwrite. Loading a generated file restores the numeric settings in its parameter table. The table excludes travel speed and the start and end G-code scripts.

### ❓ Built-in help

The red "?" button opens the calibration guide. Choose **How to choose a retraction distance** beside the preview to jump to the worked example.

### 🎨 Settings

Theme (auto/dark/light), font size and family, interface language (English, Russian, Serbian) and the language of G-code comments.

## 📸 Screenshots

![Main screen](https://raw.githubusercontent.com/FlowHack/HackRetraction/master/assets/screenshot_main.png)

![Settings](https://raw.githubusercontent.com/FlowHack/HackRetraction/master/assets/screenshot_settings.png)

![Help](https://raw.githubusercontent.com/FlowHack/HackRetraction/master/assets/screenshot_help.png)

## 📦 Installation

Subscribe to the plugin on this page.

After subscribing, the plugin appears in the plugin list in OrcaSlicer (Plugins dialog) and is ready to use.

## 🚀 Usage

1. Open the Plugins dialog: **File → Plugins**.
2. Tick the checkbox to the left of **HackRetraction** — the plugin tab appears on the main screen of OrcaSlicer.
3. Once the printer is calibrated, you can hide the plugin: open **File → Plugins** again and untick the checkbox.

### 🛠️ How to run the calibration

1. Check the selected profiles and fill in any missing required fields. The plugin starts with the active OrcaSlicer profiles and the first filament slot. **Reset** restores the current OrcaSlicer selections and replaces your form edits.
2. Test only **ONE** incremental parameter at a time. Leave the step (increment) non-zero only for retraction speed, temperature **or** fan. Set the other steps to 0.
3. Click **"Generate GCODE"** and choose **"Copy to clipboard"** or **"Save to file"**.
4. Send the file to print. If anything is unclear — press the red **"?"** button: the built-in help explains the whole workflow.

### 🔍 How to read the tower

- **Top view (distance):** dots on the outer walls of the square. Each dot is a new retraction distance; values increase around the perimeter.
- **Side view (parameters by height):** each vertical segment of the tower is printed with its own unique settings (speed, temperature or fan), changing block by block.

Face the HACKRETRACTION label. For a test starting at 0.8 mm with a 0.1 mm step, the front positions read 0.8, 0.9, 1.0 and 1.1 mm from left to right. Compare them within one height block. If the first two have strings and the other two are clean with no gaps, try the shorter clean distance, 1.0 mm. Find that block in the side preview and check your result on a small print using the same settings. If the whole front face has defects, inspect the other 12 positions at the same height.

### 💡 Pro tips

- **Direct Drive extruders:** short retraction. Set the retraction step to 0.1–0.25 mm.
- **Bowden extruders:** keep the starting retraction at 0.5 mm and the step at 0.5 mm.
- **Fan:** less cooling usually gives better results on this test.
