import React, { useState } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  StyleSheet, 
  Alert, 
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  Modal,
  ScrollView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getKeyboardAvoidingViewProps, getTextInputProps } from '../utils/keyboardUtils';

const ConnectionForm = ({
  cameraName,
  setCameraName,
  cameraIP,
  setCameraIP,
  cameraLocation,
  setCameraLocation,
  handleConnect,
  handleCancel,
}) => {
  const [ipError, setIpError] = useState('');

  const validateIP = (ip) => {
    // Check for just IP address format (like 192.168.1.1)
    const ipv4Regex = /^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
    
    // Check for IP with optional port (like 192.168.1.1:8080)
    const ipWithPortRegex = /^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(\:[0-9]{1,5})?$/;
    
    // More permissive hostname regex (allows for single-word hostnames and domain names)
    const hostnameRegex = /^[a-zA-Z0-9]([a-zA-Z0-9\-\.]*[a-zA-Z0-9])?$/;
    
    // Check for websocket URL format (like ws://192.168.1.1:8080)
    const wsRegex = /^ws:\/\/((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(\:[0-9]{1,5})?$/;
    
    // If it's just digits, assume it's a valid hostname or IP component
    if (/^\d+$/.test(ip)) return true;
    
    return ipv4Regex.test(ip) || ipWithPortRegex.test(ip) || hostnameRegex.test(ip) || wsRegex.test(ip);
  };

  

  const handleConnectPress = () => {
    if (!cameraName.trim()) {
      Alert.alert('Error', 'Please enter a camera name.');
      return;
    }

    if (!cameraIP.trim()) {
      Alert.alert('Error', 'Please enter the camera IP address.');
      return;
    }

    if (!validateIP(cameraIP)) {
      setIpError('Please enter a valid address format: IP (192.168.1.100), IP with port (192.168.1.100:8080), hostname (camera1) or full domain (camera.local)');
      return;
    }

    if (!cameraLocation.trim()) {
      Alert.alert('Error', 'Please enter the camera location.');
      return;
    }

    setIpError('');
    handleConnect();
  };

  return (
    <Modal
      transparent={true}
      animationType="slide"
      visible={true}
      onRequestClose={handleCancel}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.modalContainer}>
          <KeyboardAvoidingView
            {...getKeyboardAvoidingViewProps()}
            style={styles.formContainer}
          >
            <View style={styles.formCard}>
              <View style={styles.header}>
                <Text style={styles.title}>Add New Camera</Text>
                <TouchableOpacity style={styles.closeButton} onPress={handleCancel}>
                  <Ionicons name="close" size={26} color="#002552" />
                </TouchableOpacity>
              </View>

              <ScrollView 
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Camera Name</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter camera name"
                    placeholderTextColor="#999"
                    value={cameraName}
                    onChangeText={setCameraName}
                    {...getTextInputProps()}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>IP Address</Text>
                  </View>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter IP address"
                    placeholderTextColor="#999"
                    value={cameraIP}
                    onChangeText={(text) => {
                      setCameraIP(text);
                      setIpError('');
                    }}
                    autoCapitalize="none"
                    keyboardType="url"
                    {...getTextInputProps()}
                  />
                  {ipError ? <Text style={styles.errorText}>{ipError}</Text> : null}
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Location</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter location"
                    placeholderTextColor="#999"
                    value={cameraLocation}
                    onChangeText={setCameraLocation}
                    {...getTextInputProps()}
                  />
                </View>

                <View style={styles.buttonContainer}>
                  <TouchableOpacity
                    style={styles.addButton}
                    onPress={handleConnectPress}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.addButtonText}>Add Camera</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 9, 20, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  formContainer: {
    width: '90%',
    maxWidth: 400,
  },
  formCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#001229',
  },
  closeButton: {
    padding: 4,
  },
  inputGroup: {
    marginBottom: 20,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#002552',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(0,37,82,0.2)',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#333',
    backgroundColor: '#fff',
  },
  qrButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,37,82,0.08)',
    borderWidth: 1,
    borderColor: '#00377A',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  qrText: {
    fontSize: 12,
    color: '#00377A',
    fontWeight: '600',
    marginLeft: 4,
  },
  buttonContainer: {
    marginTop: 12,
  },
  addButton: {
    backgroundColor: '#00377A',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  addButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  errorText: {
    color: '#FF4444',
    fontSize: 14,
    marginTop: 4,
  },
});

export default ConnectionForm;