import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, Image, ActivityIndicator, KeyboardAvoidingView, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import WifiScanner from '../WifiScanner';
import NetInfo from '@react-native-community/netinfo';
import { getKeyboardAvoidingViewProps, getTextInputProps } from '../utils/keyboardUtils';

const AddCameraScreen = ({ onClose, onCameraAdded }) => {
  const [ssid, setSsid] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [port, setPort] = useState('3001');
  const [isScanning, setIsScanning] = useState(false);
  const [foundDevices, setFoundDevices] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [currentFrame, setCurrentFrame] = useState(null);
  const [socket, setSocket] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [smokeDetected, setSmokeDetected] = useState(false);
  const [cameraName, setCameraName] = useState('');
  const [streamFPS, setStreamFPS] = useState(0);
  const lastFrameTime = useRef(Date.now());
  const frameCounter = useRef(0);
  const fpsInterval = useRef(null);

  useEffect(() => {
    const fetchSSID = async () => {
      try {
        // Ensure required permissions on Android for SSID access
        await WifiScanner.requestWifiPermissions();
        const currentSSID = await WifiManager.getCurrentWifiSSID();
        setSsid(currentSSID);
      } catch (error) {
        console.log('Unable to fetch Wi-Fi SSID');
      }
    };
    fetchSSID();

    // Start FPS counter
    fpsInterval.current = setInterval(() => {
      setStreamFPS(frameCounter.current);
      frameCounter.current = 0;
    }, 1000);

    // Cleanup
    return () => {
      if (socket) {
        socket.disconnect();
      }
      if (fpsInterval.current) {
        clearInterval(fpsInterval.current);
      }
    };
  }, []);

  // Build dynamic IP scan list based on current network
  const getDynamicIPs = async () => {
    try {
      const state = await NetInfo.fetch();
      if (state.type !== 'wifi' || !state.details) {
        return [];
      }
      const ip = state.details.ipAddress || '';
      const subnet = state.details.subnet || '';
      if (!ip || !subnet) {
        return [];
      }

      const ipToInt = (addr) => addr.split('.').reduce((acc, oct) => (acc << 8) + (parseInt(oct, 10) || 0), 0) >>> 0;
      const intToIp = (num) => [24, 16, 8, 0].map(shift => (num >>> shift) & 255).join('.');

      const ipInt = ipToInt(ip);
      const maskInt = ipToInt(subnet);
      const networkInt = (ipInt & maskInt) >>> 0;
      const broadcastInt = (networkInt | (~maskInt >>> 0)) >>> 0;

      // Last octet window around current IP, avoid network (.0) and broadcast (.255)
      const currentHost = ipInt & 255;
      const startHost = Math.max(1, currentHost - 50);
      const endHost = Math.min(254, currentHost + 50);

      const baseInt = (networkInt & 0xFFFFFF00) >>> 0; // assume /24 typical; still valid for building neighbors list
      const list = [];
      for (let host = startHost; host <= endHost; host++) {
        const candidateInt = (baseInt | host) >>> 0;
        if (candidateInt === ipInt || candidateInt === networkInt || candidateInt === broadcastInt) continue;
        list.push(intToIp(candidateInt));
      }
      return list;
    } catch (e) {
      return [];
    }
  };

  // Scan for CCTV devices on network
  const scanForDevices = async () => {
    setIsScanning(true);
    setFoundDevices([]);
    
    try {
      const dynamicIPs = await getDynamicIPs();
      if (dynamicIPs.length === 0) {
        Alert.alert('Network Info Missing', 'Could not determine your local network range. Ensure you are connected to Wi‑Fi.');
        setIsScanning(false);
        return;
      }
      const scanPromises = dynamicIPs.map(ip => testConnection(ip, port));
      
      const results = await Promise.allSettled(scanPromises);
      const devices = [];
      
      results.forEach((result, index) => {
        if (result.status === 'fulfilled' && result.value) {
          devices.push({
            ip: dynamicIPs[index],
            port: port,
            name: `CCTV Device ${dynamicIPs[index]}`,
            status: 'online'
          });
        }
      });
      
      setFoundDevices(devices);
      
      if (devices.length === 0) {
        Alert.alert('No Devices Found', 'No CCTV devices found on the network. Make sure your Raspberry Pi is running the YOLO server.');
      }
    } catch (error) {
      console.error('Network scan error:', error);
      Alert.alert('Scan Error', 'Failed to scan network for devices.');
    } finally {
      setIsScanning(false);
    }
  };

  // Test connection to a specific IP
  const testConnection = async (ip, testPort) => {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        resolve(false);
      }, 3000);

      fetch(`http://${ip}:${testPort}`, { 
        method: 'GET',
        timeout: 3000 
      })
      .then(response => {
        clearTimeout(timeout);
        resolve(response.ok || response.status < 500); // Consider it reachable if it responds
      })
      .catch(error => {
        clearTimeout(timeout);
        resolve(false);
      });
    });
  };

  const testHTTPConnection = async () => {
    if (!ipAddress) {
      Alert.alert('Error', 'Please enter IP address');
      return;
    }
    
    setIsLoading(true);
    
    try {
      // Test basic HTTP connection first
      const testUrl = `http://${ipAddress}:${port}`;
      console.log('🧪 Testing HTTP connection to:', testUrl);
      
      const response = await fetch(testUrl, { 
        method: 'GET',
        timeout: 5000 
      });
      
      if (response.ok) {
        console.log('✅ HTTP server is responding');
        Alert.alert('Success', 'Camera server is reachable! You can now connect.');
      } else {
        console.log('⚠️ HTTP server responded with:', response.status);
        Alert.alert('Warning', `Server responded with status ${response.status}. Try connecting anyway.`);
      }
    } catch (error) {
      console.log('❌ HTTP test failed:', error);
      Alert.alert('Connection Test Failed', 
        `Cannot reach camera server at ${ipAddress}:${port}\n\nMake sure:\n1. IP address is correct\n2. Camera server is running\n3. You're on the same network`);
    } finally {
      setIsLoading(false);
    }
  };

  const connectToCamera = async () => {
    if (!ipAddress) {
      Alert.alert('Error', 'Please enter IP address');
      return;
    }

    setIsLoading(true);

    try {
      // Test HTTP connection first
      const testUrl = `http://${ipAddress}:${port}`;
      console.log('🔌 Testing connection to:', testUrl);
      
      const response = await fetch(testUrl, { 
        method: 'GET',
        timeout: 5000 
      });
      
      if (response.ok || response.status < 500) {
        console.log('✅ Camera server is reachable');
        setIsConnected(true);
        setIsLoading(false);
        Alert.alert('Success', 'Camera server is reachable! You can add this camera.');
      } else {
        console.log('⚠️ Camera server responded with:', response.status);
        setIsLoading(false);
        Alert.alert('Connection Warning', 
          `Server responded with status ${response.status}. The server might be running but not fully ready.`);
      }

    } catch (error) {
      console.error('Connection error:', error);
      setIsLoading(false);
      
      let errorMessage = 'Failed to connect to camera.';
      
      if (error.message.includes('timeout') || error.message.includes('Network request failed')) {
        errorMessage = 'Connection timeout. Make sure:\n1. IP address is correct\n2. Port is 3001\n3. pi_cctv_server.py is running on Raspberry Pi\n4. Same WiFi network';
      } else {
        errorMessage = `Connection failed: ${error.message}`;
      }
      
      Alert.alert('Connection Error', errorMessage);
    }
  };

  const handleAddCamera = async () => {
    if (!ipAddress) {
      Alert.alert('Error', 'Please enter camera IP address');
      return;
    }

    try {
      // Save camera configuration
      const cameraConfig = {
        ip: ipAddress,           // Use 'ip' for consistency
        ipAddress,               // Keep original for backward compatibility
        port,
        name: cameraName || `Camera ${Date.now()}`,
        isConnected,
        ssid
      };

      // Notify parent component
      onCameraAdded(cameraConfig);
      
      Alert.alert(
        'Success', 
        'Camera added successfully!' + (isConnected ? ' Stream is active.' : ''),
        [
          { 
            text: 'OK',
            onPress: () => onClose()
          }
        ]
      );

    } catch (error) {
      Alert.alert('Error', error.message);
    }
  };

  return (
    <KeyboardAvoidingView 
      {...getKeyboardAvoidingViewProps()}
      style={styles.container}
    >
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Add Camera</Text>
        
        {/* Camera Details */}
        <TextInput
          style={styles.input}
          placeholder="Camera Name"
          value={cameraName}
          onChangeText={setCameraName}
          placeholderTextColor="#666"
          {...getTextInputProps()}
        />

        {/* IP Address Input */}
        <View style={styles.ipContainer}>
          <TextInput
            style={[styles.input, styles.ipInput]}
            placeholder="Camera IP Address"
            value={ipAddress}
            onChangeText={setIpAddress}
            placeholderTextColor="#666"
            {...getTextInputProps()}
          />
          <TextInput
            style={[styles.input, styles.portInput]}
            placeholder="Port"
            value={port}
            onChangeText={setPort}
            keyboardType="numeric"
            placeholderTextColor="#666"
            {...getTextInputProps()}
          />
        </View>

      {/* Network Scan Section */}
      <View style={styles.scanSection}>
        <TouchableOpacity 
          style={[styles.scanButton, isScanning && styles.scanningButton]} 
          onPress={scanForDevices}
          disabled={isScanning}
        >
          {isScanning ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Ionicons name="search" size={16} color="#fff" />
          )}
          <Text style={styles.scanButtonText}>
            {isScanning ? 'Scanning Network...' : 'Scan for CCTV Devices'}
          </Text>
        </TouchableOpacity>

        {/* Found Devices List */}
        {foundDevices.length > 0 && (
          <View style={styles.devicesContainer}>
            <Text style={styles.devicesTitle}>Found Devices:</Text>
            {foundDevices.map((device, index) => (
              <TouchableOpacity
                key={index}
                style={styles.deviceItem}
                onPress={() => {
                  setIpAddress(device.ip);
                  setPort(device.port.toString());
                  setCameraName(device.name);
                }}
              >
                <View style={styles.deviceInfo}>
                  <Ionicons name="videocam" size={20} color="#4CAF50" />
                  <View style={styles.deviceDetails}>
                    <Text style={styles.deviceName}>{device.name}</Text>
                    <Text style={styles.deviceAddress}>{device.ip}:{device.port}</Text>
                  </View>
                </View>
                <View style={[styles.deviceStatus, { backgroundColor: '#4CAF50' }]} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Connect Button */}
      {/* Test Connection Button */}
      <TouchableOpacity 
        style={[styles.testButton, isLoading && styles.loadingButton]} 
        onPress={testHTTPConnection}
        disabled={isLoading}
      >
        {isLoading ? (
          <ActivityIndicator color="#007AFF" />
        ) : (
          <>
            <Ionicons name="pulse" size={20} color="#007AFF" />
            <Text style={styles.testButtonText}>Test Connection</Text>
          </>
        )}
      </TouchableOpacity>

      {/* Connect Camera Button */}
      <TouchableOpacity 
        style={[
          styles.connectButton,
          isConnected ? styles.connectedButton : null,
          isLoading ? styles.loadingButton : null
        ]} 
        onPress={connectToCamera}
        disabled={isLoading}
      >
        {isLoading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Ionicons 
              name={isConnected ? "wifi" : "wifi-outline"} 
              size={20} 
              color="#fff" 
            />
            <Text style={styles.buttonText}>
              {isConnected ? 'Connected' : 'Connect to Camera'}
            </Text>
          </>
        )}
      </TouchableOpacity>

      {/* Stream Preview */}
      {isConnected && (
        <View style={styles.previewContainer}>
          <View style={styles.previewHeader}>
            <Text style={styles.previewText}>Live Stream</Text>
            <Text style={styles.fpsText}>{streamFPS} FPS</Text>
          </View>
          
          {currentFrame ? (
            <>
              <Image
                source={{ uri: currentFrame }}
                style={styles.preview}
                resizeMode="contain"
              />
              {smokeDetected && (
                <View style={styles.smokeAlert}>
                  <Text style={styles.smokeAlertText}>
                     Smoke Detected!
                  </Text>
                </View>
              )}
            </>
          ) : (
            <View style={styles.noPreview}>
              <ActivityIndicator color="#666" />
              <Text style={styles.noPreviewText}>Waiting for stream...</Text>
            </View>
          )}
        </View>
      )}

      {/* Action Buttons */}
      <TouchableOpacity 
        style={[styles.button, !ipAddress && styles.buttonDisabled]} 
        onPress={handleAddCamera}
        disabled={!ipAddress}
      >
        <Ionicons name="checkmark-circle" size={20} color="#fff" />
        <Text style={styles.buttonText}>Add Camera</Text>
      </TouchableOpacity>

        <TouchableOpacity style={styles.closeButton} onPress={onClose}>
          <Ionicons name="close-circle" size={20} color="#FF3B30" />
          <Text style={styles.closeButtonText}>Close</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
  },
  scrollContent: {
    padding: 24,
  },
  title: {
    fontSize: 24,
    color: '#fff',
    marginBottom: 20,
  },
  ipContainer: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  input: {
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    color: '#fff',
  },
  ipInput: {
    flex: 3,
    marginRight: 8,
  },
  portInput: {
    flex: 1,
  },
  testButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#007AFF',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  testButtonText: {
    color: '#007AFF',
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '600',
  },
  connectButton: {
    backgroundColor: '#2196F3',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 16,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  connectedButton: {
    backgroundColor: '#4CAF50',
  },
  loadingButton: {
    backgroundColor: '#666',
  },
  button: {
    backgroundColor: '#007FFF',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    marginLeft: 8,
  },
  closeButton: {
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#FF3B30',
    marginTop: 5,
  },
  previewContainer: {
    marginVertical: 16,
    padding: 8,
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    overflow: 'hidden',
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  previewText: {
    color: '#fff',
    fontSize: 16,
  },
  fpsText: {
    color: '#666',
    fontSize: 14,
  },
  preview: {
    width: '100%',
    height: 300,
    borderRadius: 8,
    backgroundColor: '#1A1A1A',
  },
  noPreview: {
    width: '100%',
    height: 300,
    borderRadius: 8,
    backgroundColor: '#1A1A1A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  noPreviewText: {
    color: '#666',
    marginTop: 8,
  },
  smokeAlert: {
    position: 'absolute',
    top: 40,
    right: 10,
    backgroundColor: '#FF3B30',
    padding: 8,
    borderRadius: 4,
  },
  smokeAlertText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  // Network Scanning Styles
  scanSection: {
    marginVertical: 16,
  },
  scanButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4CAF50',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  scanningButton: {
    backgroundColor: '#666',
  },
  scanButtonText: {
    color: '#fff',
    marginLeft: 8,
    fontWeight: '600',
  },
  devicesContainer: {
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    padding: 12,
  },
  devicesTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  deviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#1A1A1A',
    borderRadius: 6,
    marginBottom: 8,
  },
  deviceInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  deviceDetails: {
    marginLeft: 12,
  },
  deviceName: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  deviceAddress: {
    color: '#666',
    fontSize: 12,
    marginTop: 2,
  },
  deviceStatus: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});

export default AddCameraScreen;