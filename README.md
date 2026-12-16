# Enhanced Automotive Event Data Recorder (eEDR)

An open, two-node crash recorder that captures 40 vehicle and driver parameters at 100 Hz for 20 seconds before and 20 seconds after a crash, seals the record on SPI flash, and analyses it in a browser-based forensic workstation.

> **Academic project.** This is a final-year project prototype, not a certified automotive EDR. Do not use it as the sole evidence in a legal or insurance proceeding without independent validation.

---

## Demos

Start with the full project walkthrough, then the updated dashboard tour.

### 1. Full Project Demonstration

[Web version](docs/videos/edr_final.mp4) · [Full-resolution original](References%20Documents/edr_final.mp4)

<video controls width="100%" preload="metadata">
  <source src="docs/videos/edr_final.mp4" type="video/mp4">
  Your browser does not support the video tag. Use the links above.
</video>

### 2. Updated dashboard

[Web version](docs/videos/updated_dashboard.mp4) · [Original](References%20Documents/updated_dashboard.mp4)

<video controls width="100%" preload="metadata">
  <source src="docs/videos/updated_dashboard.mp4" type="video/mp4">
  Your browser does not support the video tag. Use the link above.
</video>

If your Markdown viewer does not play the videos, use the links; both web versions are in `docs/videos/` and the originals in `References Documents/`.

---

## Project Summary

- **Node A** (ESP8266 + MCP2515) reads an MPU6050 IMU and a NEO-6M GPS, emulates vehicle ECU signals, and sends them over a 500 kbps CAN bus.
- **Node B** (Raspberry Pi 3B) receives the CAN frames at 100 Hz, keeps a 20-second pre-crash buffer and a 20-second post-crash window (4,000 samples), detects a crash, encrypts the record, writes it to a W25Q128 SPI flash chip, and asserts the hardware write-protect lock.
- A **1 Hz log** runs continuously on the microSD card (append-only), building a long-term driving profile across test sessions.
- A browser-based **Forensic Workstation** loads the record, computes delta-v, PDOF, CSI, HIC36, rollover and spectrum/trajectory views, and lets the user verify integrity and export a report.

## Key facts

| Item | Value |
| --- | --- |
| Node A | ESP8266 (NodeMCU) + MCP2515 CAN module + MPU6050 + NEO-6M GPS |
| Node B | Raspberry Pi 3B + MCP2515 + W25Q128 SPI flash + microSD + power unit |
| Bus | CAN bus, 500 kbps |
| Crash record | 100 Hz, 2,000 pre-crash + 2,000 post-crash = 4,000 samples |
| Data model | 40 parameters grouped into vehicle, driver, impact, trajectory, system |
| Long-term log | 1 Hz on microSD, appended across sessions |
| Record protection | Fernet encryption + hardware write-protect + integrity digest |
| Analysis | delta-v, PDOF, CSI, HIC36, rollover, FFT spectrum, trajectory |
| Workstation | Browser (`index.html` or the standalone bundle) |

## Features

- Two-node CAN architecture with a standalone MCP2515 at each end.
- 4,000-sample crash record: 20 seconds before and 20 seconds after a trigger.
- Fernet encryption plus a hardware write-protect lock on the W25Q128.
- Append-only 1 Hz long-term log on the microSD card.
- Browser forensic workstation with replay, analytics and report export.
- Power-survivability support so the Pi can keep running after a power cut.

## Repository structure

```
Final_Major/
├── ESP32/                         # Node A firmware (3 sketches; ESP8266 libraries)
├── Post Analysis Dashboard/
│   ├── index.html / edr_forensic_workstation.html
│   ├── Crash Data/                # sample JSON + CSV
│   └── Game_Map/fh4_map.png
├── Raspberry Pi/                  # logger, extractor and Flask apps
├── docs/
│   ├── images/                    # diagrams used in this README
│   ├── videos/                    # web-ready demo MP4s
│   └── TECHNICAL.md               # detailed design/implementation notes
└── References Documents/          # report, presentation, original assets
```

## Quick start

1. **Configure the Raspberry Pi** — enable SPI, the MCP2515 overlay and SPI1, then bring up `can0` at 500 kbps. Full commands are in [Technical notes](docs/TECHNICAL.md#12-getting-started).
2. **Flash Node A** — open the `.ino` in the Arduino IDE, select NodeMCU (ESP8266 1.0), install `mcp_can`, `TinyGPSPlus`, `Adafruit MPU6050` and `Adafruit Unified Sensor`, upload, and open the serial monitor at 115200.
3. **Run the logger** — for CAN input: `python3 edr_main.py`; for Forza telemetry: `python3 edr_forza_encrypted.py` (or the unencrypted variant) with UDP port 5555 open.
4. **Extract the record** — after a crash, run `python3 extract_crash.py`, paste the encryption key and the encrypted byte count, and save `extracted_crash_event.json`.
5. **Open the workstation** — open `Post Analysis Dashboard/edr_forensic_workstation.html` (offline) or `index.html`, and load the JSON (or the sample in `Crash Data/`).

```bash
cd "Raspberry Pi"
python3 edr_main.py          # CAN input
python3 app.py               # Flask live dashboard
```

For the full Pi configuration, flashing steps and extraction workflow, see [Technical notes](docs/TECHNICAL.md#12-getting-started).

## Diagrams

![Long block diagram of the eEDR system](docs/images/block-diagram.png)

*Figure 1 — System block diagram.*

![Simulated hardware circuit](docs/images/simulated-hardware-circuit.png)

*Figure 2 — Simulated Hardware circuit.*

![Power Survivability Unit block diagram](docs/images/power-survivability-block-diagram.png)

*Figure 3 — Power Survivability Unit block diagram.*



## Documentation

- [Report.pdf](References%20Documents/Report.pdf) — full project report.
- [Presentation.pdf](References%20Documents/Presentation.pdf) — review presentation.
- [Pin mapping](References%20Documents/componets%20pin%20mapping%20and%20settings%20of%20raspi.txt) — pinouts, overlays and CAN/SPI setup.
- [LICENSE](LICENSE) — Apache-2.0.
- [Technical notes](docs/TECHNICAL.md) — design, hardware, firmware, data formats, security, results and next steps.

## Status, limitations and license

- Prototype with bench/software-in-the-loop results; not real-road validated and not certified.
- See [limitations and safety notes](docs/TECHNICAL.md#14-limitations-and-safety-notes) for the full list.
- License: Apache-2.0 (see [LICENSE](LICENSE)).

## Technical details

The README above is intentionally high-level. Design decisions, hardware and pin tables, firmware behaviour, CAN/JSON/CSV formats, encryption and extraction, workstation details, test results, limitations and suggested next steps are in [docs/TECHNICAL.md](docs/TECHNICAL.md).

---

## Authors

**Team: Team Vertex**


- Prince Eppakayal
- Kartik Nagare
- Jyotiraditya Bhosale

This GitHub repository was created by Prince Eppakayal and includes this README and the Apache-2.0 license. The full license text is in [LICENSE](LICENSE).
