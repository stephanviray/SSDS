import os
import sys
import argparse
import glob
import time
import json
import base64
from datetime import datetime

import cv2
import numpy as np
from ultralytics import YOLO
import socketio # For WebSocket communication

# Initialize Socket.IO client
sio = socketio.Client()

# Socket.IO event handlers
@sio.event
def connect():
    print('✅ Connected to WebSocket server!')

@sio.event
def connect_error(error):
    print('❌ WebSocket connection failed:', error)

@sio.event
def disconnect():
    print('❌ Disconnected from WebSocket server')

def send_frame_to_websocket(frame, detections=None, camera_id="camera_1", location="Main Camera"):
    """Send frame and detections to WebSocket server"""
    try:
        # Convert frame to JPEG with reduced quality for better performance
        encode_param = [int(cv2.IMWRITE_JPEG_QUALITY), 80]
        _, buffer = cv2.imencode('.jpg', frame, encode_param)
        # Convert to base64
        image_base64 = base64.b64encode(buffer).decode('utf-8')
        
        # Prepare frame data
        frame_data = {
            'cameraId': camera_id,
            'location': location,
            'timestamp': datetime.now().isoformat(),
            'imageData': f'data:image/jpeg;base64,{image_base64}',
            'hasSmoke': False,
            'confidenceLevel': 0.0
        }

        # Add smoke detection data if available
        if detections and len(detections) > 0:
            max_conf = max([d.conf.item() for d in detections])
            if max_conf > 0.5:  # If smoke detected with high confidence
                frame_data.update({
                    'hasSmoke': True,
                    'confidenceLevel': max_conf,
                    'detectionTime': datetime.now().isoformat()
                })
        
        # Send to WebSocket server
        sio.emit('camera_frame', frame_data)
        
    except Exception as e:
        print('❌ Error sending frame:', str(e))

def main():
    # Parse command line arguments
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', help='Path to YOLO model file', required=True)
    parser.add_argument('--source', help='Camera source (usb0, picamera0)', required=True)
    parser.add_argument('--thresh', help='Detection threshold', default=0.5)
    parser.add_argument('--resolution', help='Resolution (e.g., 640x480)', default='640x480')
    parser.add_argument('--server', help='WebSocket server URL', default='http://localhost:3001')
    parser.add_argument('--camera-id', help='Camera ID', default='camera_1')
    parser.add_argument('--location', help='Camera location', default='Main Camera')
    parser.add_argument('--fps', help='Target streaming FPS', default=15, type=int)
    
    args = parser.parse_args()

    # Connect to WebSocket server
    try:
        sio.connect(args.server)
    except Exception as e:
        print('❌ Failed to connect to WebSocket server:', str(e))
        sys.exit(1)

    # Load YOLO model
    if not os.path.exists(args.model):
        print('❌ Model file not found:', args.model)
        sys.exit(1)
    
    model = YOLO(args.model, task='detect')
    labels = model.names

    # Setup camera
    if 'usb' in args.source:
        source_type = 'usb'
        camera_idx = int(args.source[3:])
        cap = cv2.VideoCapture(camera_idx)
    elif 'picamera' in args.source:
        source_type = 'picamera'
        from picamera2 import Picamera2
        cap = Picamera2()
    else:
        print('❌ Invalid camera source. Use usb0 or picamera0')
        sys.exit(1)

    # Set resolution
    resW, resH = map(int, args.resolution.split('x'))
    if source_type == 'usb':
        cap.set(3, resW)
        cap.set(4, resH)
    elif source_type == 'picamera':
        cap.configure(cap.create_video_configuration(main={"format": 'RGB888', "size": (resW, resH)}))
        cap.start()

    print(f'🎥 Camera initialized: {args.source}')
    print(f'📐 Resolution: {resW}x{resH}')
    print(f'🎯 Detection threshold: {args.thresh}')
    print(f'⚡ Target FPS: {args.fps}')

    # Calculate frame interval for target FPS
    frame_interval = 1.0 / args.fps
    last_frame_time = 0
    
    # Main detection loop
    while True:
        try:
            current_time = time.time()
            
            # Control FPS
            if current_time - last_frame_time < frame_interval:
                continue
                
            last_frame_time = current_time

            # Capture frame
            if source_type == 'usb':
                ret, frame = cap.read()
                if not ret or frame is None:
                    print('❌ Failed to get frame from camera')
                    break
            else:  # picamera
                frame = cap.capture_array()
                if frame is None:
                    print('❌ Failed to get frame from Picamera')
                    break

            # Run YOLO detection
            results = model(frame, verbose=False)
            detections = results[0].boxes
            
            # Process detections and draw boxes
            for detection in detections:
                conf = detection.conf.item()
                if conf > float(args.thresh):
                    classidx = int(detection.cls.item())
                    classname = labels[classidx]
                    
                    # Draw detection box
                    xyxy = detection.xyxy.cpu().numpy().squeeze().astype(int)
                    xmin, ymin, xmax, ymax = xyxy
                    cv2.rectangle(frame, (xmin,ymin), (xmax,ymax), (0,0,255), 2)
                    
                    # Draw label
                    label = f'Smoke: {int(conf*100)}%'
                    cv2.putText(frame, label, (xmin, ymin-10), 
                              cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0,0,255), 2)

            # Send frame to WebSocket (with or without detections)
            send_frame_to_websocket(
                frame, 
                detections,
                camera_id=args.camera_id,
                location=args.location
            )

            # Display frame locally
            cv2.imshow('YOLO Camera Stream', frame)
            
            # Handle keyboard input
            key = cv2.waitKey(1)
            if key == ord('q'):
                break

        except Exception as e:
            print('❌ Error in camera loop:', str(e))
            break

    # Cleanup
    if source_type == 'usb':
        cap.release()
    else:
        cap.stop()
    cv2.destroyAllWindows()
    sio.disconnect()

if __name__ == '__main__':
    main()