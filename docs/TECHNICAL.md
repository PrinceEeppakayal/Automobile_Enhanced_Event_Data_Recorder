# eEDR — Technical Notes

Companion to [`README.md`](../README.md). The README is the short, repo-level overview; this file holds the detailed design, hardware, firmware, data formats, security and testing notes.

## Contents

- Team and project context
- Problem statement and objectives
- How it works
- System architecture
- Hardware summary and pins
- Firmware
- Raspberry Pi software
- Data formats
- Storage, encryption and extraction
- Forensic Workstation
- Getting started
- Demo videos
- Status and results
- Limitations and safety notes
- Repository structure
- Documentation and references
- Suggested next steps
- License

The demo videos are embedded in the README's Demos section. The web-ready copies are in `docs/videos/`; the originals are in `References Documents/`.

---

## 2. Team and project context

| Field | Detail |
| --- | --- |
| Project | Enhanced Automobile Event Data Recorder (eEDR) |
| Degree | Bachelor of Engineering, Semester VII, Electronics & Telecommunication |
| Institution | Vivekanand Education Society's Institute of Technology (VESIT), Mumbai |
| Academic year | 2026–2027 |
| Guide | Dr. Nandini Ammanagi, Assistant Professor |
| Team | Team Vertex — Kartik Nagare, Jyotiraditya Bhosale, Prince Eppakayal |

The project addresses a common limitation of commercial EDRs: proprietary formats, small parameter sets, no IMU/GPS integration, no onboard analytics, and no protection against post-crash overwrite. eEDR is an open, multi-sensor alternative with a forensic focus.

---

## 3. Problem statement and objectives

**Problem.** Existing EDRs typically record a small set of parameters, often without IMU, GPS or derived behavioural data. They frequently use a single memory, offer no memory protection after a crash, and provide no onboard analytics or independent access to the data.

**Objectives.**

- Design a dual-node architecture using CAN bus communication.
- Capture 40 structured parameters across ECU, IMU, GPS, driver behaviour, trajectory, integrity and derived analytical categories.
- Maintain a 100 Hz circular buffer with the last 20 seconds of pre-crash data.
- Detect a crash from acceleration, velocity change, an ECU crash flag, or power loss.
- Record 20 seconds after the trigger and store a 4,000-sample record.
- Use SPI flash for the sealed crash record and an SD card for the continuous 1 Hz log.
- Enforce a forensic memory lock (hardware write-protect) after the event.
- Compute derived parameters (severity, impact direction, rollover) from the frozen buffer.
- Provide a dashboard for live monitoring, replay, analysis and reporting.

---

## 4. How it works

1. **Arm.** Node B runs continuously and fills a 2,000-sample pre-crash buffer (about 20 seconds at 100 Hz).
2. **Trigger.** A crash is detected from one or more of: sustained acceleration, a large inter-sample velocity change, the ECU's crash flag, or loss of the expected power supply.
3. **Record.** Node B freezes the pre-crash buffer and records 2,000 more samples (about 20 seconds) after the trigger.
4. **Seal.** The 4,000-sample record is encrypted, written to the W25Q128 flash, and the chip is put into a hardware write-protected state.
5. **Extract / analyse.** The key and the encrypted byte count are used to read the record back, decrypt it, and load it into the workstation. The workstation then computes the analytics and can export a report.
6. **Long-term log.** Independently of the crash record, a 1 Hz line is appended to `long_term_log.csv` on the microSD card, so multiple sessions build one profile.

![Working / flow diagram of the eEDR](images/flow-diagram.jpg)

*Figure 1 — Working / flow diagram (References Documents/Flow Diagram.jpg).*

---

## 5. System architecture

![Long block diagram of the eEDR system](images/block-diagram.png)

*Figure 2 — Long block diagram of the eEDR system (References Documents/Block Diagram.png).*

The long block diagram above is the system-level view: Node A, the CAN link, Node B, the memory/storage paths and the workstation. The simplified text view below keeps the signal paths easy to scan.

**Demo note:** the recorded full demo was performed only with the Forza Horizon 4 input path (UDP telemetry), not with the simulated CAN/ECU node.

