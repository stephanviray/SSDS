import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { WebView } from 'react-native-webview';
import notificationService from '../services/NotificationService';

const WebViewCameraStream = ({ camera, isVisible = true }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [streamFPS, setStreamFPS] = useState(0);
  const [smokeDetected, setSmokeDetected] = useState(false);
  const webViewRef = useRef(null);

  if (!camera || !isVisible) {
    return null;
  }

  // Get camera connection details
  const cameraIP = camera.ip || camera.ipAddress || camera.ip_address;
  const cameraPort = camera.port || 3001;
  
  // Debug: Log camera details
  console.log('📷 WebViewCameraStream - Camera Details:', {
    cameraIP,
    cameraPort,
    cameraName: camera.name,
    fullCamera: camera
  });
  
  if (!cameraIP) {
    console.error('❌ No camera IP address found');
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>No camera IP address found</Text>
      </View>
    );
  }

  const socketUrl = `http://${cameraIP}:${cameraPort}`;
  console.log('🔌 Attempting to connect to Socket.IO at:', socketUrl);

  // HTML with Socket.IO client for camera streaming
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
      <script src="https://cdn.socket.io/4.7.2/socket.io.min.js"></script>
      <style>
        body { 
          margin: 0; 
          padding: 0; 
          background: #000; 
          width: 100vw; 
          height: 100vh; 
          overflow: hidden;
          display: flex;
          flex-direction: column;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
        }
        #header {
          background: linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.7) 100%);
          color: white;
          padding: 16px 20px;
          display: flex;
          justify-content: flex-end;
          align-items: center;
          position: relative;
          z-index: 10;
          box-shadow: 0 2px 10px rgba(0,0,0,0.3);
        }
        #status {
          display: flex;
          align-items: center;
          gap: 10px;
          background: rgba(255,255,255,0.1);
          padding: 8px 12px;
          border-radius: 20px;
          backdrop-filter: blur(10px);
        }
        #statusDot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #f44336;
          box-shadow: 0 0 8px rgba(244, 67, 54, 0.5);
          transition: all 0.3s ease;
        }
        #statusDot.connected {
          background: #4caf50;
          box-shadow: 0 0 8px rgba(76, 175, 80, 0.5);
        }
        #fpsCounter {
          font-size: 14px;
          font-weight: 500;
          color: #fff;
        }
        #videoContainer {
          flex: 1;
          display: flex;
          justify-content: center;
          align-items: center;
          position: relative;
          background: radial-gradient(circle at center, #111 0%, #000 100%);
          padding: 10px;
        }
        #videoElement {
          width: 100%;
          height: 100%;
          object-fit: contain;
          border-radius: 12px;
          box-shadow: 0 8px 32px rgba(0,0,0,0.6);
          transition: all 0.3s ease;
        }
        #videoElement:hover {
          box-shadow: 0 12px 40px rgba(0,0,0,0.8);
        }
        #smokeAlert {
          position: absolute;
          top: 30px;
          left: 20px;
          right: 20px;
          background: linear-gradient(135deg, #f44336 0%, #d32f2f 100%);
          color: white;
          padding: 16px 20px;
          border-radius: 12px;
          text-align: center;
          font-weight: bold;
          font-size: 16px;
          display: none;
          box-shadow: 0 8px 24px rgba(244, 67, 54, 0.4);
          border: 2px solid rgba(255,255,255,0.2);
          animation: smokeAlertPulse 1s ease-in-out infinite alternate;
        }
        @keyframes smokeAlertPulse {
          from { transform: scale(1); }
          to { transform: scale(1.02); }
        }
        #loadingText {
          color: #999;
          font-family: inherit;
          text-align: center;
          font-size: 16px;
          font-weight: 500;
          padding: 20px;
          background: rgba(255,255,255,0.05);
          border-radius: 12px;
          border: 1px dashed rgba(255,255,255,0.2);
          margin: 20px;
        }
        #footer {
          background: linear-gradient(0deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.7) 100%);
          color: #ccc;
          padding: 12px 20px;
          text-align: center;
          font-size: 13px;
          position: relative;
          z-index: 10;
          border-top: 1px solid rgba(255,255,255,0.1);
        }
        
        /* Mobile optimizations */
        @media (max-width: 768px) {
          #header {
            padding: 12px 16px;
          }
          #status {
            padding: 6px 10px;
          }
          #fpsCounter {
            font-size: 13px;
          }
          #videoContainer {
            padding: 8px;
          }
          #smokeAlert {
            top: 20px;
            left: 16px;
            right: 16px;
            padding: 12px 16px;
            font-size: 15px;
          }
          #loadingText {
            font-size: 15px;
            margin: 16px;
          }
        }
        
        /* Landscape mode optimizations */
        @media (orientation: landscape) {
          #videoElement {
            max-height: calc(100vh - 120px);
          }
        }
      </style>
    </head>
    <body>
      <div id="header">
        <div id="status">
          <div id="statusDot"></div>
          <div id="fpsCounter">0 FPS</div>
        </div>
      </div>
      
      <div id="videoContainer">
        <img id="videoElement" style="display: none;" />
        <div id="loadingText">Connecting to camera...</div>
        <div id="smokeAlert">🔥 SMOKE DETECTED!</div>
      </div>
      
      <div id="footer">
        ${socketUrl}
      </div>

      <script>
        const videoElement = document.getElementById('videoElement');
        const loadingText = document.getElementById('loadingText');
        const statusDot = document.getElementById('statusDot');
        const fpsCounter = document.getElementById('fpsCounter');
        const smokeAlert = document.getElementById('smokeAlert');
        
        let frameCount = 0;
        let lastTime = Date.now();
        let isConnected = false;
        
        console.log('Connecting to Socket.IO server at: ${socketUrl}');
        
        // Connect to Socket.IO server
        const socket = io('${socketUrl}', {
          transports: ['websocket', 'polling'],
          timeout: 10000
        });

        socket.on('connect', () => {
          console.log('✅ Connected to Socket.IO camera server');
          console.log('🔌 Socket ID:', socket.id);
          console.log('🔌 Transport:', socket.io.engine.transport.name);
          isConnected = true;
          statusDot.classList.add('connected');
          loadingText.textContent = 'Connected! Waiting for video stream...';
          
          // Notify React Native
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'connection',
            status: 'connected'
          }));
        });

        socket.on('disconnect', () => {
          console.log('❌ Disconnected from Socket.IO camera server');
          isConnected = false;
          statusDot.classList.remove('connected');
          loadingText.textContent = 'Disconnected from camera';
          videoElement.style.display = 'none';
          loadingText.style.display = 'block';
          
          // Notify React Native
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'connection',
            status: 'disconnected'
          }));
        });

        socket.on('connect_error', (error) => {
          console.error('❌ Socket.IO connection error:', error);
          console.error('❌ Error type:', error.type);
          console.error('❌ Error message:', error.message);
          console.error('❌ Error description:', error.description);
          console.error('❌ URL attempted:', '${socketUrl}');
          loadingText.textContent = 'Connection failed. Check if camera server is running.';
          
          // Notify React Native
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'error',
            message: 'Connection failed: ' + error.message + ' (URL: ${socketUrl})'
          }));
        });

        // Listen for camera feed
        socket.on('camera_feed', (frameData) => {
          if (frameData && frameData.imageData) {
            videoElement.src = 'data:image/jpeg;base64,' + frameData.imageData;
            videoElement.style.display = 'block';
            loadingText.style.display = 'none';
            
            // Calculate FPS
            frameCount++;
            const now = Date.now();
            if (now - lastTime >= 1000) {
              const fps = frameCount / ((now - lastTime) / 1000);
              fpsCounter.textContent = fps.toFixed(1) + ' FPS';
              frameCount = 0;
              lastTime = now;
              
              // Notify React Native
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'fps',
                fps: fps
              }));
            }
            
            // Check for smoke detection
            if (frameData.detections && frameData.detections.length > 0) {
              smokeAlert.style.display = 'block';
              setTimeout(() => {
                smokeAlert.style.display = 'none';
              }, 3000);
            }
          }
        });

        // Listen for smoke detection alerts
        socket.on('smoke_detected', (alertData) => {
          console.log('🚨 Smoke detected alert:', alertData);
          smokeAlert.style.display = 'block';
          
          if (alertData.imageData) {
            videoElement.src = 'data:image/jpeg;base64,' + alertData.imageData;
          }
          
          // Hide alert after 5 seconds
          setTimeout(() => {
            smokeAlert.style.display = 'none';
          }, 5000);
          
          // Notify React Native
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'smoke_detected',
            data: alertData
          }));
        });

        // Listen for new smoke detection notifications
        socket.on('smoke_notification', (notificationData) => {
          console.log('🔔 Received smoke notification:', notificationData);
          
          // Notify React Native about the notification
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'smoke_notification',
            data: notificationData
          }));
        });

        // Listen for new smoke detection broadcasts
        socket.on('new_smoke_detection', (detectionData) => {
          console.log('🔥 Received smoke detection broadcast:', detectionData);
          
          // Notify React Native about the detection
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'new_smoke_detection',
            data: detectionData
          }));
        });

        // Handle video load errors
        videoElement.onerror = () => {
          console.log('Video element error');
          loadingText.textContent = 'Error loading video frame';
        };
      </script>
    </body>
    </html>
  `;

  const handleMessage = (event) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      
      switch (message.type) {
        case 'connection':
          setIsConnected(message.status === 'connected');
          break;
        case 'fps':
          setStreamFPS(Math.round(message.fps));
          break;
        case 'smoke_detected':
          setSmokeDetected(true);
          setTimeout(() => setSmokeDetected(false), 3000);
          break;
        case 'smoke_notification':
          // Handle smoke notification from WebView
          console.log(' Received smoke notification from WebView:', message.data);
          if (message.data && message.data.data) {
            notificationService.addSmokeNotification(message.data.data);
          }
          break;
        case 'new_smoke_detection':
          // Handle smoke detection broadcast from WebView
          console.log(' Received smoke detection from WebView:', message.data);
          if (message.data) {
            notificationService.addSmokeNotification(message.data);
          }
          break;
        case 'error':
          Alert.alert('Camera Error', message.message);
          break;
      }
    } catch (error) {
      console.error('Error processing WebView message:', error);
    }
  };

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        source={{ html }}
        style={styles.webview}
        onMessage={handleMessage}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        allowsInlineMediaPlayback={true}
        mediaPlaybackRequiresUserAction={false}
        mixedContentMode="compatibility"
        onError={(error) => {
          console.error('WebView error:', error);
          Alert.alert('WebView Error', 'Failed to load camera interface');
        }}
        onHttpError={(error) => {
          console.error('WebView HTTP error:', error);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  webview: {
    flex: 1,
  },
  errorText: {
    color: '#F44336',
    fontSize: 18,
    textAlign: 'center',
    marginTop: 50,
  },
});

export default WebViewCameraStream;
