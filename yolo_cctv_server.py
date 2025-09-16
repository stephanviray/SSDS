#!/usr/bin/env python3
"""
YOLO CCTV Server for Raspberry Pi
Real-time smoke detection with WebSocket streaming
Run this on your Raspberry Pi and connect from mobile app
"""

import os
import sys
import argparse
import time
import json
import base64
import socket
import threading
from datetime import datetime

import cv2
import numpy as np
from ultralytics import YOLO
from flask import Flask, render_template_string
from flask_socketio import SocketIO, emit
from flask_cors import CORS

class YOLOCCTVServer:
    def __init__(self, model_path, camera_source, host='0.0.0.0', port=3001):
        self.model_path = model_path
        self.camera_source = camera_source
        self.host = host
        self.port = port
        
        # Initialize Flask app and SocketIO
        self.app = Flask(__name__)
        self.app.config['SECRET_KEY'] = 'cctv_secret_key'
        CORS(self.app)
        self.socketio = SocketIO(
            self.app, 
            cors_allowed_origins="*", 
            async_mode='threading',
            transports=['websocket', 'polling'],
            logger=False,
            engineio_logger=False
        )
        
        # Camera and detection variables
        self.cap = None
        self.model = None
        self.labels = None
        self.is_streaming = False
        self.connected_clients = set()
        
        # Performance settings
        self.fps = 20
        self.resolution = (640, 480)
        self.detection_threshold = 0.5
        self.jpeg_quality = 85
        
        # Detection cooldown to prevent spam
        self.last_smoke_detection = 0
        self.smoke_cooldown = 2.0  # seconds
        
        self.setup_routes()
        self.setup_events()
        
    def get_local_ip(self):
        """Get the local IP address of this device"""
        try:
            # Connect to a remote server to get local IP
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(("8.8.8.8", 80))
                return s.getsockname()[0]
        except:
            return "127.0.0.1"
    
    def setup_routes(self):
        """Setup Flask routes"""
        @self.app.route('/')
        def index():
            local_ip = self.get_local_ip()
            return render_template_string("""
            <!DOCTYPE html>
            <html>
            <head>
                <title>YOLO CCTV Server</title>
                <style>
                    body { font-family: Arial; margin: 40px; background: #1a1a1a; color: white; }
                    .container { max-width: 800px; margin: 0 auto; }
                    .status { padding: 20px; background: #2a2a2a; border-radius: 8px; margin: 20px 0; }
                    .green { color: #4CAF50; }
                    .red { color: #f44336; }
                    .code { background: #333; padding: 10px; border-radius: 4px; font-family: monospace; }
                    h1 { color: #4CAF50; }
                </style>
            </head>
            <body>
                <div class="container">
                    <h1>🎥 YOLO CCTV Server</h1>
                    <div class="status">
                        <h2>Server Status</h2>
                        <p><strong>Local IP:</strong> {{ local_ip }}</p>
                        <p><strong>Port:</strong> {{ port }}</p>
                        <p><strong>Status:</strong> <span class="green">● ONLINE</span></p>
                        <p><strong>Connected Clients:</strong> <span id="clients">0</span></p>
                    </div>
                    
                    <div class="status">
                        <h2>📱 Connect from Mobile App</h2>
                        <p>Add this camera in your mobile app:</p>
                        <div class="code">
                            IP Address: {{ local_ip }}<br>
                            Port: {{ port }}<br>
                            WebSocket URL: ws://{{ local_ip }}:{{ port }}
                        </div>
                    </div>
                    
                    <div class="status">
                        <h2>🔧 Camera Settings</h2>
                        <p><strong>Resolution:</strong> {{ resolution }}</p>
                        <p><strong>FPS:</strong> {{ fps }}</p>
                        <p><strong>Detection Threshold:</strong> {{ threshold }}</p>
                    </div>
                </div>
                
                <script src="https://cdnjs.cloudflare.com/ajax/libs/socket.io/4.0.1/socket.io.js"></script>
                <script>
                    const socket = io();
                    socket.on('client_count', function(data) {
                        document.getElementById('clients').textContent = data.count;
                    });
                </script>
            </body>
            </html>
            """, 
            local_ip=local_ip, 
            port=self.port,
            resolution=f"{self.resolution[0]}x{self.resolution[1]}",
            fps=self.fps,
            threshold=self.detection_threshold
            )
    
    def setup_events(self):
        """Setup SocketIO events"""
        @self.socketio.on('connect')
        def handle_connect():
            client_id = str(id(request if 'request' in globals() else 'unknown'))
            self.connected_clients.add(client_id)
            print(f'📱 Client connected: {client_id} (Total: {len(self.connected_clients)})')
            
            # Send immediate connection confirmation
            self.socketio.emit('connection_status', {'connected': True, 'message': 'Connected to CCTV server'})
            
            # Start streaming if this is the first client
            if len(self.connected_clients) == 1 and not self.is_streaming:
                self.start_streaming()
            
            # Broadcast client count
            self.socketio.emit('client_count', {'count': len(self.connected_clients)})
        
        @self.socketio.on('disconnect')
        def handle_disconnect():
            client_id = str(id(request if 'request' in globals() else 'unknown'))
            self.connected_clients.discard(client_id)
            print(f'📱 Client disconnected: {client_id} (Total: {len(self.connected_clients)})')
            
            # Stop streaming if no clients
            if len(self.connected_clients) == 0:
                self.stop_streaming()
            
            # Broadcast client count
            self.socketio.emit('client_count', {'count': len(self.connected_clients)})
        
        @self.socketio.on('get_frame')
        def handle_get_frame():
            """Handle request for a single frame (for previews)"""
            if self.cap and self.cap.isOpened():
                ret, frame = self.cap.read()
                if ret:
                    frame_data = self.encode_frame(frame)
                    emit('frame_response', frame_data)
    
    def initialize_camera(self):
        """Initialize camera based on source type"""
        try:
            if 'usb' in self.camera_source:
                camera_idx = int(self.camera_source.replace('usb', ''))
                self.cap = cv2.VideoCapture(camera_idx)
                if self.cap.isOpened():
                    self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, self.resolution[0])
                    self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, self.resolution[1])
                    self.cap.set(cv2.CAP_PROP_FPS, self.fps)
                    print(f'🎥 USB Camera {camera_idx} initialized')
                    return True
            
            elif 'picamera' in self.camera_source:
                try:
                    from picamera2 import Picamera2
                    self.cap = Picamera2()
                    config = self.cap.create_video_configuration(
                        main={"format": 'RGB888', "size": self.resolution}
                    )
                    self.cap.configure(config)
                    self.cap.start()
                    print('🎥 Pi Camera initialized')
                    return True
                except ImportError:
                    print('❌ Picamera2 not available. Install with: pip install picamera2')
                    return False
            
            else:
                print(f'❌ Unknown camera source: {self.camera_source}')
                return False
                
        except Exception as e:
            print(f'❌ Camera initialization failed: {e}')
            return False
        
        return False
    
    def initialize_model(self):
        """Initialize YOLO model"""
        try:
            if not os.path.exists(self.model_path):
                print(f'❌ Model file not found: {self.model_path}')
                return False
            
            self.model = YOLO(self.model_path)
            self.labels = self.model.names
            print(f'🤖 YOLO model loaded: {self.model_path}')
            return True
            
        except Exception as e:
            print(f'❌ Model initialization failed: {e}')
            return False
    
    def encode_frame(self, frame, detections=None):
        """Encode frame to base64 with detection overlay"""
        try:
            # Draw detection boxes if any
            if detections is not None:
                for detection in detections:
                    conf = detection.conf.item()
                    if conf > self.detection_threshold:
                        classidx = int(detection.cls.item())
                        classname = self.labels[classidx] if self.labels else 'Object'
                        
                        # Draw bounding box
                        xyxy = detection.xyxy.cpu().numpy().squeeze().astype(int)
                        xmin, ymin, xmax, ymax = xyxy
                        cv2.rectangle(frame, (xmin, ymin), (xmax, ymax), (0, 0, 255), 2)
                        
                        # Draw label
                        label = f'{classname}: {int(conf*100)}%'
                        label_size = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2)[0]
                        cv2.rectangle(frame, (xmin, ymin-label_size[1]-10), 
                                    (xmin+label_size[0], ymin), (0, 0, 255), -1)
                        cv2.putText(frame, label, (xmin, ymin-5), 
                                  cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
            
            # Encode to JPEG
            encode_param = [int(cv2.IMWRITE_JPEG_QUALITY), self.jpeg_quality]
            _, buffer = cv2.imencode('.jpg', frame, encode_param)
            image_base64 = base64.b64encode(buffer).decode('utf-8')
            
            return {
                'type': 'camera_feed',
                'timestamp': datetime.now().isoformat(),
                'imageData': image_base64,
                'hasDetection': detections is not None and len(detections) > 0,
                'resolution': f"{frame.shape[1]}x{frame.shape[0]}"
            }
            
        except Exception as e:
            print(f'❌ Frame encoding error: {e}')
            return None
    
    def detection_loop(self):
        """Main detection and streaming loop"""
        frame_interval = 1.0 / self.fps
        last_frame_time = 0
        
        print(f'🚀 Starting detection loop (FPS: {self.fps})')
        
        while self.is_streaming:
            try:
                current_time = time.time()
                
                # Control FPS
                if current_time - last_frame_time < frame_interval:
                    time.sleep(0.01)  # Small sleep to prevent busy waiting
                    continue
                
                last_frame_time = current_time
                
                # Capture frame
                if 'picamera' in self.camera_source:
                    frame = self.cap.capture_array()
                else:
                    ret, frame = self.cap.read()
                    if not ret or frame is None:
                        print('❌ Failed to capture frame')
                        break
                
                # Skip if no clients connected
                if len(self.connected_clients) == 0:
                    continue
                
                # Run YOLO detection
                results = self.model(frame, verbose=False)
                detections = results[0].boxes if len(results) > 0 else None
                
                # Check for smoke detection
                smoke_detected = False
                if detections is not None and len(detections) > 0:
                    for detection in detections:
                        conf = detection.conf.item()
                        if conf > self.detection_threshold:
                            smoke_detected = True
                            
                            # Send smoke alert (with cooldown)
                            if current_time - self.last_smoke_detection > self.smoke_cooldown:
                                self.send_smoke_alert(frame, detection)
                                self.last_smoke_detection = current_time
                            break
                
                # Encode and send frame
                frame_data = self.encode_frame(frame, detections)
                if frame_data:
                    self.socketio.emit('camera_feed', frame_data)
                
            except Exception as e:
                print(f'❌ Detection loop error: {e}')
                time.sleep(1)  # Wait before retrying
        
        print('🛑 Detection loop stopped')
    
    def send_smoke_alert(self, frame, detection):
        """Send smoke detection alert"""
        try:
            conf = detection.conf.item()
            classidx = int(detection.cls.item())
            classname = self.labels[classidx] if self.labels else 'Smoke'
            
            # Encode frame for alert
            encode_param = [int(cv2.IMWRITE_JPEG_QUALITY), 90]  # Higher quality for alerts
            _, buffer = cv2.imencode('.jpg', frame, encode_param)
            image_base64 = base64.b64encode(buffer).decode('utf-8')
            
            alert_data = {
                'type': 'smoke_detected',
                'timestamp': datetime.now().isoformat(),
                'confidence': conf,
                'class_name': classname,
                'imageData': image_base64,
                'camera_id': 'pi_camera',
                'location': 'Raspberry Pi Camera'
            }
            
            self.socketio.emit('smoke_detected', alert_data)
            print(f'🚨 SMOKE DETECTED! Confidence: {conf:.2f}')
            
        except Exception as e:
            print(f'❌ Error sending smoke alert: {e}')
    
    def start_streaming(self):
        """Start the camera streaming"""
        if self.is_streaming:
            return
        
        self.is_streaming = True
        self.detection_thread = threading.Thread(target=self.detection_loop, daemon=True)
        self.detection_thread.start()
        print('🎬 Streaming started')
    
    def stop_streaming(self):
        """Stop the camera streaming"""
        self.is_streaming = False
        print('⏹️ Streaming stopped')
    
    def run(self):
        """Start the CCTV server"""
        print('🔥 Initializing YOLO CCTV Server...')
        
        # Initialize components
        if not self.initialize_model():
            return False
        
        if not self.initialize_camera():
            return False
        
        # Get and display connection info
        local_ip = self.get_local_ip()
        print(f'''
🎥 YOLO CCTV Server Ready!
📡 Server URL: http://{local_ip}:{self.port}
📱 Mobile App Connection:
   IP Address: {local_ip}
   Port: {self.port}
   WebSocket: ws://{local_ip}:{self.port}

🔧 Settings:
   Resolution: {self.resolution[0]}x{self.resolution[1]}
   FPS: {self.fps}
   Detection Threshold: {self.detection_threshold}

🌐 Open http://{local_ip}:{self.port} in your browser for status
Press Ctrl+C to stop the server
        ''')
        
        try:
            # Start the server
            self.socketio.run(self.app, host=self.host, port=self.port, debug=False)
        except KeyboardInterrupt:
            print('\n🛑 Server stopped by user')
        except Exception as e:
            print(f'❌ Server error: {e}')
        finally:
            # Cleanup
            self.cleanup()
        
        return True
    
    def cleanup(self):
        """Clean up resources"""
        self.stop_streaming()
        if self.cap:
            if 'picamera' in self.camera_source:
                self.cap.stop()
            else:
                self.cap.release()
        cv2.destroyAllWindows()
        print('🧹 Cleanup completed')

def main():
    parser = argparse.ArgumentParser(description='YOLO CCTV Server for Raspberry Pi')
    parser.add_argument('--model', required=True, help='Path to YOLO model file (.pt)')
    parser.add_argument('--camera', default='usb0', help='Camera source: usb0, usb1, picamera')
    parser.add_argument('--host', default='0.0.0.0', help='Server host address')
    parser.add_argument('--port', type=int, default=3001, help='Server port')
    parser.add_argument('--fps', type=int, default=20, help='Streaming FPS')
    parser.add_argument('--resolution', default='640x480', help='Camera resolution (WxH)')
    parser.add_argument('--threshold', type=float, default=0.5, help='Detection threshold')
    parser.add_argument('--quality', type=int, default=85, help='JPEG quality (1-100)')
    
    args = parser.parse_args()
    
    # Parse resolution
    try:
        width, height = map(int, args.resolution.split('x'))
        resolution = (width, height)
    except:
        print('❌ Invalid resolution format. Use WIDTHxHEIGHT (e.g., 640x480)')
        return
    
    # Create and configure server
    server = YOLOCCTVServer(args.model, args.camera, args.host, args.port)
    server.fps = args.fps
    server.resolution = resolution
    server.detection_threshold = args.threshold
    server.jpeg_quality = args.quality
    
    # Start server
    server.run()

if __name__ == '__main__':
    main()
