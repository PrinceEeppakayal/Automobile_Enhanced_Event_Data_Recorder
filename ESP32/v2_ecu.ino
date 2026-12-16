#include <Wire.h>
#include <SPI.h>
#include <mcp_can.h>
#include <SoftwareSerial.h>
#include <TinyGPSPlus.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>

const int CS_PIN = 15;        
const int GPS_RX_PIN = 0;     
const int GPS_TX_PIN = 2;     

// ESP8266 note: GPIO0 (D3) and GPIO2 (D4) are boot-strap pins.
// The GPS TX line must idle HIGH during boot; if the board does not
// boot or keeps resetting, move the GPS to other free pins.

MCP_CAN CAN(CS_PIN);
TinyGPSPlus gps;
SoftwareSerial gpsSerial(GPS_RX_PIN, GPS_TX_PIN);
Adafruit_MPU6050 mpu;

// --- CAN SETTINGS ---
// Match the crystal on your MCP2515 module: 8 MHz -> MCP_8MHZ
// (most modules), 16 MHz -> MCP_16MHZ.
#define CAN_CLOCK MCP_8MHZ

bool canReady = false;
int sendFailures = 0;
unsigned long lastHeartbeat = 0;
unsigned long lastCANRetry = 0;

bool initCAN() {
  for (int attempt = 1; attempt <= 5; attempt++) {
    int rc = CAN.begin(MCP_ANY, CAN_500KBPS, CAN_CLOCK);
    if (rc != CAN_OK) {
      Serial.print(F("[ERR] CAN begin failed (code "));
      Serial.print(rc);
      Serial.println(F(") - check SPI/CS wiring and crystal size"));
      delay(200);
      continue;
    }
    if (CAN.setMode(MCP_NORMAL) != CAN_OK) {
      Serial.println(F("[ERR] CAN began but mode switch failed"));
      delay(200);
      continue;
    }
    Serial.println(F("[OK] CAN online at 500 kbps"));
    return true;
  }
  return false;
}

bool sendFrame(int id, const byte* data) {
  if (!canReady) return false;
  if (CAN.sendMsgBuf(id, 0, 8, data) != CAN_OK) {
    sendFailures++;
    return false;
  }
  return true;
}

int crash_counter = 0;
float speed_ms = 0.0;
float throttle_pct = 0.0;
float steer_deg = 0.0;
bool is_crashed = false;
unsigned long lastUpdate = 0;
unsigned long bootTime = 0;

void setup() {
  Serial.begin(115200);
  delay(1000);
  
  gpsSerial.begin(9600); 
  Wire.begin(4, 5); 
  
  if (!mpu.begin()) {
    Serial.println("⚠️ MPU6050 not found! Check I2C wiring.");
  } else {
    mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
  }

  canReady = initCAN();
  if (!canReady) {
    Serial.println(F("[ERROR] CAN not ready - frames will not reach the bus."));
  }
  
  bootTime = millis();
  lastUpdate = millis();
}

void loop() {
  while (gpsSerial.available() > 0) {
    gps.encode(gpsSerial.read());
  }

  unsigned long currentMillis = millis();
  float dt = (currentMillis - lastUpdate) / 1000.0; 

  if (dt >= 0.02) { // 50Hz Loop
    lastUpdate = currentMillis;

    float real_gx = 0.0, real_gy = 0.0, real_gz = 1.0;
    int temp_celsius = 35; 
    sensors_event_t a, g, temp;
    
    if (mpu.getEvent(&a, &g, &temp)) {
      real_gx = a.acceleration.x / 9.81;
      real_gy = a.acceleration.y / 9.81;
      real_gz = a.acceleration.z / 9.81;
      temp_celsius = (int)temp.temperature;
    }

    // Ignore sensor transients for the first 1.5 seconds after power-on
    if (currentMillis - bootTime > 1500) {
      if (abs(real_gx) > 3.0 || abs(real_gy) > 3.0) {
        crash_counter++;
        
        // Require 3 consecutive readings (60ms) above 3.0G to confirm a real impact
        if (crash_counter >= 3 && !is_crashed) {
          is_crashed = true;
          Serial.println("[CRASH DETECTED ON HARDWARE - 60ms SUSTAINED]");
        }
      } else {
        // If the reading drops back to normal, it was just a noise spike. Reset.
        crash_counter = 0; 
      }
    }

    if (is_crashed) {
      speed_ms = 0;
      throttle_pct = 0;
      steer_deg = 0;
    } else {
      throttle_pct += random(-5, 6);
      throttle_pct = constrain(throttle_pct, 10, 80);
      steer_deg += random(-3, 4);
      steer_deg = constrain(steer_deg, -15, 15);
      
      speed_ms += (throttle_pct / 100.0) * 2.0 * dt;
      if (speed_ms > (120.0 / 3.6)) speed_ms = 120.0 / 3.6; 
    }

    int final_speed = (int)(speed_ms * 3.6);
    if (gps.speed.isValid() && gps.speed.kmph() > 2.0) {
      final_speed = (int)gps.speed.kmph();
    }

    // Clamp values to safe int8_t bounds (-127 to 127) before casting
    int8_t packed_ax = (int8_t)constrain((int)(real_gx * 100), -127, 127);
    int8_t packed_ay = (int8_t)constrain((int)(real_gy * 100), -127, 127);
    int8_t packed_az = (int8_t)constrain((int)(real_gz * 100), -127, 127);

    byte msg1[8] = {(byte)final_speed, 60, (byte)throttle_pct, 4, 0, 0, 0, 0};
    sendFrame(0x101, msg1);

    byte msg2[8] = {0, 0, (int8_t)steer_deg, 15, 0, 0, 0, 0};
    sendFrame(0x102, msg2);

    byte msg3[8] = {is_crashed ? (byte)1 : (byte)0, (byte)packed_ax, (byte)packed_ay, (byte)packed_az, 0, 0, 0, 0};
    sendFrame(0x103, msg3);

    byte msg4[8] = {(byte)final_speed, 90, 0, 0, 0, 0, 0, 0};
    sendFrame(0x104, msg4);

    byte msg5[8] = {126, 42, (byte)temp_celsius, 1, 0, 0, 0, 0};
    sendFrame(0x105, msg5);
  }

  if (currentMillis - lastHeartbeat >= 2000) {
    lastHeartbeat = currentMillis;
    if (!canReady && currentMillis - lastCANRetry >= 5000) {
      lastCANRetry = currentMillis;
      canReady = initCAN();
    }
    Serial.print(F("[HB] uptime="));
    Serial.print(currentMillis / 1000);
    Serial.print(F("s canReady="));
    Serial.print(canReady ? 1 : 0);
    Serial.print(F(" sendFailures="));
    Serial.println(sendFailures);
  }
}