```
   Node A — ECU / sensor emulation                Node B — recorder + analyst
 ┌──────────────────────────┐              ┌──────────────────────────────────────┐
 │ ESP8266 (NodeMCU)        │              │ Raspberry Pi 3B                      │
 │  MPU6050  (I2C)          │              │  MCP2515 (SPI0 / can0)               │
 │  NEO-6M GPS (UART)       │              │  W25Q128 (SPI1)                      │
 │  MCP2515 (SPI)           │              │  microSD (1 Hz log)                  │
 └──────────┬───────────────┘              │  Power Survivability Unit            │
            │ CAN 500 kbps                └───────────────┬──────────────────────┘
       CAN-H / CAN-L -------------------------------------┘
            │                                               │
            │                                     HTTP / local network (:5000)
            │                                               ▼
            │                                    Forensic Workstation (browser)
            │
            │        Optional: Forza Horizon 4 telemetry over UDP port 5555
            │            ─────────────────────────────► Node B
```

- **CAN** is the backbone between the two nodes. Both ends use MCP2515 modules.
- **The Pi** is the only node that writes the crash record and the long-term log.
- **The workstation** can run on the Pi (Flask page) or on a PC by opening the HTML files directly.

### Power survivability

The design includes a Power Survivability Unit (PSU) with an 18650 cell and diode OR-ing, so the Pi can keep running and signal a power-fail event when the 12 V vehicle supply is dropped. The aim is to capture the post-crash window even if the main power is cut. The full circuit and block diagrams are in the reference documents.

![Power Survivability Unit block diagram](images/power-survivability-block-diagram.png)

*Figure 5 — Power Survivability Unit block diagram (References Documents/Power Survivability Unit Block Diagram.png).*

---

## 6. Hardware summary

| Block | Role |
| --- | --- |
| ESP8266 (NodeMCU) | Node A controller; virtual ECU, sensor reads, CAN transmission |
| MPU6050 | 6-axis IMU; acceleration/gyroscope and temperature |
| NEO-6M GPS | NMEA sentences; speed, time and position fix |
| MCP2515 (Node A) | Standalone CAN controller over SPI |
| MCP2515 (Node B) | CAN controller over SPI0, exposes `can0` at 500 kbps |
| W25Q128 | SPI flash for the encrypted, sealed crash record |
| microSD | Continuous 1 Hz log and general storage |
| DS3231 (design) | Real-time clock listed in the design; confirm the time source used by the current firmware |
| Power Survivability Unit | 18650 cell, diode OR-ing, 12 V input, power-fail signalling |
| CAN transceiver / bus | CAN-H/CAN-L plus common ground between the two nodes |

![Hardware circuit](images/hardware-circuit.png)

*Figure 3 — Hardware circuit (References Documents/Hardware Circuit.png).*

![Simulated hardware circuit](images/simulated-hardware-circuit.png)

*Figure 4 — Simulated hardware circuit (References Documents/Simulated Hardware Circuit.png).*

### Pin summary (full details in the pin-mapping reference)

**ESP8266 (Node A)**

| Signal | ESP8266 pin |
| --- | --- |
| MPU6050 SDA / SCL | GPIO 4 (D2) / GPIO 5 (D1) |
| GPS RX / TX (from GPS) | GPIO 0 (D3) / GPIO 2 (D4), 9600 baud |
| MCP2515 CS / SI / SO / SCK | GPIO 15 (D8) / GPIO 13 (D7) / GPIO 12 (D6) / GPIO 14 (D5) |
| MCP2515 INT | not connected |

**Raspberry Pi (Node B)**

| Signal | Pi pin |
| --- | --- |
| MCP2515 CS / MOSI / SCLK / MISO | GPIO 8 (phys 24) / GPIO 10 (19) / GPIO 11 (23) / GPIO 9 (21) |
| MCP2515 INT | GPIO 25 (phys 22) |
| W25Q128 CS / MOSI / MISO / SCLK | GPIO 18 (11) / GPIO 20 (38) / GPIO 19 (35) / GPIO 21 (40) |
| W25Q128 power | 3.3 V only (do not use 5 V) |
| MCP2515 power | 5 V |

Notes:

- The Pi uses **SPI0** for the MCP2515 and **SPI1** for the W25Q128 so the two do not collide.
- The MCP2515 MISO line is level-shifted/divided (1 kΩ + 2 kΩ) before it reaches the Pi's 3.3 V GPIO.
- All modules must share a common ground.
- The ESP8266's GPIO 0 and GPIO 2 are boot-strap pins; the GPS TX line must idle high during boot.

