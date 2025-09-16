#!/usr/bin/env python3
"""
Real-Time CCTV Server for Raspberry Pi Deployment
Continuous YOLO detection even when no clients are connected.
"""

import cv2
import base64
import time
import json
import threading
import argparse
from datetime import datetime
from flask import Flask
from flask_socketio import SocketIO, emit
from flask_cors import CORS
from ultralytics import YOLO
import socket

class RealTimeCCTVServer:
    def __init__(self, model_path, camera_source, port=3001):
        self.model_path = model_path
        self.camera_source = camera_source
        self.port = port

        # Flask + SocketIO
        self.app = Flask(__name__)
        self.app.config['SECRET_KEY'] = 'cctv_secret'
        CORS(self.app, origins="*")
        self.socketio = SocketIO(
            self.app,
            cors_allowed_origins="*",
            async_mode='threading',
            ping_timeout=60,
            ping_interval=25,
            transports=['websocket', 'polling']
        )

        # Camera / YOLO
        self.cap = None
        self.model = None
        self.is_streaming = False
        self.connected_clients = 0

        # Settings
        self.fps = 25
        self.resolution = (640, 480)
        self.jpeg_quality = 80
        self.detection_threshold = 0.5

        self.setup_routes()
        self.setup_events()

    def get_local_ip(self):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(("8.8.8.8", 80))
                return s.getsockname()[0]
        except:
            return "127.0.0.1"

    def setup_routes(self):
        @self.app.route('/')
        def index():
            local_ip = self.get_local_ip()
            return f"""
            <!DOCTYPE html>
            <html>
            <head>
                <title>Real-Time CCTV Server</title>
                <style>
                    body {{ font-family: Arial; background:#1a1a1a; color:white; padding:20px; }}
                    .container {{ max-width:600px; margin:0 auto; }}
                    .status {{ background:#2a2a2a; padding:20px; border-radius:8px; margin:10px 0; }}
                    .online {{ color:#4CAF50; }}
                    .code {{ background:#333; padding:10px; border-radius:4px; font-family:monospace; }}
                </style>
            </head>
            <body>
                <div class="container">
                    <h1>🎥 Real-Time CCTV Server</h1>
                    <div class="status">
                        <h2>Status: <span class="online">● ONLINE</span></h2>
                        <p><strong>IP:</strong> {local_ip}</p>
                        <p><strong>Port:</strong> {self.port}</p>
                        <p><strong>Clients:</strong> <span id="clients">{self.connected_clients}</span></p>
                    </div>
                    <div class="status">
                        <h2>📱 Mobile Connection</h2>
                        <div class="code">
                            IP: {local_ip}<br>
                            Port: {self.port}
                        </div>
                    </div>
                </div>
                <script src="https://cdnjs.cloudflare.com/ajax/libs/socket.io/4.0.1/socket.io.js"></script>
                <script>
                    const socket = io();
                    socket.on('client_count', (data) => {{
                        document.getElementById('clients').textContent = data.count;
                    }});
                </script>
            </body>
            </html>
            """

    def setup_events(self):
        @self.socketio.on('connect')
        def handle_connect():
            self.connected_clients += 1
            print(f'📱 Client connected! Total: {self.connected_clients}')
            emit('connection_status', {
                'connected': True,
                'message': 'Connected to CCTV server',
                'server_time': datetime.now().isoformat()
            })
            self.socketio.emit('client_count', {'count': self.connected_clients})

        @self.socketio.on('disconnect')
        def handle_disconnect():
            self.connected_clients = max(0, self.connected_clients - 1)
            print(f'📱 Client disconnected! Total: {self.connected_clients}')
            # No call to stop_streaming() here—detection keeps running
            self.socketio.emit('client_count', {'count': self.connected_clients})

        @self.socketio.on('ping')
        def handle_ping():
            emit('pong', {'timestamp': time.time()})

    def initialize_camera(self):
        try:
            if 'usb' in self.camera_source:
                camera_idx = int(self.camera_source.replace('usb', ''))
                self.cap = cv2.VideoCapture(camera_idx)
                if not self.cap.isOpened():
                    print(f'❌ Cannot open USB camera {camera_idx}')
                    return False
                self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, self.resolution[0])
                self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, self.resolution[1])
                self.cap.set(cv2.CAP_PROP_FPS, self.fps)
                self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                print(f'🎥 USB Camera {camera_idx} initialized')
                return True

            elif 'picamera' in self.camera_source:
                from picamera2 import Picamera2
                self.cap = Picamera2()
                config = self.cap.create_video_configuration(
                    main={"format": 'RGB888', "size": self.resolution}
                )
                self.cap.configure(config)
                self.cap.start()
                print('🎥 Pi Camera initialized')
                return True
            else:
                print(f'❌ Unknown camera source: {self.camera_source}')
                return False
        except Exception as e:
            print(f'❌ Camera initialization failed: {e}')
            return False

    def initialize_model(self):
        try:
            self.model = YOLO(self.model_path)
            print(f'🤖 YOLO model loaded: {self.model_path}')
            return True
        except Exception as e:
            print(f'❌ Model loading failed: {e}')
            return False

    def capture_frame(self):
        try:
            if 'picamera' in self.camera_source:
                return self.cap.capture_array()
            else:
                ret, frame = self.cap.read()
                return frame if ret else None
        except Exception as e:
            print(f'❌ Frame capture error: {e}')
            return None

    def process_frame(self, frame):
        try:
            results = self.model(frame, verbose=False)
            detections = results[0].boxes if len(results) > 0 else None
            has_detection = False
            max_confidence = 0.0
            if detections is not None and len(detections) > 0:
                for detection in detections:
                    conf = detection.conf.item()
                    if conf > self.detection_threshold:
                        has_detection = True
                        max_confidence = max(max_confidence, conf)
                        xyxy = detection.xyxy.cpu().numpy().squeeze().astype(int)
                        x1, y1, x2, y2 = xyxy
                        cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 0, 255), 2)
                        label = f'Smoke: {int(conf*100)}%'
                        cv2.putText(frame, label, (x1, y1-10),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 255), 2)
            return frame, has_detection, max_confidence
        except Exception as e:
            print(f'❌ Detection error: {e}')
            return frame, False, 0.0

    def encode_frame(self, frame):
        try:
            encode_params = [cv2.IMWRITE_JPEG_QUALITY, self.jpeg_quality]
            _, buffer = cv2.imencode('.jpg', frame, encode_params)
            return base64.b64encode(buffer).decode('utf-8')
        except Exception as e:
            print(f'❌ Frame encoding error: {e}')
            return None

    def streaming_loop(self):
        print(f'🚀 Continuous detection running (target FPS: {self.fps})')
        frame_interval = 1.0 / self.fps
        last_frame_time = 0
        frame_count = 0
        last_fps_time = time.time()

        while self.is_streaming:
            try:
                current_time = time.time()
                if current_time - last_frame_time < frame_interval:
                    time.sleep(0.001)
                    continue

                frame = self.capture_frame()
                if frame is None:
                    continue

                processed_frame, has_detection, confidence = self.process_frame(frame)
                encoded_frame = self.encode_frame(processed_frame)
                if encoded_frame is None:
                    continue

                frame_data = {
                    'type': 'camera_feed',
                    'timestamp': datetime.now().isoformat(),
                    'imageData': encoded_frame,
                    'hasDetection': has_detection,
                    'confidence': confidence,
                    'frameCount': frame_count
                }

                # Only emit if clients connected
                if self.connected_clients > 0:
                    self.socketio.emit('camera_feed', frame_data)

                if has_detection and confidence > 0.7:
                    alert_data = {
                        'type': 'smoke_detected',
                        'timestamp': datetime.now().isoformat(),
                        'confidence': confidence,
                        'imageData': encoded_frame
                    }
                    self.socketio.emit('smoke_detected', alert_data)
                    print(f'🚨 SMOKE DETECTED! Confidence: {confidence:.2f}')

                last_frame_time = current_time
                frame_count += 1

                if current_time - last_fps_time >= 5.0:
                    actual_fps = frame_count / (current_time - last_fps_time)
                    print(f'📊 Running at {actual_fps:.1f} FPS (Target: {self.fps})')
                    frame_count = 0
                    last_fps_time = current_time
            except Exception as e:
                print(f'❌ Detection loop error: {e}')
                time.sleep(0.1)

        print('🛑 Detection loop stopped')

    def start_streaming(self):
        if not self.is_streaming:
            self.is_streaming = True
            threading.Thread(target=self.streaming_loop, daemon=True).start()
            print('🎬 Continuous detection thread started')

    def stop_streaming(self):
        self.is_streaming = False

    def run(self):
        print('🔥 Initializing Real-Time CCTV Server...')
        if not self.initialize_model():
            return False
        if not self.initialize_camera():
            return False

        local_ip = self.get_local_ip()
        print(f'''
🎥 Real-Time CCTV Server Ready!
📡 Server: http://{local_ip}:{self.port}
⚡ FPS: {self.fps}  Resolution: {self.resolution[0]}x{self.resolution[1]}
   JPEG Quality: {self.jpeg_quality}%  Threshold: {self.detection_threshold}
''')

        # Start continuous detection immediately
        self.start_streaming()

        try:
            self.socketio.run(
                self.app,
                host='0.0.0.0',
                port=self.port,
                debug=False,
                use_reloader=False
            )
        except KeyboardInterrupt:
            print('\n🛑 Server stopped by user')
        except Exception as e:
            print(f'❌ Server error: {e}')
        finally:
            self.cleanup()

    def cleanup(self):
        self.stop_streaming()
        if self.cap:
            if 'picamera' in self.camera_source:
                self.cap.stop()
            else:
                self.cap.release()
        print('🧹 Cleanup completed')

def main():
    parser = argparse.ArgumentParser(description='Real-Time CCTV Server for Raspberry Pi')
    parser.add_argument('--model', required=True, help='Path to YOLO model (.pt file)')
    parser.add_argument('--camera', default='usb0', help='Camera source (usb0, usb1, picamera)')
    parser.add_argument('--port', type=int, default=3001, help='Server port')
    parser.add_argument('--fps', type=int, default=25, help='Target FPS')
    parser.add_argument('--resolution', default='640x480', help='Resolution (WxH)')
    parser.add_argument('--quality', type=int, default=80, help='JPEG quality (1-100)')
    parser.add_argument('--threshold', type=float, default=0.5, help='Detection threshold')
    args = parser.parse_args()

    try:
        width, height = map(int, args.resolution.split('x'))
        resolution = (width, height)
    except:
        print('❌ Invalid resolution. Use WIDTHxHEIGHT (e.g., 640x480)')
        return

    server = RealTimeCCTVServer(args.model, args.camera, args.port)
    server.fps = args.fps
    server.resolution = resolution
    server.jpeg_quality = args.quality
    server.detection_threshold = args.threshold
    server.run()

if __name__ == '__main__':
    main()
