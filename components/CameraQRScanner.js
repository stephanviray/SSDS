import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  StatusBar,
  Dimensions,
  Platform
} from 'react-native';
import { Camera, CameraType } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
// QR scanning logic will be handled manually for Expo Go compatibility

const { width, height } = Dimensions.get('window');

const CameraQRScanner = ({ onScanSuccess, onClose, title = "Scan QR Code" }) => {
  const [hasPermission, setHasPermission] = useState(null);
  const [scanned, setScanned] = useState(false);
  const [flashMode, setFlashMode] = useState(Camera.Constants.FlashMode.off);
  const [isProcessing, setIsProcessing] = useState(false);
  const cameraRef = React.useRef(null);

  useEffect(() => {
    const getCameraPermissions = async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      setHasPermission(status === 'granted');
    };

    getCameraPermissions();
  }, []);

  const processImageForQR = async () => {
    if (!cameraRef.current || isProcessing || scanned) return;
    
    setIsProcessing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.1,
        base64: false,
        skipProcessing: true,
      });
      
      // Note: In a real implementation, you'd need to process the image
      // For now, we'll simulate QR detection
      console.log('Photo taken for QR processing');
      setIsProcessing(false);
    } catch (error) {
      console.error('Error taking picture:', error);
      setIsProcessing(false);
    }
  };

  const handleManualQRInput = () => {
    Alert.prompt(
      'Manual QR Input',
      'Enter the QR code content manually:',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'OK',
          onPress: (text) => {
            if (text) {
              handleQRData(text);
            }
          },
        },
      ],
      'plain-text'
    );
  };

  const handleQRData = (data) => {
    if (scanned) return;
    
    setScanned(true);
    
    try {
      // Try to parse as JSON (for camera configuration QR codes)
      const parsedData = JSON.parse(data);
      
      // Validate if it's a camera config QR code
      if (parsedData.name && parsedData.ip) {
        onScanSuccess({
          type: 'camera_config',
          data: parsedData
        });
      } else {
        // Generic QR code
        onScanSuccess({
          type: 'generic',
          data: parsedData
        });
      }
    } catch (error) {
      // Not JSON, treat as plain text
      if (data.startsWith('WIFI:')) {
        // WiFi QR code format
        const wifiData = parseWifiQR(data);
        onScanSuccess({
          type: 'wifi',
          data: wifiData
        });
      } else {
        // Plain text or URL
        onScanSuccess({
          type: 'text',
          data: data
        });
      }
    }
  };

  const parseWifiQR = (qrString) => {
    // Parse WIFI:T:WPA;S:MyNetwork;P:MyPassword;H:false;;
    const regex = /WIFI:T:([^;]*);S:([^;]*);P:([^;]*);H:([^;]*)/;
    const match = qrString.match(regex);
    
    if (match) {
      return {
        security: match[1],
        ssid: match[2],
        password: match[3],
        hidden: match[4] === 'true'
      };
    }
    
    return { raw: qrString };
  };

  const toggleFlash = () => {
    setFlashMode(
      flashMode === Camera.Constants.FlashMode.off 
        ? Camera.Constants.FlashMode.torch 
        : Camera.Constants.FlashMode.off
    );
  };

  const resetScanner = () => {
    setScanned(false);
  };

  if (hasPermission === null) {
    return (
      <View style={styles.container}>
        <Text style={styles.permissionText}>Requesting camera permission...</Text>
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <View style={styles.container}>
        <View style={styles.permissionContainer}>
          <Ionicons name="camera-off" size={64} color="#FF3B30" />
          <Text style={styles.permissionTitle}>Camera Permission Required</Text>
          <Text style={styles.permissionText}>
            This app needs camera access to scan QR codes. Please enable camera permissions in your device settings.
          </Text>
          <TouchableOpacity style={styles.settingsButton} onPress={() => {
            Alert.alert(
              'Camera Permission',
              'Please go to Settings > Apps > ' + (Platform.OS === 'ios' ? 'YourApp' : 'Permissions') + ' > Camera and enable camera access.',
              [{ text: 'OK' }]
            );
          }}>
            <Text style={styles.settingsButtonText}>Open Settings Guide</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />
      
      {/* Header */}
      <LinearGradient
        colors={['rgba(0,0,0,0.8)', 'transparent']}
        style={styles.header}
      >
        <TouchableOpacity style={styles.closeHeaderButton} onPress={onClose}>
          <Ionicons name="close" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{title}</Text>
        <TouchableOpacity style={styles.torchButton} onPress={toggleFlash}>
          <Ionicons 
            name={flashMode === Camera.Constants.FlashMode.torch ? "flash" : "flash-off"} 
            size={24} 
            color={flashMode === Camera.Constants.FlashMode.torch ? "#FFD700" : "#fff"} 
          />
        </TouchableOpacity>
      </LinearGradient>

      {/* Camera */}
      <Camera
        ref={cameraRef}
        style={styles.camera}
        type={CameraType.back}
        flashMode={flashMode}
        onCameraReady={() => {
          console.log('Camera ready');
          // Start periodic scanning
          const interval = setInterval(() => {
            if (!scanned && !isProcessing) {
              processImageForQR();
            } else {
              clearInterval(interval);
            }
          }, 1000);
        }}
      />

      {/* Scanning Frame */}
      <View style={styles.scanFrame}>
        <View style={styles.scanArea}>
          <View style={[styles.corner, styles.topLeft]} />
          <View style={[styles.corner, styles.topRight]} />
          <View style={[styles.corner, styles.bottomLeft]} />
          <View style={[styles.corner, styles.bottomRight]} />
        </View>
      </View>

      {/* Instructions */}
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.8)']}
        style={styles.instructions}
      >
        <Text style={styles.instructionTitle}>
          {scanned ? 'QR Code Scanned!' : 'Position QR code within the frame'}
        </Text>
        <Text style={styles.instructionText}>
          {scanned 
            ? 'Processing the scanned data...' 
            : 'Hold your device steady and align the QR code within the scanning area'
          }
        </Text>
        
        <View style={styles.buttonRow}>
          <TouchableOpacity style={styles.manualButton} onPress={handleManualQRInput}>
            <Ionicons name="create-outline" size={20} color="#007FFF" />
            <Text style={styles.manualButtonText}>Manual Input</Text>
          </TouchableOpacity>
          
          {scanned && (
            <TouchableOpacity style={styles.scanAgainButton} onPress={resetScanner}>
              <Ionicons name="refresh" size={20} color="#fff" />
              <Text style={styles.scanAgainText}>Scan Another</Text>
            </TouchableOpacity>
          )}
        </View>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#121212',
  },
  permissionTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 20,
    marginBottom: 16,
    textAlign: 'center',
  },
  permissionText: {
    fontSize: 16,
    color: '#ccc',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 30,
  },
  settingsButton: {
    backgroundColor: '#007FFF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  settingsButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  closeButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  closeButtonText: {
    color: '#FF3B30',
    fontSize: 16,
    fontWeight: '600',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 100,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 40,
    zIndex: 1,
  },
  closeHeaderButton: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    textAlign: 'center',
    flex: 1,
  },
  torchButton: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  camera: {
    flex: 1,
  },
  scanFrame: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  scanArea: {
    width: width * 0.7,
    height: width * 0.7,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: '#007FFF',
    borderWidth: 4,
  },
  topLeft: {
    top: 0,
    left: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  topRight: {
    top: 0,
    right: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderRightWidth: 0,
    borderTopWidth: 0,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderLeftWidth: 0,
    borderTopWidth: 0,
  },
  instructions: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    paddingBottom: 40,
    alignItems: 'center',
    zIndex: 1,
  },
  instructionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    textAlign: 'center',
    marginBottom: 8,
  },
  instructionText: {
    fontSize: 14,
    color: '#ccc',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
  },
  manualButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 127, 255, 0.1)',
    borderWidth: 1,
    borderColor: '#007FFF',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  manualButtonText: {
    color: '#007FFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  scanAgainButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 127, 255, 0.2)',
    borderWidth: 1,
    borderColor: '#007FFF',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  scanAgainText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
});

export default CameraQRScanner;