> **Naming note.** The thesis text refers to an ESP32 in places, while the included firmware and the pin-mapping sheet use an ESP8266/NodeMCU. The firmware in this repository is ESP8266 code (ESP8266 libraries). The same code can be used on ESP32 by using its standard libraries.

---

## 7. Firmware (the `ESP32` folder)

The folder is named `ESP32`, but the three sketches use ESP8266 libraries and are written for a NodeMCU/ESP8266 board. Keep that as-is unless the hardware changes.

| File | Behaviour |
| --- | --- |
| `v1_ecu.ino` | Basic virtual ECU; single-sample >3 g crash flag |
| `v2_ecu.ino` | Adds a 3-sample (about 60 ms) confirmation before locking the crash flag |
| `update_ecu.ino` | Single-sample trigger, integer temperature, similar loop |

Common behaviour:

- Reads the MPU6050 and GPS; uses GPS speed when it is valid and above 2 km/h.
- Runs a virtual throttle/steer/speed model when not crashed.
- Packs five 8-byte CAN frames at about 50 Hz: `0x101` (speed/throttle/gear), `0x102` (steering), `0x103` (crash flag + accel), `0x104` (speed/heading), `0x105` (voltages/temperature).
- Zeroes speed, throttle and steering after a crash.
- The current versions also verify CAN initialisation, retry it, count send failures and print a heartbeat every 2 seconds, so a bus problem is visible on the serial monitor instead of failing silently.

If the MCP2515 module has a 16 MHz crystal rather than 8 MHz, change `CAN_CLOCK` from `MCP_8MHZ` to `MCP_16MHZ` in the sketch. This is a common cause of "the ESP sends but the Pi sees nothing".

---

## 8. Raspberry Pi software

| File | Purpose |
| --- | --- |
| `edr_main.py` | CAN-input path: reads `can0`, buffers pre/post crash, encrypts and writes the W25Q128 record, locks the chip, writes the 1 Hz CSV and a dashboard JSON dump |
| `edr_forza_encrypted.py` | Forza UDP input path: same encrypted flash flow, append-only 1 Hz CSV, optional plaintext dashboard dump (`WRITE_PLAINTEXT_DUMP`) |
| `edr_forza_unencrypted.py` | Forza UDP path without encryption; writes a plaintext dashboard dump and the append-only CSV |
| `extract_crash.py` | Reads the encrypted flash, asks for the key and encrypted byte count, decrypts and writes `extracted_crash_event.json`; can clear the write-protect afterwards |
| `app.py` | Flask live dashboard and report/log endpoints for the CAN path |
| `app_forza.py` | Same style of Flask app for the Forza path |
| `templates/` | `index.html` (live view) and `report.html` (report page) |

Typical flow:

1. Start the Pi CAN interface (see below).
2. Run the appropriate Python logger (`edr_main.py` for CAN, or a `edr_forza_*.py` for Forza telemetry).
3. After a crash, the logger stops and prints the encryption key and the encrypted byte count.
4. Run `extract_crash.py`, paste the key and the encrypted byte count, and save the JSON.
5. Open the workstation (or the Flask page) and load the JSON.

The Flask app reads `W25Q128_FLASH_DUMP.json` for its report/log pages, which is a plain convenience copy written by the logger. See the security notes below.

---

## 9. Data formats

### CAN frames (Node A → Node B)

| ID | Bytes | Meaning |
| --- | --- | --- |
| `0x101` | 0 speed km/h, 1 avg speed, 2 throttle %, 3 gear | Vehicle state |
| `0x102` | 2 steering degrees (signed), 3 flag | Steering |
| `0x103` | 0 crash flag, 1–3 ax/ay/az in 0.01 g (signed) | Impact |
| `0x104` | 0 speed, 1 heading flag, 2 lateral displacement | Trajectory |
| `0x105` | 0 main V, 1 backup V, 2 temperature, 3 flag | System |

### Crash record (JSON)

A list of samples, each with a Unix timestamp and a `data` object:

