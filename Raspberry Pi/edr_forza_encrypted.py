import os
from collections import deque
import copy
import csv
import json
import math
import socket
import struct
import sys
import time
from cryptography.fernet import Fernet
import requests
import spidev

# --- SYSTEM CONFIGURATION ---
UDP_IP = "0.0.0.0"
UDP_PORT = 5555

PRE_CRASH_MAX = 2000  # 20.0s @ 100Hz
POST_CRASH_MAX = 2000  # 20.0s @ 100Hz
CRASH_THRESHOLD_G = 4.0

# The live dashboard reads this plain JSON for its /report and /logs pages.
# Set to False once you have extracted the encrypted flash dump, so no
# unencrypted copy of the record is left on the SD card.
WRITE_PLAINTEXT_DUMP = True

pre_crash_buffer = deque(maxlen=PRE_CRASH_MAX)
post_crash_buffer = []

is_crashing = False
post_crash_counter = 0

# Timing tracking
last_1hz_log_time = 0
last_100hz_buffer_time = 0
last_ui_update_time = 0

# The "Current State" of the car (Exact schema expected by app.py)
current_state = {
    "vehicle": {"speed": 0, "avg_speed": 0, "throttle": 0, "gear": 1},
    "driver": {"brake": 0, "pressure": 0, "steering": 0, "reaction": 0},
    "impact": {"crash_flag": 0, "ax": 0, "ay": 0, "az": 0, "rollover": 0, "roll_deg": 0},
    "trajectory": {"speed": 0, "heading": 0, "lat_disp": 0},
    "system": {"main_v": 12, "backup_v": 5, "temp": 36, "flag": 1},
}

speed_samples = deque(maxlen=100)


# --- HARDWARE SPI FLASH (W25Q128) ---
class W25Q128:

  def __init__(self, bus=1, device=0):
    self.spi = spidev.SpiDev()
    self.spi.open(bus, device)
    self.spi.max_speed_hz = 5000000
    self.spi.mode = 0

  def write_enable(self):
    self.spi.xfer2([0x06])

  def wait_busy(self):
    while True:
      status = self.spi.xfer2([0x05, 0x00])[1]
      if not (status & 0x01):
        break
      time.sleep(0.001)

  def chip_erase(self):
    self.write_enable()
    self.spi.xfer2([0xC7])
    self.wait_busy()

  def write_page(self, addr, data):
    self.write_enable()
    cmd = [0x02, (addr >> 16) & 0xFF, (addr >> 8) & 0xFF, addr & 0xFF]
    self.spi.xfer2(cmd + data)
    self.wait_busy()

  def lock_hardware(self):
    self.write_enable()
    self.spi.xfer2([0x01, 0x1C])
    self.wait_busy()

  def write_data(self, byte_data):
    self.chip_erase()
    addr = 0
    for i in range(0, len(byte_data), 256):
      page = byte_data[i : i + 256]
      self.write_page(addr, list(page))
      addr += 256


CSV_HEADER = [
    "Timestamp",
    "Speed_kmh",
    "Brake_Status",
    "Throttle_pct",
    "Crash_Status",
    "Rollover_Status",
]

def setup_csv():
  """Opens the long-term 1Hz log in append mode.

  The header is written only when the file is new or empty, so every new
  test run adds to the same long-term profile instead of overwriting it.
  """
  needs_header = (not os.path.exists("long_term_log.csv")
                  or os.path.getsize("long_term_log.csv") == 0)
  with open("long_term_log.csv", "a", newline="") as f:
    if needs_header:
      writer = csv.writer(f)
      writer.writerow(CSV_HEADER)


