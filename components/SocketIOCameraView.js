import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Alert, Image, ActivityIndicator } from 'react-native';
import io from 'socket.io-client';
import notificationService from '../services/NotificationService';

const SocketIOCameraView = ({ camera, isVisible = true }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [currentFrame, setCurrentFrame] = useState(null);
  const [streamFPS, setStreamFPS] = useState(0);
  const [smokeDetected, setSmokeDetected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  
  const socketRef = useRef(null);
  const frameCounter = useRef(0);
  const fpsInterval = useRef(null);
  const lastFrameTime = useRef(0);
  const pendingFrame = useRef(null);
  const animationFrameId = useRef(null);

  useEffect(() => {
    if (!camera || !isVisible) return;

    // Get camera connection details
    const cameraIP = camera.ip || camera.ipAddress || camera.ip_address;
    const cameraPort = camera.port || 3001;
    
    if (!cameraIP) {
      console.error('❌ No IP address found for camera:', camera);
      return;
    }

    const socketUrl = `http://${cameraIP}:${cameraPort}`;
    console.log('🔌 Connecting to Socket.IO camera at:', socketUrl);

    // Create Socket.IO connection with optimized settings
    try {
      socketRef.current = io(socketUrl, {
        transports: ['websocket', 'polling'], // Prefer websocket for lower latency
        timeout: 10000,
        forceNew: true,
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        autoConnect: true,
        // Performance optimizations
        upgrade: true, // Upgrade to websocket ASAP
        rememberUpgrade: true, // Remember websocket upgrade
        perMessageDeflate: false // Disable compression for lower latency
      });

      const socket = socketRef.current;

      // Connection event handlers
      socket.on('connect', () => {
        console.log('✅ Connected to Socket.IO camera');
        setIsConnected(true);
        setIsLoading(false);
      });

      socket.on('disconnect', () => {
        console.log('❌ Disconnected from Socket.IO camera');
        setIsConnected(false);
        setIsLoading(false);
      });

      socket.on('connect_error', (error) => {
        console.log('❌ Socket.IO connection error:', error);
        console.log('❌ Error details:', {
          message: error.message,
          description: error.description,
          context: error.context,
          type: error.type,
          url: socketUrl
        });
        setIsConnected(false);
        setIsLoading(false);
        Alert.alert(
          'Connection Error', 
          `Failed to connect to camera at ${cameraIP}:${cameraPort}.\n\nError: ${error.message}\n\nMake sure:\n• Camera server is running\n• Device is on same network\n• Firewall allows connections`
        );
      });

      // Optimized frame rendering with requestAnimationFrame
      const updateFrame = () => {
        const now = Date.now();
        const timeSinceLastFrame = now - lastFrameTime.current;
        
        // Throttle to max 30 FPS for smooth performance (33ms between frames)
        if (pendingFrame.current && timeSinceLastFrame >= 33) {
          // Update state with new frame (batched by React)
          setCurrentFrame(pendingFrame.current);
          lastFrameTime.current = now;
          pendingFrame.current = null;
          frameCounter.current++;
        }
        
        // Continue animation loop
        animationFrameId.current = requestAnimationFrame(updateFrame);
      };
      
      // Start animation loop
      animationFrameId.current = requestAnimationFrame(updateFrame);

      // Camera feed event handlers - just store frame, don't update immediately
      socket.on('camera_feed', (frameData) => {
        if (frameData && frameData.imageData) {
          // Store frame for next animation frame update
          pendingFrame.current = `data:image/jpeg;base64,${frameData.imageData}`;
          
          const detected = frameData.detections && frameData.detections.length > 0;
          setSmokeDetected(detected);
          if (detected) {
            // Send real-time notification immediately
            notificationService.addSmokeNotification({
              cameraId: camera?.name || 'camera',
              location: camera?.location || '',
              confidenceLevel: frameData.detections[0]?.confidence ?? 0.8,
              imageUrl: null,
              detectionId: frameData.detectionId || `frame_${Date.now()}`
            });
          }
        }
      });

      socket.on('smoke_detected', (alertData) => {
        console.log('🚨 Smoke detected alert:', alertData);
        setSmokeDetected(true);
        if (alertData.imageData) {
          setCurrentFrame(`data:image/jpeg;base64,${alertData.imageData}`);
        }
        // Push notification immediately
        notificationService.addSmokeNotification({
          cameraId: camera?.name || 'camera',
          location: camera?.location || '',
          confidenceLevel: alertData?.confidence ?? 0.9,
          imageUrl: alertData?.imageUrl || null,
          detectionId: alertData?.detectionId || `alert_${Date.now()}`
        });
      });

      // FPS counter
      fpsInterval.current = setInterval(() => {
        setStreamFPS(frameCounter.current);
        frameCounter.current = 0;
      }, 1000);

    } catch (error) {
      console.error('❌ Error creating Socket.IO connection:', error);
      setIsLoading(false);
      Alert.alert('Connection Error', 'Failed to create camera connection.');
    }

    // Cleanup function
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      if (fpsInterval.current) {
        clearInterval(fpsInterval.current);
      }
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [camera, isVisible]);

  if (!camera) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>No camera selected</Text>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.statusText}>Connecting to camera...</Text>
      </View>
    );
  }

  if (!isConnected) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Camera offline or unreachable</Text>
        <Text style={styles.statusText}>
          {camera.ip || camera.ipAddress}:{camera.port || 3001}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Stream info header */}
      <View style={styles.header}>
        <Text style={styles.cameraName}>
          {camera.name || 'Camera Stream'}
        </Text>
        <View style={styles.statusContainer}>
          <View style={[styles.statusDot, { backgroundColor: isConnected ? '#4CAF50' : '#F44336' }]} />
          <Text style={styles.fpsText}>{streamFPS} FPS</Text>
        </View>
      </View>

      {/* Video stream */}
      <View style={styles.videoContainer}>
        {currentFrame ? (
          <>
            <Image 
              source={{ uri: currentFrame }}
              style={styles.videoStream}
              resizeMode="contain"
              fadeDuration={0}
              cache="force-cache"
            />
            {smokeDetected && (
              <View style={styles.smokeAlert}>
                <Text style={styles.smokeAlertText}>
                   SMOKE DETECTED!
                </Text>
              </View>
            )}
          </>
        ) : (
          <View style={styles.noVideo}>
            <ActivityIndicator size="large" color="#666" />
            <Text style={styles.noVideoText}>Waiting for video stream...</Text>
          </View>
        )}
      </View>

      {/* Connection info */}
      <View style={styles.footer}>
        <Text style={styles.connectionInfo}>
          {camera.ip || camera.ipAddress}:{camera.port || 3001}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  cameraName: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  fpsText: {
    color: '#fff',
    fontSize: 14,
  },
  videoContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoStream: {
    width: '100%',
    height: '100%',
  },
  noVideo: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  noVideoText: {
    color: '#666',
    marginTop: 12,
    fontSize: 16,
  },
  smokeAlert: {
    position: 'absolute',
    top: 20,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(244, 67, 54, 0.9)',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  smokeAlertText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  footer: {
    padding: 12,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
  },
  connectionInfo: {
    color: '#ccc',
    fontSize: 12,
  },
  errorText: {
    color: '#F44336',
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 8,
  },
  statusText: {
    color: '#666',
    fontSize: 14,
    textAlign: 'center',
  },
});

export default SocketIOCameraView;