```
{
  "timestamp": 1795855490.092271,
  "data": {
    "vehicle":   { "speed", "avg_speed", "throttle", "gear" },
    "driver":    { "brake", "pressure", "steering", "reaction" },
    "impact":    { "crash_flag", "ax", "ay", "az", "rollover", "roll_deg" },
    "trajectory":{ "speed", "heading", "lat_disp", ... },
    "system":    { "main_v", "backup_v", "temp", "flag" }
  }
}
```

The full 40-parameter model is described in the project report (Section 3.4.2 / 3.5.2).

### Long-term CSV

Header:

```
Timestamp,Speed_kmh,Brake_Status,Throttle_pct,Crash_Status,Rollover_Status
```

One row per second. The two Forza scripts append to this file and write the header only when the file is new or empty. `edr_main.py` currently truncates the file on startup (see known issues).

---

## 10. Storage, encryption and extraction

- The crash record is encrypted with **Fernet** (symmetric authenticated encryption) before being written to the W25Q128.
- The encryption key is printed to the console when the record is sealed. **Save it**; without it the flash content cannot be decrypted. The current scripts do not store the key automatically — a deliberate key-storage step is a recommended next step.
- After writing, the chip is put into a hardware write-protected state (status register write `0x1C`). Reading is still allowed; the lock prevents changes. It must be unlocked before the chip can be written again.
- The encrypted token is text (base64) and is larger than the plaintext — roughly 4/3 plus overhead. Any pre-write size check must use the encrypted length, not the JSON file size.
- `extract_crash.py` asks for the **encrypted byte count** printed by the logger, not the size of the JSON file, and reads the token from the start of the flash. It then decrypts and writes `extracted_crash_event.json`.
- A plain `W25Q128_FLASH_DUMP.json` is written by some loggers so the Flask dashboard can show a report without extraction. This is a plaintext copy on the SD card and is a confidentiality trade-off. `edr_forza_encrypted.py` gates it behind `WRITE_PLAINTEXT_DUMP` (currently `True`); the unencrypted script writes it by design.

---

## 11. Forensic Workstation

Two entry points:

- `Post Analysis Dashboard/index.html` — modular source (HTML/CSS/JS in `js/` and `styles/`).
- `Post Analysis Dashboard/edr_forensic_workstation.html` — standalone bundle that can be opened directly and works offline.

Views include Overview, Reconstruction, Crash Pulse, Biomechanics, Kinematics, Spectrum, Trajectory, Data Frame, Forensic, Report and Driver Profile.

The workstation can load a crash JSON, the long-term CSV, or a map image, and provides drag-and-drop, replay controls, analytics, a report view and export. `Crash Data/` contains sample data (`W25Q128_FLASH_DUMP.json` and `long_term_log.csv`) for trying it out. `Game_Map/fh4_map.png` is the Forza map background used by the reconstruction view.

Analytics include delta-v, principal direction of force (PDOF), Crash Severity Index (CSI), HIC36, rollover and FFT/trajectory views.

Note: `index.html` loads Chart.js and fonts from a CDN, so it needs an internet connection; the standalone bundle is intended for offline use.

---

---

## 12. Getting started

### Hardware / requirements

- ESP8266 (NodeMCU) board, MCP2515 CAN module, MPU6050, NEO-6M GPS, jumpers.
- Raspberry Pi 3B (or compatible), MCP2515 module, W25Q128 module, microSD.
- 12 V vehicle supply (or bench supply) and the Power Survivability Unit.
- Arduino IDE with the ESP8266 core; Python 3 on the Pi with `spidev`, `cryptography`, `flask` and `requests`.

### 1. Configure the Raspberry Pi

In `/boot/firmware/config.txt` (or `/boot/config.txt` on older images), enable the buses and the MCP2515 overlay, for example:

```
dtparam=spi=on
dtoverlay=mcp2515-can0,oscillator=8000000,interrupt=25
dtoverlay=spi1-1cs
```

Reboot, then bring up CAN and check the SPI devices:

```bash
sudo ip link set can0 up type can bitrate 500000
ls /dev/spidev*
candump can0
```

Use `oscillator=16000000` if your MCP2515 module has a 16 MHz crystal.

### 2. Flash Node A

Open the relevant `.ino` in the Arduino IDE, select the ESP8266 board (NodeMCU 1.0), install the required libraries (`mcp_can`, `TinyGPSPlus`, `Adafruit MPU6050`, `Adafruit Unified Sensor`), and upload. Open the serial monitor at 115200 baud.

