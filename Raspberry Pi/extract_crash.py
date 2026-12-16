import spidev
import json
from cryptography.fernet import Fernet

class W25Q128Reader:
    def __init__(self, bus=1, device=0):
        self.spi = spidev.SpiDev()
        self.spi.open(bus, device)
        self.spi.max_speed_hz = 5000000
        self.spi.mode = 0

    def read_data(self, num_bytes):
        data = bytearray()
        addr = 0
        # Read in 256-byte chunks to avoid SPI buffer limits
        while len(data) < num_bytes:
            chunk_size = min(256, num_bytes - len(data))
            cmd = [0x03, (addr >> 16) & 0xFF, (addr >> 8) & 0xFF, addr & 0xFF]
            resp = self.spi.xfer2(cmd + [0x00] * chunk_size)
            data.extend(resp[4:])
            addr += chunk_size
        return bytes(data)

    def unlock_chip_for_next_test(self):
        # Clears Block Protect bits so you can run another crash test later
        self.spi.xfer2([0x06])
        self.spi.xfer2([0x01, 0x00])
        print("[INFO] Hardware write-protect cleared for future recordings.")

if __name__ == "__main__":
    print("=== eEDR W25Q128 HARDWARE EXTRACTOR ===")
    key_input = input("Paste Decryption Key: ").strip().encode('utf-8')
    byte_count = int(input("Enter total encrypted bytes written (from crash log): ").strip())

    reader = W25Q128Reader()
    raw_encrypted = reader.read_data(byte_count)

    try:
        cipher = Fernet(key_input)
        decrypted_json = cipher.decrypt(raw_encrypted).decode('utf-8')
        
        filename = "extracted_crash_event.json"
        with open(filename, "w") as f:
            f.write(decrypted_json)
        print(f"\n[SUCCESS] Data authenticated, decrypted, and saved to '{filename}'!")
        
        unlock = input("\nDo you want to unlock and clear write-protect on the W25Q128 now? (y/n): ")
        if unlock.lower() == 'y':
            reader.unlock_chip_for_next_test()
            
    except Exception as e:
        print(f"\n[ERROR] Decryption failed. Invalid key or corrupted flash sector: {e}")
    finally:
        reader.spi.close()
