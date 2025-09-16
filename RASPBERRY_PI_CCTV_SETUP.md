# 🎥 Raspberry Pi CCTV Setup Guide

Transform your Raspberry Pi 5 into a professional CCTV server with real-time smoke detection!

## 📋 Prerequisites

### Hardware Requirements
- **Raspberry Pi 5** (recommended) or Pi 4
- **USB Camera** or **Pi Camera Module**
- **MicroSD Card** (32GB+ recommended)
- **Network Connection** (WiFi or Ethernet)

### Software Requirements
- **Raspberry Pi OS** (latest version)
- **Python 3.8+**
- **Your trained YOLO model** (`.pt` file)

## 🚀 Quick Setup

### 1. Install Dependencies on Raspberry Pi

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Python dependencies
pip install flask flask-socketio flask-cors ultralytics opencv-python

# For Pi Camera support (optional)
pip install picamera2

# Install additional system packages
sudo apt install python3-opencv -y
```

### 2. Copy Files to Raspberry Pi

Upload these files to your Raspberry Pi:
- `yolo_cctv_server.py` (main server script)
- Your YOLO model file (e.g., `best.pt`)

```bash
# Create project directory
mkdir ~/cctv-server
cd ~/cctv-server

# Copy your files here
# Example: scp yolo_cctv_server.py pi@192.168.1.100:~/cctv-server/
```

### 3. Start the CCTV Server

```bash
# Basic USB camera setup
python3 yolo_cctv_server.py --model best.pt --camera usb0

# Pi Camera setup
python3 yolo_cctv_server.py --model best.pt --camera picamera

# Custom settings
python3 yolo_cctv_server.py \
  --model best.pt \
  --camera usb0 \
  --fps 20 \
  --resolution 640x480 \
  --threshold 0.5 \
  --port 3001
```

### 4. Find Your Raspberry Pi IP Address

```bash
# Get IP address
hostname -I
# or
ip addr show wlan0 | grep inet
```

## 📱 Connect from Mobile App

### Method 1: Manual Connection
1. Open your mobile app
2. Go to "Add Camera"
3. Enter Raspberry Pi IP address
4. Port: 3001
5. Tap "Connect"

### Method 2: Network Scan
1. Open your mobile app
2. Go to "Add Camera"
3. Tap "Scan for CCTV Devices"
4. Select your Raspberry Pi from the list

## 🔧 Configuration Options

### Command Line Arguments

| Option | Description | Default | Example |
|--------|-------------|---------|---------|
| `--model` | Path to YOLO model | Required | `best.pt` |
| `--camera` | Camera source | `usb0` | `usb0`, `usb1`, `picamera` |
| `--host` | Server host | `0.0.0.0` | `0.0.0.0` |
| `--port` | Server port | `3001` | `3001` |
| `--fps` | Streaming FPS | `20` | `15`, `20`, `30` |
| `--resolution` | Camera resolution | `640x480` | `320x240`, `1280x720` |
| `--threshold` | Detection threshold | `0.5` | `0.3`, `0.7` |
| `--quality` | JPEG quality | `85` | `70`, `90` |

### Example Configurations

#### High Performance (Pi 5)
```bash
python3 yolo_cctv_server.py \
  --model best.pt \
  --camera usb0 \
  --fps 30 \
  --resolution 1280x720 \
  --threshold 0.6 \
  --quality 90
```

#### Low Power (Pi 4)
```bash
python3 yolo_cctv_server.py \
  --model best.pt \
  --camera usb0 \
  --fps 15 \
  --resolution 480x360 \
  --threshold 0.5 \
  --quality 75
```

#### Pi Camera Module
```bash
python3 yolo_cctv_server.py \
  --model best.pt \
  --camera picamera \
  --fps 25 \
  --resolution 640x480
```

## 🌐 Network Setup

### Static IP (Recommended)
Set a static IP for your Raspberry Pi:

```bash
# Edit network config
sudo nano /etc/dhcpcd.conf

# Add these lines:
interface wlan0
static ip_address=192.168.1.100/24
static routers=192.168.1.1
static domain_name_servers=192.168.1.1 8.8.8.8
```

### Port Forwarding (External Access)
To access from outside your network:
1. Forward port 3001 on your router
2. Use your public IP address
3. **Security Warning**: Only do this if you understand the risks!

## 🔄 Auto-Start Setup

### Create SystemD Service

```bash
# Create service file
sudo nano /etc/systemd/system/cctv-server.service
```

Add this content:
```ini
[Unit]
Description=YOLO CCTV Server
After=network.target

[Service]
Type=simple
User=pi
WorkingDirectory=/home/pi/cctv-server
ExecStart=/usr/bin/python3 yolo_cctv_server.py --model best.pt --camera usb0
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Enable the service:
```bash
# Enable and start
sudo systemctl enable cctv-server.service
sudo systemctl start cctv-server.service

# Check status
sudo systemctl status cctv-server.service
```

## 📊 Monitoring

### Server Status
Visit `http://YOUR_PI_IP:3001` in a web browser to see:
- Server status
- Connected clients
- Camera settings
- Connection instructions

### Logs
```bash
# View server logs
sudo journalctl -u cctv-server.service -f

# Or if running manually
python3 yolo_cctv_server.py --model best.pt --camera usb0
```

## 🛠️ Troubleshooting

### Camera Issues
```bash
# List USB cameras
lsusb | grep -i camera

# Test camera
python3 -c "import cv2; cap=cv2.VideoCapture(0); print('Camera works!' if cap.isOpened() else 'Camera failed')"

# Pi Camera test
libcamera-hello --timeout 5000
```

### Network Issues
```bash
# Check if port is open
netstat -tlnp | grep 3001

# Test from another device
curl http://PI_IP:3001

# Check firewall
sudo ufw status
```

### Performance Issues
```bash
# Monitor CPU/RAM
htop

# Check temperature
vcgencmd measure_temp

# Reduce resolution/FPS if overheating
```

### Model Issues
```bash
# Verify model file
python3 -c "from ultralytics import YOLO; YOLO('best.pt')"

# Test inference
python3 -c "
from ultralytics import YOLO
import cv2
model = YOLO('best.pt')
cap = cv2.VideoCapture(0)
ret, frame = cap.read()
results = model(frame)
print('Model works!')
"
```

## 🔥 Features

### Real-Time Streaming
- **Live video feed** to mobile app
- **Configurable FPS** (15-30 FPS)
- **Multiple resolution** support
- **Low latency** WebSocket streaming

### Smoke Detection
- **YOLO-based detection** with custom models
- **Confidence threshold** filtering
- **Real-time alerts** to mobile app
- **Detection cooldown** to prevent spam

### Network Features
- **Auto-discovery** from mobile app
- **Multiple client** support
- **Status monitoring** via web interface
- **Automatic reconnection**

### Performance Optimization
- **Adaptive quality** based on network
- **Efficient encoding** (JPEG compression)
- **Smart buffering** and frame dropping
- **Resource monitoring**

## 📞 Support

### Common IP Ranges
- **192.168.1.x** (most home routers)
- **192.168.0.x** (some routers)
- **10.0.0.x** (some networks)

### Default Ports
- **3001** - CCTV server
- **22** - SSH (for setup)
- **80** - HTTP (web interface)

### Mobile App Connection
1. **Same Network**: Use local IP (192.168.1.x)
2. **Android Emulator**: Use 10.0.2.2 if running on same PC
3. **External Access**: Use public IP with port forwarding

---

🎉 **Your Raspberry Pi is now a professional CCTV server!**

Connect from your mobile app and enjoy real-time surveillance with AI smoke detection.
