HackRetraction is an OrcaSlicer plugin that generates a smart retraction calibration tower with recommended parameters calculated automatically for your profile.

The test is built from blocks: each new block or perimeter dot uses slightly different values, so you can find the perfect balance between stringing and underextrusion.

## ✨ Features

### 🧪 Retraction calibration test

The tower tests retraction at 16 positions around its perimeter. Each block of layers changes one further setting of your choice — retraction speed, nozzle temperature or fan speed.

### ⚙️ Profile integration

When the plugin opens, it reads the available nozzle diameter, bed size, layer height, flow ratio, speeds and temperatures from the active preset. Use **Pull value** beside the start or end G-code field to load that script from the printer profile.

**Bottom layer speed** controls the base and lettering on layers 1–4. Leave it blank to use half the tower print speed.

For Klipper, the plugin defines the base outline before the start macro runs. To probe the print area, enable `[exclude_object]` in Klipper and call `BED_MESH_CALIBRATE ADAPTIVE=1` in your start macro.

### 🧮 Recommended parameters

The plugin suggests starting retraction settings when it recognizes a Bowden or direct-drive extruder. Fill in any missing required values before generating the tower.

### 👁️ Live visual preview

The top view shows retraction distances around the perimeter. The side view shows each block's speed, cooling and temperature. Both views update as you type. The raised “HACKRETRACTION” label on the base marks the front of the print.

### 🔒 Step locking

Only one incremental parameter can be non-zero at a time (retraction speed, temperature or fan). The other two step fields are locked with an explanation in the tooltip, and generation is validated before running.

### 💾 Export

After "Generate GCODE" choose between copying to the clipboard or saving to a file. Loading a generated file restores the numeric settings in its parameter table. The table excludes travel speed and the start and end G-code scripts.

### ❓ Built-in help

A red "?" button opens a step-by-step calibration guide right in the plugin: how to run the test, how to read the tower and how to pick the ideal settings. No external instructions needed.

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

1. Check the values from the active preset and fill in any missing required fields. If you have switched profiles, **Reset** reads the new profile and replaces your form edits.
2. Test only **ONE** incremental parameter at a time. Leave the step (increment) non-zero only for retraction speed, temperature **or** fan. Set the other steps to 0.
3. Click **"Generate GCODE"** and choose **"Copy to clipboard"** or **"Save to file"**.
4. Send the file to print. If anything is unclear — press the red **"?"** button: the built-in help explains the whole workflow.

### 🔍 How to read the tower

- **Top view (distance):** dots on the outer walls of the square. Each dot is a new retraction distance; values increase around the perimeter.
- **Side view (parameters by height):** each vertical segment of the tower is printed with its own unique settings (speed, temperature or fan), changing block by block.

Your goal is to find the wall segment that looks the most solid: no "spider webs" (excess plastic) and no gaps (underextrusion from too much retraction). The ideal distance is the value at the dot on that segment; the ideal speed/temperature/fan is the parameter of the height block where that dot sits.

### 💡 Pro tips

- **Direct Drive extruders:** short retraction. Set the retraction step to 0.1–0.25 mm.
- **Bowden extruders:** keep the starting retraction at 0.5 mm and the step at 0.5 mm.
- **Fan:** less cooling usually gives better results on this test.
