from flask import Flask, render_template, request, jsonify
import json
import time
import os

app = Flask(__name__)

# Global dictionary to hold the latest CAN bus data
latest_car_data = {
    "vehicle": {"speed": 0, "avg_speed": 0, "throttle": 0, "gear": 1},
    "driver": {"brake": 0, "pressure": 0, "steering": 0, "reaction": 0},
    "impact": {"crash_flag": 0, "ax": 0, "ay": 0, "az": 0},
    "trajectory": {"speed": 0, "heading": 0, "lat_disp": 0},
    "system": {"main_v": 0, "backup_v": 0, "temp": 0, "flag": 1}
}
start_time = time.time()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/report')
def generate_report():
    try:
        with open('W25Q128_FLASH_DUMP.json', 'r') as f:
            crash_data = json.load(f)
        impact_frame = crash_data[1999] if len(crash_data) > 1999 else crash_data[-1]
        return render_template('report.html', impact=impact_frame)
    except FileNotFoundError:
        return render_template('report.html', impact=None)

# 1. Receiver: Gets data from edr_main.py (CAN Bus)
@app.route('/telemetry', methods=['POST'])
def telemetry():
    global latest_car_data
    if request.json:
        latest_car_data = request.json
    return "OK", 200

# 2. Transmitter: Sends flattened data to the new dashboard UI
@app.route('/data', methods=['GET'])
def get_data():
    uptime = round(time.time() - start_time, 1)
    
    # Convert raw CAN data back to G-forces
    ax_g = latest_car_data["impact"]["ax"] / 100.0
    ay_g = latest_car_data["impact"]["ay"] / 100.0
    az_g = latest_car_data["impact"]["az"] / 100.0
    crash_active = latest_car_data["impact"]["crash_flag"] == 1
    
    flat_data = {
        "uptime": uptime,
        "speed": latest_car_data["vehicle"]["speed"],
        "throttle": latest_car_data["vehicle"]["throttle"],
        "brake": 100 if latest_car_data["driver"]["brake"] == 1 else 0,
        "rpm": latest_car_data["vehicle"]["speed"] * 55, # Simulating RPM based on speed
        "gear": latest_car_data["vehicle"]["gear"],
        "steering": latest_car_data["driver"]["steering"],
        "yaw_rate": latest_car_data["trajectory"]["heading"] / 10.0, 
        "ax": ax_g,
        "ay": ay_g,
        "az": az_g,
        "crash": crash_active,
        "severity": (abs(ax_g) + abs(ay_g)),
        "direction": "FRONT" if ax_g < 0 else "REAR",
        "rollover": abs(az_g) > 2.0,
        "impact_x": ax_g,
        "impact_y": ay_g,
        "lat": 19.0760, 
        "lng": 72.8777
    }
    return jsonify(flat_data)

# 3. Log Fetcher: Makes the "Fetch Records" button work
@app.route('/logs')
def list_logs():
    if os.path.exists('W25Q128_FLASH_DUMP.json'):
        return jsonify(['W25Q128_FLASH_DUMP.json'])
    return jsonify([])

@app.route('/download/<filename>')
def download_log(filename):
    try:
        with open(filename, 'r') as f:
            data = json.load(f)
        
        # Map the nested JSON into a format the Chart.js replay graph can read
        mapped_log = []
        for entry in data:
            c = entry["data"]
            mapped_log.append({
                "ax": c["impact"]["ax"] / 100.0,
                "ay": c["impact"]["ay"] / 100.0,
                "az": c["impact"]["az"] / 100.0
            })
        return jsonify(mapped_log)
    except Exception:
        return jsonify([])

if __name__ == '__main__':
    # SocketIO is no longer needed, using native Flask HTTP server
    app.run(host='0.0.0.0', port=5000)