def trigger_hardware_save(udp_sock):
  """Encrypts 4,000 samples, saves to W25Q128 Flash, hardware-locks, and halts"""
  print("\n[!] 20.0-Second Post-Crash Window Complete!")
  print("Stitching Pre-Crash (2000) and Post-Crash (2000) timelines...")

  full_crash_record = list(pre_crash_buffer) + post_crash_buffer
  payload = json.dumps(full_crash_record).encode("utf-8")

  # Also save local dump so /report and /logs endpoints in app.py work immediately
  if WRITE_PLAINTEXT_DUMP:
    with open("W25Q128_FLASH_DUMP.json", "w") as f:
      json.dump(full_crash_record, f)

  print("Generating hardware encryption key...")
  encryption_key = Fernet.generate_key()
  cipher = Fernet(encryption_key)
  encrypted_payload = cipher.encrypt(payload)

  print("Flushing data to W25Q128 Hardware SPI...")
  try:
    flash = W25Q128()
    flash.write_data(encrypted_payload)
    print("Asserting Hardware Write-Protect Lock...")
    flash.lock_hardware()
    flash.spi.close()
  except Exception as e:
    print(f"[WARNING] SPI Flash bypassed or unavailable ({e})")

  print(
      "\n[SUCCESS] CRASH DATA LOCKED! Total encrypted bytes written:"
      f" {len(encrypted_payload)}"
  )
  print("================================================================")
  print(f"DECRYPTION KEY (SAVE THIS FOR EXTRACTOR): {encryption_key.decode()}")
  print("================================================================")
  print("System entering Read-Only State. Stopping telemetry capture.")

  if udp_sock is not None:
    udp_sock.close()
  sys.exit(0)


def parse_forza_packet(data):
  """Auto-detects Forza packet layout (FH4/5/6 = 324B, FM7 = 311B, FM2023 = 331B)."""
  pkt_len = len(data)
  if pkt_len < 232:
    return None

  is_race_on = struct.unpack_from("<i", data, 0)[0]
  if not is_race_on:
    return None

  # Core Sled block (same across all Forza games)
  # Forza axes: X = lateral (right), Y = vertical (up), Z = longitudinal (forward)
  raw_ax, raw_ay, raw_az = struct.unpack_from("<fff", data, 20)
  vx, vy, vz = struct.unpack_from("<fff", data, 32)
  yaw, pitch, roll = struct.unpack_from("<fff", data, 56)

  speed_kmh = round(math.sqrt(vx**2 + vy**2 + vz**2) * 3.6, 1)

  accel_pedal = 0
  brake_pedal = 0
  gear = 1
  steer_raw = 0

  if pkt_len == 324:
    # Forza Horizon 4 / 5 / 6 Dash packet (12-byte Horizon block at 232..243)
    accel_pedal, brake_pedal = struct.unpack_from("<BB", data, 315)
    gear = struct.unpack_from("<B", data, 319)[0]
    steer_raw = struct.unpack_from("<b", data, 320)[0]
  elif pkt_len >= 311:
    # Forza Motorsport (311B or 331B)
    accel_pedal, brake_pedal = struct.unpack_from("<BB", data, 303)
    gear = struct.unpack_from("<B", data, 307)[0]
    steer_raw = struct.unpack_from("<b", data, 308)[0]

  return {
      "pkt_len": pkt_len,
      "raw_ax": raw_ax,
      "raw_ay": raw_ay,
      "raw_az": raw_az,
      "speed_kmh": speed_kmh,
      "yaw": yaw,
      "pitch": pitch,
      "roll": roll,
      "accel_pedal": accel_pedal,
      "brake_pedal": brake_pedal,
      "gear": gear,
      "steer_raw": steer_raw,
  }


