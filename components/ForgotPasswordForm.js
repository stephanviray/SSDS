import React, { useState, useRef, useEffect } from 'react';
import { 
  View, 
  TextInput, 
  Alert, 
  StyleSheet, 
  Text, 
  TouchableOpacity, 
  Animated, 
  Dimensions,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

const ForgotPasswordForm = ({ onBack, onSendResetEmail, authService }) => {
  const [email, setEmail] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState('email'); // 'email', 'token', or 'success'
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [confirmPasswordFocused, setConfirmPasswordFocused] = useState(false);
  
  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const buttonScale = useRef(new Animated.Value(0.95)).current;
  const emailTranslateX = useRef(new Animated.Value(40)).current;
  const emailOpacity = useRef(new Animated.Value(0)).current;
  const passwordTranslateX = useRef(new Animated.Value(40)).current;
  const passwordOpacity = useRef(new Animated.Value(0)).current;
  const confirmPasswordTranslateX = useRef(new Animated.Value(40)).current;
  const confirmPasswordOpacity = useRef(new Animated.Value(0)).current;
  
  // Background color animations
  const emailBgAnim = useRef(new Animated.Value(0)).current;
  const passwordBgAnim = useRef(new Animated.Value(0)).current;
  const confirmPasswordBgAnim = useRef(new Animated.Value(0)).current;
  
  useEffect(() => {
    // Main entrance animations
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      }),
    ]).start();
    
    // Staggered input animations
    Animated.sequence([
      Animated.delay(400),
      Animated.timing(emailOpacity, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.spring(emailTranslateX, {
        toValue: 0,
        friction: 6,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const validateEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleSendResetEmail = async () => {
    if (!email.trim()) {
      Alert.alert('Error', 'Please enter your email address');
      return;
    }

    if (!validateEmail(email)) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }

    setIsLoading(true);
    
    try {
      const result = await authService.sendPasswordResetEmail(email.trim());
      
      if (result.success) {
        // If we got a reset token, move to token step
        if (result.resetToken) {
          setResetToken(result.resetToken);
          setStep('token');
          
          // Animate in the password fields
          Animated.sequence([
            Animated.delay(300),
            Animated.parallel([
              Animated.timing(passwordOpacity, {
                toValue: 1,
                duration: 500,
                useNativeDriver: true,
              }),
              Animated.spring(passwordTranslateX, {
                toValue: 0,
                friction: 6,
                tension: 40,
                useNativeDriver: true,
              }),
            ]),
            Animated.delay(200),
            Animated.parallel([
              Animated.timing(confirmPasswordOpacity, {
                toValue: 1,
                duration: 500,
                useNativeDriver: true,
              }),
              Animated.spring(confirmPasswordTranslateX, {
                toValue: 0,
                friction: 6,
                tension: 40,
                useNativeDriver: true,
              }),
            ]),
          ]).start();
        } else {
          // Firebase email sent, show success and go back
          setStep('success');
          Alert.alert(
            'Reset Email Sent! 📧', 
            `Password reset email sent to ${email}.\n\nPlease check your inbox and follow the instructions to reset your password.`,
            [{ text: 'OK', onPress: onBack }]
          );
        }
      } else {
        Alert.alert('Error', result.message);
      }
    } catch (error) {
      console.error('Send reset email error:', error);
      Alert.alert('Error', 'An error occurred while sending reset email. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!newPassword.trim() || !confirmPassword.trim()) {
      Alert.alert('Error', 'Please enter both password fields');
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    if (newPassword.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters long');
      return;
    }

    console.log('🔄 Starting password reset process...');
    console.log('📧 Email:', email);
    console.log('🔑 Token:', resetToken);
    console.log('🔐 New password length:', newPassword.length);
    console.log('🛠️ Auth service:', authService ? 'Available' : 'Not available');
    
    setIsLoading(true);
    
    try {
      const result = await authService.resetPassword(email, newPassword, resetToken);
      console.log('📋 Reset result:', result);
      
      if (result.success) {
        Alert.alert(
          'Success! 🎉', 
          result.message || 'Your password has been reset successfully. You can now log in with your new password.',
          [{ text: 'OK', onPress: onBack }]
        );
      } else {
        console.log('❌ Reset failed:', result.message);
        Alert.alert('Error', result.message);
      }
    } catch (error) {
      console.error('❌ Reset password error:', error);
      Alert.alert('Error', 'An error occurred while resetting password. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePressIn = () => {
    Animated.spring(buttonScale, {
      toValue: 0.9,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(buttonScale, {
      toValue: 1,
      friction: 3,
      tension: 40,
      useNativeDriver: true,
    }).start();
  };
  
  // Focus animations
  const handleEmailFocus = () => {
    setEmailFocused(true);
    Animated.timing(emailBgAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: false,
    }).start();
  };
  
  const handleEmailBlur = () => {
    setEmailFocused(false);
    Animated.timing(emailBgAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  };

  const handlePasswordFocus = () => {
    setPasswordFocused(true);
    Animated.timing(passwordBgAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: false,
    }).start();
  };
  
  const handlePasswordBlur = () => {
    setPasswordFocused(false);
    Animated.timing(passwordBgAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  };

  const handleConfirmPasswordFocus = () => {
    setConfirmPasswordFocused(true);
    Animated.timing(confirmPasswordBgAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: false,
    }).start();
  };
  
  const handleConfirmPasswordBlur = () => {
    setConfirmPasswordFocused(false);
    Animated.timing(confirmPasswordBgAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  };

  
  // Interpolate background colors
  const emailBgColor = emailBgAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(255, 255, 255, 0.1)', 'rgba(255, 255, 255, 0.15)']
  });
  
  const emailBorderColor = emailBgAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(255, 255, 255, 0.1)', '#E94057']
  });
  
  const passwordBgColor = passwordBgAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(255, 255, 255, 0.1)', 'rgba(255, 255, 255, 0.15)']
  });

  const confirmPasswordBgColor = confirmPasswordBgAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(255, 255, 255, 0.1)', 'rgba(255, 255, 255, 0.15)']
  });
  
  const passwordBorderColor = passwordBgAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(255, 255, 255, 0.1)', '#E94057']
  });

  const confirmPasswordBorderColor = confirmPasswordBgAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(255, 255, 255, 0.1)', '#E94057']
  });

  const renderEmailStep = () => (
    <>
      <View style={styles.iconContainer}>
        <Ionicons name="lock-closed" size={48} color="#E94057" />
      </View>
      <Text style={styles.title}>Forgot Password?</Text>
      <Text style={styles.subtitle}>Enter your email address to get a reset token</Text>
      
      <View style={styles.inputWrapper}>
        <Animated.View 
          style={[
            styles.inputContainer,
            {
              backgroundColor: emailBgColor,
              borderColor: emailBorderColor,
            }
          ]}
        >
          <Animated.View
            style={{
              opacity: emailOpacity,
              transform: [{ translateX: emailTranslateX }],
              width: '100%',
            }}
          >
            <TextInput
              style={styles.input}
              placeholder="Email Address"
              placeholderTextColor="#a0a0a0"
              value={email}
              onChangeText={setEmail}
              onFocus={handleEmailFocus}
              onBlur={handleEmailBlur}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </Animated.View>
        </Animated.View>
      </View>
      
      <Animated.View style={{ transform: [{ scale: buttonScale }], width: '100%' }}>
        <TouchableOpacity 
          style={[styles.button, isLoading && styles.buttonDisabled]} 
          onPress={handleSendResetEmail}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          disabled={isLoading}
        >
          <LinearGradient
            colors={['#00377A', '#19508c']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.buttonGradient}
          >
            <Text style={styles.buttonText}>
              {isLoading ? 'Generating...' : 'Get Reset Token'}
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </Animated.View>
    </>
  );

  const renderTokenStep = () => (
    <>
      <View style={styles.iconContainer}>
        <Ionicons name="key" size={48} color="#4CAF50" />
      </View>
      <Text style={styles.title}>Reset Your Password</Text>
      <Text style={styles.subtitle}>Use the token below to reset your password</Text>
      
      <View style={styles.tokenContainer}>
        <Text style={styles.tokenLabel}>Your Reset Token:</Text>
        <Text style={styles.tokenText}>{resetToken}</Text>
        <Text style={styles.tokenNote}>This token expires in 24 hours</Text>
      </View>
      
      <View style={styles.inputWrapper}>
        <Animated.View 
          style={[
            styles.inputContainer,
            {
              backgroundColor: passwordBgColor,
              borderColor: passwordBorderColor,
            }
          ]}
        >
          <Animated.View
            style={{
              opacity: passwordOpacity,
              transform: [{ translateX: passwordTranslateX }],
              width: '100%',
            }}
          >
            <TextInput
              style={styles.input}
              placeholder="New Password"
              placeholderTextColor="#a0a0a0"
              value={newPassword}
              onChangeText={setNewPassword}
              onFocus={handlePasswordFocus}
              onBlur={handlePasswordBlur}
              secureTextEntry
            />
          </Animated.View>
        </Animated.View>
      </View>

      <View style={styles.inputWrapper}>
        <Animated.View 
          style={[
            styles.inputContainer,
            {
              backgroundColor: confirmPasswordBgColor,
              borderColor: confirmPasswordBorderColor,
            }
          ]}
        >
          <Animated.View
            style={{
              opacity: confirmPasswordOpacity,
              transform: [{ translateX: confirmPasswordTranslateX }],
              width: '100%',
            }}
          >
            <TextInput
              style={styles.input}
              placeholder="Confirm New Password"
              placeholderTextColor="#a0a0a0"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              onFocus={handleConfirmPasswordFocus}
              onBlur={handleConfirmPasswordBlur}
              secureTextEntry
            />
          </Animated.View>
        </Animated.View>
      </View>
      
      <Animated.View style={{ transform: [{ scale: buttonScale }], width: '100%' }}>
        <TouchableOpacity 
          style={[styles.button, isLoading && styles.buttonDisabled]} 
          onPress={handleResetPassword}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          disabled={isLoading}
        >
          <LinearGradient
            colors={['#00377A', '#19508c']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.buttonGradient}
          >
            <Text style={styles.buttonText}>
              {isLoading ? 'Resetting...' : 'Reset Password'}
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </Animated.View>
    </>
  );


  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === "ios" ? "padding" : "padding"}
      style={styles.container}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
    >
      <LinearGradient
        colors={['#1a1a2e', '#16213e', '#0f3460']}
        style={styles.gradientBackground}
      />
      <Animated.View 
        style={[
          styles.formContainer,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }]
          }
        ]}
      >
        {step === 'email' ? renderEmailStep() : step === 'token' ? renderTokenStep() : renderEmailStep()}
        
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <Ionicons name="arrow-back" size={20} color="#d1d1d1" />
          <Text style={styles.backButtonText}>Back to Login</Text>
        </TouchableOpacity>
      </Animated.View>
    </KeyboardAvoidingView>
  );
};

