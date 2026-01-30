import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

const CustomAlert = ({ visible, title, message, onClose, type = 'success', buttons = [] }) => {
  const fadeAnim = React.useRef(new Animated.Value(0)).current;
  const scaleAnim = React.useRef(new Animated.Value(0.8)).current;

  React.useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 0.8,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  const getIcon = () => {
    switch(type) {
      case 'success': return 'checkmark-circle';
      case 'error': return 'alert-circle';
      case 'warning': return 'warning';
      case 'info': return 'information-circle';
      default: return 'checkmark-circle';
    }
  };

  const getColors = () => {
    switch(type) {
      case 'success': 
        return {
          primary: '#4CAF50',
          secondary: '#2E7D32',
          background: 'rgba(76, 175, 80, 0.1)',
          gradient: ['#4CAF50', '#2E7D32']
        };
      case 'error': 
        return {
          primary: '#FF3B30',
          secondary: '#D32F2F',
          background: 'rgba(255, 59, 48, 0.1)',
          gradient: ['#FF3B30', '#D32F2F']
        };
      case 'warning': 
        return {
          primary: '#FF9800',
          secondary: '#F57C00',
          background: 'rgba(255, 152, 0, 0.1)',
          gradient: ['#FF9800', '#F57C00']
        };
      case 'info': 
        return {
          primary: '#2196F3',
          secondary: '#1976D2',
          background: 'rgba(33, 150, 243, 0.1)',
          gradient: ['#2196F3', '#1976D2']
        };
      default: 
        return {
          primary: '#4CAF50',
          secondary: '#2E7D32',
          background: 'rgba(76, 175, 80, 0.1)',
          gradient: ['#4CAF50', '#2E7D32']
        };
    }
  };

  const colors = getColors();

  const defaultButtons = buttons.length > 0 ? buttons : [
    {
      text: 'Continue',
      onPress: onClose,
      style: 'primary'
    }
  ];

  return (
    <Modal transparent visible={visible} animationType="none">
      <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
        <BlurView intensity={20} tint="dark" style={styles.blurContainer}>
          <Animated.View style={[
            styles.container,
            { 
              transform: [{ scale: scaleAnim }],
              opacity: fadeAnim 
            }
          ]}>
            <View style={styles.alert}>
              {/* Icon with gradient background */}
              <View style={[styles.iconContainer, { backgroundColor: colors.background }]}>
                <LinearGradient
                  colors={colors.gradient}
                  style={styles.iconGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons name={getIcon()} size={32} color="white" />
                </LinearGradient>
              </View>

              {/* Title */}
              <Text style={styles.title}>{title}</Text>
              
              {/* Message */}
              <Text style={styles.message}>{message}</Text>

              {/* Buttons */}
              <View style={styles.buttonContainer}>
                {defaultButtons.map((button, index) => (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.button,
                      button.style === 'primary' ? styles.primaryButton : styles.secondaryButton,
                      button.style === 'primary' ? { backgroundColor: colors.primary } : {}
                    ]}
                    onPress={button.onPress || onClose}
                    activeOpacity={0.8}
                  >
                    <Text style={[
                      styles.buttonText,
                      button.style === 'primary' ? styles.primaryButtonText : styles.secondaryButtonText
                    ]}>
                      {button.text}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </Animated.View>
        </BlurView>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  blurContainer: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    padding: 20,
    width: '100%',
    maxWidth: 340,
  },
  alert: {
    backgroundColor: '#1e233c',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 16,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  iconGradient: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#e6e9ef',
    marginBottom: 12,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  message: {
    fontSize: 16,
    color: '#9aa5b1',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 28,
    paddingHorizontal: 8,
  },
  buttonContainer: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  primaryButton: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  secondaryButton: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  primaryButtonText: {
    color: 'white',
  },
  secondaryButtonText: {
    color: '#e6e9ef',
  },
});

export default CustomAlert;
