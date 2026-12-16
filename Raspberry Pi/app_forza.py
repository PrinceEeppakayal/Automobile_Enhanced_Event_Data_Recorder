from flask import Flask, render_template, request, jsonify
import json
import time
import os
import math

app = Flask(__name__)

# Global dictionary to hold the latest telemetry data
latest_car_data = {
    "vehicle": {"speed": 0, "avg_speed": 0, "throttle": 0, "gear": 1},
    "driver": {"brake": 0, "pressure": 0, "steering": 0, "reaction": 0},
    "impact": {"crash_flag": 0, "ax": 0, "ay": 0, "az": 0, "rollover": 0, "roll_deg": 0},
    "trajectory": {"speed": 0, "heading": 0, "lat_disp": 0},
    "system": {"main_v": 0, "backup_v": 0, "temp": 0, "flag": 1}
}
start_time = time.time()

# Latch rollover once triggered during a crash so it stays CRITICAL on the UI even after the car settles
rollover_latched = False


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


# 1. Receiver: Gets data from edr_forza_plain_3.py
@app.route('/telemetry', methods=['POST'])
def telemetry():
    global latest_car_data, rollover_latched
    if request.json:
        latest_car_data = request.json
        impact = latest_car_data.get("impact", {})
        # Reset latch if a new clean session starts (crash_flag == 0 and rollover == 0)
        if impact.get("crash_flag", 0) == 0 and impact.get("rollover", 0) == 0:
            rollover_latched = False
        elif impact.get("rollover", 0) == 1 or abs(impact.get("roll_deg", 0)) > 90.0:
            rollover_latched = True
    return "OK", 200


# 2. Transmitter: Sends flattened data to the dashboard UI
@app.route('/data', methods=['GET'])
def get_data():
    global rollover_latched
    uptime = round(time.time() - start_time, 1)

    impact = latest_car_data.get("impact", {})
    ax_g = impact.get("ax", 0) / 100.0
    ay_g = impact.get("ay", 0) / 100.0
    az_g = impact.get("az", 0) / 100.0
    crash_active = impact.get("crash_flag", 0) == 1

    # Rollover triggers from explicit rollover flag, roll_deg > 90, vertical G > 2.0, or latched rollover state
    is_rollover = (
        rollover_latched
        or impact.get("rollover", 0) == 1
        or abs(impact.get("roll_deg", 0)) > 90.0
        or abs(az_g) > 2.0
    )
    if is_rollover:
        rollover_latched = True

    # Accurate 3D resultant severity & impact direction
    severity = round(math.sqrt(ax_g**2 + ay_g**2 + az_g**2), 3)
    if is_rollover:
        direction = "ROLLOVER"
    elif abs(ax_g) >= abs(ay_g):
        direction = "FRONT" if ax_g < 0 else "REAR"
    else:
        direction = "LEFT" if ay_g < 0 else "RIGHT"

    # Use actual brake pressure % if available, fallback to binary 100/0
    brake_val = latest_car_data["driver"].get("pressure", 0)
    if brake_val == 0 and latest_car_data["driver"].get("brake", 0) == 1:
        brake_val = 100

    flat_data = {
        "uptime": uptime,
        "speed": latest_car_data["vehicle"]["speed"],
        "throttle": latest_car_data["vehicle"]["throttle"],
        "brake": brake_val,
        "rpm": int(latest_car_data["vehicle"]["speed"] * 55),
        "gear": latest_car_data["vehicle"]["gear"],
        "steering": latest_car_data["driver"]["steering"],
        "yaw_rate": latest_car_data["trajectory"]["heading"] / 10.0,
        "ax": ax_g,
        "ay": ay_g,
        "az": az_g,
        "crash": crash_active,
        "severity": severity,
        "direction": direction,
        "rollover": is_rollover,
        "impact_x": ax_g,
        "impact_y": ay_g,
        "lat": 19.0760,
        "lng": 72.8777
    }
    return jsonify(flat_data)


# 3. Log Fetcher: Lists saved JSON crash records
@app.route('/logs')
def list_logs():
    files = [f for f in os.listdir('.') if f.endswith('.json') and (f.startswith('crash_event_') or f == 'W25Q128_FLASH_DUMP.json')]
    files.sort(reverse=True)
    return jsonify(files)


@app.route('/download/<filename>')
def download_log(filename):
    try:
        safe_name = os.path.basename(filename)
        with open(safe_name, 'r') as f:
            data = json.load(f)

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
    app.run(host='0.0.0.0', port=5000)