// Removed width variable - using responsive utilities instead

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gradientBackground: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  formContainer: {
    width: '90%',
    maxWidth: 400,
    padding: 24,
    borderRadius: 16,
    backgroundColor: '#1e233c',
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 10,
  },
  iconContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#d1d1d1',
    marginBottom: 28,
    textAlign: 'center',
    lineHeight: 22,
  },
  inputWrapper: {
    marginBottom: 12,
  },
  inputContainer: {
    height: 55,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: "#1e233c",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  input: {
    height: '100%',
    width: '100%',
    paddingHorizontal: 18,
    fontSize: 16,
    color: '#fff',
  },
  button: {
    marginTop: 12,
    height: 55,
    borderRadius: 12,
    overflow: 'hidden',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonGradient: {
    height: '100%',
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    paddingVertical: 12,
  },
  backButtonText: {
    color: '#d1d1d1',
    fontSize: 16,
    marginLeft: 8,
  },
  tokenContainer: {
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(76, 175, 80, 0.3)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    alignItems: 'center',
  },
  tokenLabel: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  tokenText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: 'monospace',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginBottom: 8,
    letterSpacing: 1,
  },
  tokenNote: {
    color: '#ccc',
    fontSize: 12,
    textAlign: 'center',
  },
});

export default ForgotPasswordForm;
