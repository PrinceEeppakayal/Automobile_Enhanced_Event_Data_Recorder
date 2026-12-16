import can
import time
import json
import csv
import sys
from collections import deque
import copy
import requests
import struct
import spidev
from cryptography.fernet import Fernet

# --- SYSTEM CONFIGURATION ---
PRE_CRASH_MAX = 2000
POST_CRASH_MAX = 2000

pre_crash_buffer = deque(maxlen=PRE_CRASH_MAX)
post_crash_buffer = []

is_crashing = False
post_crash_counter = 0

# Timing tracking
last_1hz_log_time = 0
last_100hz_buffer_time = 0
last_ui_update_time = 0

# The "Current State" of the car
current_state = {
    "vehicle": {"speed": 0, "avg_speed": 0, "throttle": 0, "gear": 1},
    "driver": {"brake": 0, "pressure": 0, "steering": 0, "reaction": 0},
    "impact": {"crash_flag": 0, "ax": 0, "ay": 0, "az": 0},
    "trajectory": {"speed": 0, "heading": 0, "lat_disp": 0},
    "system": {"main_v": 0, "backup_v": 0, "temp": 0, "flag": 1}
}

# --- HELPER FUNCTIONS ---

def get_signed_int(raw_byte):
    """Converts a raw 8-bit byte back into a signed integer"""
    return struct.unpack('b', bytes([raw_byte]))[0]

class W25Q128:
    # bus=1 targets SPI1, device=0 targets SPI1 CS0 (Pin 11)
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
            if not (status & 0x01):  # Check BUSY bit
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
        # Sets Block Protect Bits (BP0, BP1, BP2) in the Status Register
        # This makes the memory read-only at the hardware level
        self.write_enable()
        self.spi.xfer2([0x01, 0x1C]) 
        self.wait_busy()

    def write_data(self, byte_data):
        self.chip_erase()  # Must erase cells to 0xFF before writing
        addr = 0
        # W25Q128 writes in 256-byte pages
        for i in range(0, len(byte_data), 256):
            page = byte_data[i:i+256]
            self.write_page(addr, list(page))
            addr += 256
            
def setup_csv():
    """Initializes the Long-Term 1Hz Log on the SD Card"""
    with open('long_term_log.csv', 'w', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(["Timestamp", "Speed_kmh", "Brake_Status", "Throttle_pct", "Crash_Status"])

def trigger_hardware_save(active_bus):
    """Encrypts data, saves to W25Q128 Flash, and hardware-locks the chip"""
    print("\n[!] 20.0-Second Post-Crash Window Complete!")
    print("Stitching Pre-Crash and Post-Crash timelines together...")
    
    full_crash_record = list(pre_crash_buffer) + post_crash_buffer
    payload = json.dumps(full_crash_record).encode('utf-8')
    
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
        print(f"[FATAL] SPI Hardware Failure: {e}")
    
    print(f"\n[SUCCESS] CRASH DATA LOCKED! Total encrypted bytes written: {len(encrypted_payload)}")
    print("================================================================")
    print(f"DECRYPTION KEY (SAVE THIS FOR DASHBOARD): {encryption_key.decode()}")
    print("================================================================")
    print("System entering Read-Only State. Hardware reboot required.")
    
    if active_bus is not None:
        active_bus.shutdown()
    sys.exit()
    
# --- MAIN LOOP ---

def main():
    global last_1hz_log_time, last_100hz_buffer_time, last_ui_update_time
    global is_crashing, post_crash_counter

    print("Connecting to CAN Bus...")
    try:
        bus = can.interface.Bus(channel='can0', interface='socketcan')
        print("EDR Online. Listening for vehicle data...")
    except OSError:
        print("[ERROR] CAN interface not found. Did you run the 'ip link' command?")
        sys.exit()
    
    setup_csv()

    while True:
        # 1. READ CAN MESSAGES (Wait up to 0.01s for a message)
        message = bus.recv(timeout=0.01)
        
        if message is not None:
            # --- NEW FIX: Ignore empty or malformed CAN frames ---
            if len(message.data) < 8:
                continue 
            # -----------------------------------------------------

            if message.arbitration_id == 0x101:
                current_state["vehicle"]["speed"] = message.data[0]
                current_state["vehicle"]["avg_speed"] = message.data[1]
        
        if message is not None:
            if message.arbitration_id == 0x101:
                current_state["vehicle"]["speed"] = message.data[0]
                current_state["vehicle"]["avg_speed"] = message.data[1]
                current_state["vehicle"]["throttle"] = message.data[2]
                current_state["vehicle"]["gear"] = message.data[3]
            
            elif message.arbitration_id == 0x102:
                current_state["driver"]["brake"] = message.data[0]
                current_state["driver"]["pressure"] = message.data[1]
                current_state["driver"]["steering"] = get_signed_int(message.data[2])
                current_state["driver"]["reaction"] = message.data[3]
                
            elif message.arbitration_id == 0x103:
                current_state["impact"]["crash_flag"] = message.data[0]
                current_state["impact"]["ax"] = get_signed_int(message.data[1])
                current_state["impact"]["ay"] = get_signed_int(message.data[2])
                current_state["impact"]["az"] = get_signed_int(message.data[3])
            
            elif message.arbitration_id == 0x104:
                current_state["trajectory"]["speed"] = message.data[0]
                current_state["trajectory"]["heading"] = message.data[1] * 2 
                current_state["trajectory"]["lat_disp"] = message.data[2]

            elif message.arbitration_id == 0x105:
                current_state["system"]["main_v"] = message.data[0]
                current_state["system"]["backup_v"] = message.data[1]
                current_state["system"]["temp"] = message.data[2]
                current_state["system"]["flag"] = message.data[3]
                
            # IMMEDIATE CRASH TRIGGER CHECK
            if current_state["impact"]["crash_flag"] == 1 and not is_crashing:
                is_crashing = True
                print("\n[!] CRASH DETECTED! [!]")
                print("Freezing Pre-Crash Buffer. Starting 20-second Post-Crash recording...")
                
        # 2. HIGH-SPEED BUFFER UPDATER (100Hz / Every 10ms)
        current_time = time.time()
        if current_time - last_100hz_buffer_time >= 0.01:
            snapshot = {"timestamp": current_time, "data": copy.deepcopy(current_state)}
            
            if not is_crashing:
                pre_crash_buffer.append(snapshot)
            else:
                post_crash_buffer.append(snapshot)
                post_crash_counter += 1
                
                if post_crash_counter >= POST_CRASH_MAX:
                    trigger_hardware_save(bus)
            
            last_100hz_buffer_time = current_time

        # 3. LONG TERM SD CARD LOGGER (1Hz / Every 1 second)
        if current_time - last_1hz_log_time >= 1.0:
            with open('long_term_log.csv', 'a', newline='') as f:
                writer = csv.writer(f)
                writer.writerow([
                    round(current_time, 2), 
                    current_state["vehicle"]["speed"], 
                    current_state["driver"]["brake"],
                    current_state["vehicle"]["throttle"],
                    current_state["impact"]["crash_flag"]
                ])
            last_1hz_log_time = current_time

        # 4. LIVE DASHBOARD UPDATER (10Hz / Every 0.1 seconds)
        if current_time - last_ui_update_time >= 0.1:
            try:
                requests.post('http://127.0.0.1:5000/telemetry', json=current_state, timeout=0.05)
            except requests.exceptions.RequestException:
                pass 
                
            last_ui_update_time = current_time

if __name__ == "__main__":
    main()