You should see a CAN online message and a heartbeat every 2 seconds. If the CAN init fails, check the SPI/CS wiring and the crystal size.

### 3. Run Node B

For CAN input:

```bash
cd "Raspberry Pi"
python3 edr_main.py
```

For Forza input, start the Forza telemetry feed on UDP port 5555, then run one of:

```bash
python3 edr_forza_encrypted.py
python3 edr_forza_unencrypted.py
```

Then start the Flask app:

```bash
python3 app.py        # or app_forza.py
```

and open `http://<pi-ip>:5000`.

![Forza in-game telemetry settings](images/forza-settings.jpg)

*Figure 6 — Forza in-game settings used for the telemetry feed (References Documents/forza_ingame_settings.jpg).*

### 4. Extract a sealed record

Run `extract_crash.py`, paste the encryption key, and enter the **encrypted byte count** printed by the logger (not the JSON file size). It writes `extracted_crash_event.json`. Answer `y` only if you want to clear the write-protect for the next test.

### 5. Open the workstation

Open `Post Analysis Dashboard/index.html` in a browser, or open the standalone `edr_forensic_workstation.html`. Load the extracted JSON (or the sample dump in `Crash Data/`).

---

## Demos

The README opens with the two project videos, in this order:

1. **Full project demo** (`edr_final.mp4`, about 2 min 14 s) — the overall demo of
   hardware, recording, sealing and the workstation. It was performed with the
   Forza Horizon 4 input path (UDP telemetry), not the simulated CAN/ECU node.
   Web version: `docs/videos/edr_final.mp4` (720p, H.264/AAC, about 4 MB).
   Full-resolution original: `References Documents/edr_final.mp4` (about 212 MB,
   with uncompressed PCM audio).
2. **Updated dashboard** (`updated_dashboard.mp4`, about 1 min 57 s) — walkthrough
   of the updated dashboard.

Links (relative to this file):

- Full demo, web version: [videos/edr_final.mp4](videos/edr_final.mp4)
- Full demo, original: [../References Documents/edr_final.mp4](../References%20Documents/edr_final.mp4)
- Updated dashboard, web version: [videos/updated_dashboard.mp4](videos/updated_dashboard.mp4)
- Updated dashboard, original: [../References Documents/updated_dashboard.mp4](../References%20Documents/updated_dashboard.mp4)

If your viewer does not play the videos, use the links; the files are in
`docs/videos/` and `References Documents/`.

---

## 13. Status and results

The project report reports software-in-the-loop results: the recorder sustained about 99.4–99.8 Hz, produced complete 4,000-sample records for each trigger source, did not trigger falsely in normal driving, and detected every one-byte modification of a sealed record in its tests. These are bench/SIL results, not yet real-road results.

---

## 14. Limitations and safety notes

- Academic prototype; not certified, and not a substitute for a production EDR or for professional accident reconstruction.
- The virtual ECU/sensor model is used for testing; real-vehicle behaviour depends on sensor placement, calibration and mounting.
- GPS fixes and IMU data have latency and noise; the recorder holds the last valid GPS fix between updates.
- Power-loss behaviour depends on the PSU and on the Pi being powered through the event; test it explicitly.
- Losing the encryption key makes the sealed flash unrecoverable. The key must be stored deliberately.
- A plaintext dashboard dump may exist on the SD card; treat the SD card as sensitive.
- Long-term CSV size grows quickly (1 Hz for a month is roughly 2.6 million rows); check workstation performance and consider logging only while moving or downsampling.
- The work is for education/research. Do not use it as the only evidence in a legal or insurance case.

---

## 15. Repository structure