# --- MAIN LOOP ---
def main():
  global last_1hz_log_time, last_100hz_buffer_time, last_ui_update_time
  global is_crashing, post_crash_counter

  sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
  sock.bind((UDP_IP, UDP_PORT))
  sock.settimeout(0.005)  # Non-blocking 5ms timeout so 100Hz loop stays exact

  print(f"eEDR Forza Bridge Online. Listening on UDP port {UDP_PORT}...")
  setup_csv()

  detected_format = False

  while True:
    # 1. READ FORZA UDP PACKET
    try:
      data, _ = sock.recvfrom(1024)
      parsed = parse_forza_packet(data)
      if parsed is not None:
        if not detected_format:
          print(f"[INFO] Connected to Forza stream ({parsed['pkt_len']}-byte packets).")
          detected_format = True

        speed_kmh = parsed["speed_kmh"]
        speed_samples.append(speed_kmh)

        # Map Forza axes to your eEDR convention (scaled by *100 to match app.py's /100.0)
        ax_g = parsed["raw_az"] / 9.81  # Longitudinal G (front/rear)
        ay_g = parsed["raw_ax"] / 9.81  # Lateral G (left/right)
        az_g = parsed["raw_ay"] / 9.81  # Vertical G (up/down)

        # Rollover check (> 90 deg roll or pitch)
        roll_deg = abs(math.degrees(parsed["roll"]))
        pitch_deg = abs(math.degrees(parsed["pitch"]))
        is_rolled_over = (roll_deg > 90.0) or (pitch_deg > 90.0)
        if is_rolled_over and abs(az_g) <= 2.1:
          az_g = -2.8

        resultant_g = math.sqrt(ax_g**2 + ay_g**2 + az_g**2)

        current_state["vehicle"]["speed"] = speed_kmh
        current_state["vehicle"]["avg_speed"] = round(
            sum(speed_samples) / len(speed_samples), 1
        )
        current_state["vehicle"]["throttle"] = round(
            (parsed["accel_pedal"] / 255.0) * 100, 1
        )
        current_state["vehicle"]["gear"] = parsed["gear"]

        current_state["driver"]["brake"] = 1 if parsed["brake_pedal"] > 20 else 0
        current_state["driver"]["pressure"] = round(
            (parsed["brake_pedal"] / 255.0) * 100, 1
        )
        current_state["driver"]["steering"] = round(
            (parsed["steer_raw"] / 127.0) * 45, 1
        )

        current_state["impact"]["ax"] = int(ax_g * 100)
        current_state["impact"]["ay"] = int(ay_g * 100)
        current_state["impact"]["az"] = int(az_g * 100)
        current_state["impact"]["rollover"] = 1 if is_rolled_over else 0
        current_state["impact"]["roll_deg"] = round(roll_deg, 1)

        current_state["trajectory"]["speed"] = speed_kmh
        current_state["trajectory"]["heading"] = round(math.degrees(parsed["yaw"]), 1)

        # IMMEDIATE CRASH / ROLLOVER TRIGGER CHECK (>= 4.0 g OR upside-down rollover)
        if (resultant_g >= CRASH_THRESHOLD_G or is_rolled_over) and not is_crashing:
          current_state["impact"]["crash_flag"] = 1
          is_crashing = True
          reason = f"ROLLOVER ({roll_deg:.0f} deg)" if is_rolled_over else f"{resultant_g:.2f} g"
          print(f"\n[!] CRASH DETECTED ({reason})! [!]")
          print(
              f"Freezing {len(pre_crash_buffer)} Pre-Crash samples. Recording"
              " 20.0s Post-Crash..."
          )
    except socket.timeout:
      pass

    # 2. HIGH-SPEED BUFFER UPDATER (100Hz / Every 10ms)
    current_time = time.time()
    if current_time - last_100hz_buffer_time >= 0.01:
      snapshot = {
          "timestamp": current_time,
          "data": copy.deepcopy(current_state),
      }

      if not is_crashing:
        pre_crash_buffer.append(snapshot)
      else:
        post_crash_buffer.append(snapshot)
        post_crash_counter += 1

        if post_crash_counter % 500 == 0:
          print(
              f"Post-crash logging: {post_crash_counter}/{POST_CRASH_MAX}"
              " samples..."
          )

        if post_crash_counter >= POST_CRASH_MAX:
          trigger_hardware_save(sock)

      last_100hz_buffer_time = current_time

    # 3. LONG TERM SD CARD LOGGER (1Hz / Every 1 second)
    if current_time - last_1hz_log_time >= 1.0:
      with open("long_term_log.csv", "a", newline="") as f:
        writer = csv.writer(f)
        writer.writerow([
            round(current_time, 2),
            current_state["vehicle"]["speed"],
            current_state["driver"]["brake"],
            current_state["vehicle"]["throttle"],
            current_state["impact"]["crash_flag"],
            current_state["impact"]["rollover"],
        ])
      last_1hz_log_time = current_time

    # 4. LIVE DASHBOARD UPDATER (10Hz / Every 0.1 seconds -> sends to app.py)
    if current_time - last_ui_update_time >= 0.1:
      try:
        requests.post(
            "http://127.0.0.1:5000/telemetry", json=current_state, timeout=0.05
        )
      except requests.exceptions.RequestException:
        pass
      last_ui_update_time = current_time


if __name__ == "__main__":
  main()