```
Final_Major/
├── ESP32/                         # Node A firmware (3 sketches; ESP8266 libraries)
├── Post Analysis Dashboard/
│   ├── index.html                 # workstation source
│   ├── edr_forensic_workstation.html  # standalone bundle
│   ├── Crash Data/                # sample JSON dump + long-term CSV
│   └── Game_Map/fh4_map.png       # Forza map background
├── Raspberry Pi/
│   ├── app.py, app_forza.py       # Flask live dashboard / report endpoints
│   ├── edr_main.py                # CAN input logger
│   ├── edr_forza_encrypted.py     # Forza UDP + encrypted flash
│   ├── edr_forza_unencrypted.py   # Forza UDP, plaintext
│   ├── extract_crash.py           # flash read/decrypt helper
│   └── templates/                 # live and report HTML
├── docs/images/                 # copies of the diagrams used in this README
├── docs/videos/                 # web-ready demo videos (H.264/AAC MP4)
└── References Documents/
    ├── Report.pdf (81 pages), Presentation.pdf (23 slides)
    ├── edr_final.mp4            # full-resolution original demo (212 MB)
    ├── updated_dashboard.mp4    # updated dashboard demo (18 MB)
    ├── Block Diagram.png, Flow Diagram.jpg
    ├── Hardware Circuit.png, Simulated Hardware Circuit.png
    ├── Power Survivability Unit Block Diagram.png
    ├── componets pin mapping and settings of raspi.txt
    └── forza_ingame_settings.jpg
```

---

## 16. Documentation and references

- `References Documents/Report.pdf` — full project report (introduction, literature, design, implementation, results, conclusion, future scope).
- `References Documents/Presentation.pdf` — review presentation.
- `References Documents/componets pin mapping and settings of raspi.txt` — pinout, overlays and CAN/SPI setup commands.
- Block, flow and hardware diagrams in the same folder.

### What the reference diagrams show

- **Block diagram (Figure 2):** a Vehicle ECU (labelled ESP32) feeding an EDR Unit (Raspberry Pi 3B), with the Power Survivability Unit connected to the EDR and IMU/GPS sensors feeding the EDR. The ESP32 label conflicts with the ESP8266 firmware — see the naming note in section 6.
- **Flow diagram (Figure 1):** power on → initialize the EDR and modules → monitor CAN and fill the circular buffer → crash detected → lock hardware and save to external flash → GPS fix / SMS notification → verify transmission → locked read-only state. The SMS step is shown in the diagram; the current code in this folder does not implement SMS.
- **Power Survivability Unit (Figure 5):** 12 V input → LM2596 buck converter for the Pi's 5 V rail; TP4056 charges the 18650; on a power cut the HW-432 boost converter and D2 feed 5 V to the Pi.
- **Simulated hardware circuit (Figure 4):** three ESP8266 modules, an OLED on the left, a central NodeMCU bridge, serial links between them, and a right-hand peripheral/controller node.
- **Hardware circuit (Figure 3):** appears to show an Arduino Nano with an HC-SR04 ultrasonic sensor, a PIR motion detector and a relay module — that looks like a separate sensor/relay prototype rather than the eEDR node. Verify this image before using it in the report.
- **Forza settings (Figure 6):** drift camera off, sensitivity 50, look speed 25, range 100, HUD safe frame 8/37, Data Out IP 192.168.1.101, port 5555.

The report and presentation are the authoritative description of the design and the test results; this README is a map to them. The demo videos are `edr_final.mp4` and `updated_dashboard.mp4` in `References Documents/`; the browser-friendly copies used by the README are in `docs/videos/` and linked in the Demos section.

---

## 17. Suggested next steps

1. **Standardise the board name** — decide ESP8266 vs ESP32 and align the folder, firmware, report and pinout.
2. **Harden the sealed write** — add a pre-write size check against the actual flash capacity, read back the written token and compare a hash, and abort with a clear message if anything does not match.
3. **Decide key storage** — persist the key deliberately (secure file/secure element) or accept that recovery depends on a separate copy; document the choice.
4. **Resolve the plaintext sidecar** — set `WRITE_PLAINTEXT_DUMP = False` once the dashboard can read the extracted file, or change the dashboard to decrypt.
5. **Harden `extract_crash.py`** — add a JEDEC ID check, a size cap, JSON validation, and clear error messages for wrong key vs wrong length vs corrupt flash.
6. **Align the CSV behaviour** — `edr_main.py` still truncates the log on startup; make it append-only like the Forza scripts.
7. **Check large-file performance** — test the workstation with a long CSV; consider moving-only logging or downsampling.
8. **Test the real things** — power-fail cut, tamper attempt, long drive, and a real crash/sled test if available.
9. **Clean the workspace** — remove archive/backup and temporary working folders before publishing, and add a licence file.

---

## 18. License

This project is licensed under the Apache License, Version 2.0. See [LICENSE](../LICENSE) for the full text. The GitHub repository includes this README and the Apache-2.0 license.
