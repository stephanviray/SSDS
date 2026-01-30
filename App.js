import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  View, 
  StyleSheet, 
  StatusBar, 
  Text, 
  TouchableOpacity, 
  Alert, 
  InteractionManager,
  FlatList, 
  Dimensions, 
  RefreshControl,
  Image,
  Animated,
  Easing,
  Platform,
  AppState,
  TextInput
  
} from 'react-native';
import { 
  scale, 
  scaleFont, 
  wp, 
  hp, 
  screenWidth, 
  screenHeight,
  isSmallScreen,
  isLargeScreen,
  getResponsivePadding,
  getResponsiveFontSize,
  getTouchTargetSize,
  getCardWidth,
  getCardHeight,
  getNavItemWidth,
  getNavHeight,
  getHeaderHeight,
  getAvatarSize,
  getButtonHeight,
  getButtonPadding,
  getInputHeight,
  getInputPadding,
  spacing,
  borderRadius,
  fontSize,
  iconSize
} from './utils/responsive';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import LoginForm from './components/LoginForm';
import RegisterForm from './components/RegisterForm';
import ForgotPasswordForm from './components/ForgotPasswordForm';
import ConnectionForm from './components/ConnectionForm';
import CameraView from './components/CameraView';
import CameraViewScreen from './components/CameraViewScreen';
import WifiSetupModal from './components/WifiSetupModal';
import ProfileScreen from './components/ProfileScreen';
import NotificationsScreen from './components/NotificationsScreen';
import CustomAlert from './components/CustomAlert';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as FileSystem from 'expo-file-system';
import { format } from 'date-fns';
import ShareDeviceScreen from './components/ShareDeviceScreen';
import API_CONFIG from './api-config';
import { sha256Hex } from './services/SecurityUtils.js';
import FIREBASE_CONFIG from './config/firebaseConfig';
import FirebaseAuthService from './services/FirebaseAuthService';
import notificationService from './services/NotificationService';
import { useGoogleDriveMonitor } from './components/GoogleDriveMonitor';
import io from 'socket.io-client';
import cameraAuthService from './components/CameraAuthorizationService';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Vibration } from 'react-native';
// FCM removed - using Expo notifications only
// Use responsive dimensions
const CARD_WIDTH = getCardWidth();
const SPACING = wp(3);

// Use the API configuration
const API_BASE_URL = API_CONFIG.BASE_URL;

const App = () => {
  const [previewFrames, setPreviewFrames] = useState({});
  const [isConnected, setIsConnected] = useState(false);
  const [googleSheetsAuth, setGoogleSheetsAuth] = useState(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [cameraIP, setCameraIP] = useState('');
  const [cameraName, setCameraName] = useState('');
  const [cameraLocation, setCameraLocation] = useState('');
  const [socketUrl, setSocketUrl] = useState(null);
  const [videoConfig, setVideoConfig] = useState(null);
  const [isProcessingFrame, setIsProcessingFrame] = useState(false);
  const [frameRate, setFrameRate] = useState(30);
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [showLogin, setShowLogin] = useState(true);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showAddCamera, setShowAddCamera] = useState(false);
  const [selectedCamera, setSelectedCamera] = useState(null);
  const [selectedCameras, setSelectedCameras] = useState([]);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [showWifiSetup, setShowWifiSetup] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [currentLocation, setCurrentLocation] = useState(null);
  const [locationPermission, setLocationPermission] = useState(false);
  const loginRefreshDoneRef = useRef(false);
  const lastAppStateRef = useRef(AppState.currentState || 'active');
  const lastRefreshAtRef = useRef(0);
  const refreshInFlightRef = useRef(false);
  
  // Custom Alert State
  const [showCustomAlert, setShowCustomAlert] = useState(false);
  const [alertData, setAlertData] = useState({
    title: '',
    message: '',
    type: 'success',
    buttons: []
  });

  // Helper function to show custom alerts
  const showAlert = (title, message, type = 'success', buttons = []) => {
    setAlertData({ title, message, type, buttons });
    setShowCustomAlert(true);
  };

  // Improve typing visibility globally for all TextInput components
  useEffect(() => {
    try {
      if (TextInput) {
        // Initialize defaultProps if missing
        if (!TextInput.defaultProps) TextInput.defaultProps = {};
        TextInput.defaultProps.placeholderTextColor = '#9fb0c0';
        TextInput.defaultProps.selectionColor = '#1E90FF';
        TextInput.defaultProps.cursorColor = '#FFFFFF';
        TextInput.defaultProps.keyboardAppearance = 'dark';
        // Ensure text is visible by default if a screen forgets to style
        TextInput.defaultProps.style = [
          TextInput.defaultProps.style || {},
          { color: '#ffffff' }
        ];
      }
    } catch {}
  }, []);

  // Google Drive monitoring
  const {
    startMonitoring,
    stopMonitoring,
    manualCheck,
    isMonitoring,
    status: driveStatus
  } = useGoogleDriveMonitor(notificationService, currentUser);
  const [webViewHTML, setWebViewHTML] = useState(`
   <!DOCTYPE html>
  <html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>Video Player</title>
    <style>
      body, html { 
        margin: 0; 
        padding: 0; 
        width: 100%; 
        height: 100%; 
        overflow: hidden; 
        background-color: #000;
        touch-action: none;
      }
      #videoPlayer {
        width: 100%;
        height: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        position: relative;
      }
      img {
        max-width: 100%;
        max-height: 100%;
        object-fit: contain;
        will-change: transform;
      }
      .status {
        position: absolute;
        bottom: 10px;
        left: 10px;
        color: white;
        background-color: rgba(0,0,0,0.5);
        padding: 5px 10px;
        border-radius: 20px;
        font-family: Arial, sans-serif;
        font-size: 12px;
        font-weight: bold;
      }
    </style>
  </head>
  <body>
    <div id="videoPlayer">
      <img id="videoElement" src="" alt="Video stream">
      <div class="status" id="status">Waiting for video...</div>
    </div>
    
    <script>
      let statusElement = document.getElementById('status');
      let imgElement = document.getElementById('videoElement');
      let frameCount = 0;
      let lastTime = Date.now();
      let fps = 0;
      let bufferSize = 0;
      let showingFrame = false;
      
      function updateFrame(base64data) {
        if (showingFrame) return;
        
        showingFrame = true;
        requestAnimationFrame(() => {
          try {
            imgElement.src = 'data:image/jpeg;base64,' + base64data;
            frameCount++;
            showingFrame = false;
          } catch (error) {
            console.error('Error updating frame:', error);
            showingFrame = false;
          }
        });
      }

      document.addEventListener('message', function(event) {
        try {
          const message = JSON.parse(event.data);

          if (message.type === 'videoFrame') {
            updateFrame(message.data);
            
            const now = Date.now();
            if (now - lastTime >= 1000) {
              fps = frameCount / ((now - lastTime) / 1000);
              statusElement.innerText = 'FPS: ' + fps.toFixed(1);
              frameCount = 0;
              lastTime = now;
            }
          }
        } catch (error) {
          console.error('WebView error:', error);
          statusElement.innerText = 'Error: ' + error.message;
        }
      });
      
      window.addEventListener('load', function() {
        window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'viewReady'
        }));
      });
    </script>
  </body>
  </html>
`);
  const tabBarAnimation = useRef(new Animated.Value(0)).current;
  const [navBarWidth, setNavBarWidth] = useState(screenWidth);
  const tabItemWidth = navBarWidth / 4;
  const indicatorWidth = tabItemWidth * 0.5;

  const flatListRef = useRef(null);
  const webViewRef = useRef(null);
  const lastFrameTime = useRef(0);
  const frameQueue = useRef([]);
  const frameProcessorTimeout = useRef(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  // Add these refs after other refs
  const homeIconAnim = useRef(new Animated.Value(1)).current;
  const wifiIconAnim = useRef(new Animated.Value(1)).current;
  const addIconAnim = useRef(new Animated.Value(1)).current;
  const profileIconAnim = useRef(new Animated.Value(1)).current;

  // Add notification state after other state declarations
  const [notificationCount, setNotificationCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showNotificationsScreen, setShowNotificationsScreen] = useState(false);
  const [showShareDevice, setShowShareDevice] = useState(false);
  const [pendingShares, setPendingShares] = useState([]);
  const [showSocketIOCameraView, setShowSocketIOCameraView] = useState(false);

  // Function to check camera status using HTTP
  const checkCameraStatus = useCallback(async (camera) => {
    try {
      // Get IP address from different possible field names
      const cameraIP = camera.ip || camera.ipAddress || camera.ip_address;
      const cameraPort = camera.port || 3001;
      
      if (!cameraIP) {
        console.log('❌ No IP address found for camera:', camera);
        return 'Offline';
      }
      
      // Test HTTP connection to the CCTV server
      const testUrl = `http://${cameraIP}:${cameraPort}`;
      console.log('📡 Checking camera status at:', testUrl);
      
      return new Promise((resolve) => {
        const timeout = setTimeout(() => {
          resolve('Offline');
        }, 5000);

        fetch(testUrl, { 
          method: 'GET',
          timeout: 5000 
        })
        .then(response => {
          clearTimeout(timeout);
          if (response.ok) {
            console.log('✅ Camera is online:', camera.name || camera.ipAddress);
            resolve('Online');
          } else {
            console.log('⚠️ Camera responded but with error:', response.status);
            resolve('Online'); // Still consider it online if it responds
          }
        })
        .catch(error => {
          clearTimeout(timeout);
          console.log('❌ Camera connection failed:', camera.name || camera.ipAddress, error.message);
          resolve('Offline');
        });
      });
    } catch (error) {
      console.log('❌ Camera status check error:', error);
      return 'Offline';
    }
  }, []);

  // Function to refresh camera statuses
  const refreshCameraStatuses = useCallback(async () => {
    if (!currentUser) return;
    
    setRefreshing(true);
    
    try {
      const updatedCameras = await Promise.all(
        currentUser.cameras.map(async (camera) => {
          const status = await checkCameraStatus(camera);
          return { ...camera, status };
        })
      );

      const updatedUser = { ...currentUser, cameras: updatedCameras };
      setCurrentUser(updatedUser);

      // Update users list
      const updatedUsers = users.map((user) =>
        user.username === currentUser.username ? updatedUser : user
      );
      setUsers(updatedUsers);
    } catch (error) {
      console.error('Error refreshing camera statuses:', error);
    } finally {
      setRefreshing(false);
    }
  }, [currentUser, users, checkCameraStatus]);

  // Handle pull-to-refresh
  const onRefresh = useCallback(() => {
    refreshCameraStatuses();
    getCurrentLocation(); // Also refresh location
  }, [refreshCameraStatuses]);

  // Initialize authentication (Firebase) on app start
  useEffect(() => {
    // Restore persisted login session if available
    const restoreSession = async () => {
      try {
        const stored = await AsyncStorage.getItem('current_user');
        if (stored) {
          const user = JSON.parse(stored);
          if (user && user.username) {
            setCurrentUser(user);
            setShowLogin(false);
            // Ensure post-login refresh runs once
            loginRefreshDoneRef.current = false;
          }
        }
      } catch {}
    };
    restoreSession();

    const initializeAuth = async () => {
      try {
        console.log('🔑 Initializing Firebase authentication...');
        
        // Try Firebase Auth first
        if (FIREBASE_CONFIG.USE_FIREBASE_AUTH) {
          try {
            const authService = new FirebaseAuthService();
            const connectionTest = await authService.testConnection();
            if (connectionTest.success) {
              setGoogleSheetsAuth(authService);
              const users = await authService.getUsersFromSheets();
              setUsers(users);
              console.log('✅ Firebase authentication initialized');
              return;
            }
          } catch (firebaseError) {
            console.warn('❌ Firebase Auth failed, falling back to simple service:', firebaseError.message);
          }
        }
        
        // Fallback to simple email service
        console.log('📧 Using pure Firebase for auth...');
        try {
          const firebaseService = new FirebaseAuthService();
          setGoogleSheetsAuth(firebaseService);
          await loadUsersFromSheets(firebaseService);
        } catch (e) {
          console.error('Firebase init failed:', e?.message || String(e));
          setGoogleSheetsAuth(null);
          setUsers([]);
        }
        
      } catch (error) {
        console.error('Error initializing auth:', error);
        await loadLocalUsers();
      }
    };

    const loadLocalUsers = async () => {
      // Local storage removed - users are now only stored in cloud
      setUsers([]);
    };

    const loadUsersFromSheets = async (authService) => {
      try {
        const sheetsUsers = await authService.getUsersFromSheets();
        setUsers(sheetsUsers);
      } catch (error) {
        console.error('Failed to load users from Firebase:', error);
        await loadLocalUsers();
      }
    };

    initializeAuth();
  }, []);

  // Initialize notification service
  useEffect(() => {
    // Shared handler for updating notification count
    const updateNotificationCount = async () => {
      try {
        const unreadCount = await notificationService.getFilteredUnreadCount(currentUser);
        setNotificationCount(unreadCount);
        console.log('🔔 Notification badge updated:', unreadCount);
      } catch (error) {
        console.error('Error updating notification count:', error);
      }
    };

    const initializeNotifications = async () => {
      try {
        await notificationService.initialize();
        console.log('✅ Notification service initialized');
        // FCM token request removed - using Expo notifications only
        
        // Set up notification listeners - update count for ALL notification events
        notificationService.addListener('new_notification', updateNotificationCount);
        notificationService.addListener('notification_read', updateNotificationCount);
        notificationService.addListener('all_notifications_read', updateNotificationCount);
        notificationService.addListener('notifications_cleared', updateNotificationCount);
        notificationService.addListener('notifications_deleted', updateNotificationCount);
        
        // Handle foreground notifications
        const handleForegroundNotification = (notification) => {
          console.log('📱 Foreground notification received:', notification.title);
          // You can add custom foreground behavior here
          // For example, show an immediate alert or navigate to camera view
        };

        const handleSmokeDetectionForeground = (notification) => {
          console.log('🚨 Smoke detection in foreground!', notification);
          
          // Vibrate for 5 seconds when smoke is detected
          try {
            // Use robust repeated pulses (~5s) for better reliability across Expo/Android/iOS
            Vibration.vibrate([0, 1000, 200, 1000, 200, 1000, 200, 1000, 200, 1000], false);
            console.log('📳 Vibration started for smoke detection');
          } catch (vibrationError) {
            console.warn('⚠️ Vibration failed:', vibrationError);
          }
          
          // Show immediate alert for smoke detection
          Alert.alert(
            '🚨 Smoke Detected!',
            `${notification.message}\nLocation: ${notification.location}\nConfidence: ${(notification.confidenceLevel * 100).toFixed(0)}%`,
            [
              { text: 'View Details', onPress: () => {
                // Stop vibration when user interacts
                try {
                  Vibration.cancel();
                  console.log('📳 Vibration cancelled by user action');
                } catch (e) {
                  console.warn('⚠️ Failed to cancel vibration:', e);
                }
                // Navigate to notifications screen or camera view
                console.log('Navigate to notification details');
              }},
              { text: 'Dismiss', onPress: () => {
                // Stop vibration when user dismisses
                try {
                  Vibration.cancel();
                  console.log('📳 Vibration cancelled by user dismiss');
                } catch (e) {
                  console.warn('⚠️ Failed to cancel vibration:', e);
                }
              }, style: 'cancel' }
            ],
            { cancelable: false }
          );
        };

        notificationService.addListener('foreground_notification', handleForegroundNotification);
        notificationService.addListener('smoke_detection_foreground', handleSmokeDetectionForeground);

        // Set initial notification count
        await updateNotificationCount();

      } catch (error) {
        console.error('❌ Failed to initialize notification service:', error);
      }
    };

    initializeNotifications();
    
    // Cleanup listeners on unmount
    return () => {
      notificationService.removeListener('new_notification', updateNotificationCount);
      notificationService.removeListener('notification_read', updateNotificationCount);
      notificationService.removeListener('all_notifications_read', updateNotificationCount);
      notificationService.removeListener('notifications_cleared', updateNotificationCount);
      notificationService.removeListener('notifications_deleted', updateNotificationCount);
    };
  }, []);

  // FCM background notifications removed - using Expo notifications only

  // Local storage removed - users are now only stored in cloud

// Disabled - using WebViewCameraStream instead
// const fetchPreviewFrame = useCallback(async (camera) => {
//   // This function has been replaced by WebViewCameraStream component
//   return null;
// }, []);
// Add after other useEffects
// Load a single preview frame per camera via temporary Socket.IO connection
const loadPreviewForCamera = useCallback((camera) => {
  return new Promise((resolve) => {
    try {
      const cameraIP = camera.ip || camera.ipAddress || camera.ip_address;
      const cameraPort = camera.port || 3001;
      if (!cameraIP) return resolve(null);

      const socketUrl = `http://${cameraIP}:${cameraPort}`;
      const socket = io(socketUrl, {
        transports: ['websocket', 'polling'],
        timeout: 6000,
        forceNew: true,
      });

      let settled = false;
      const settle = (value) => {
        if (settled) return;
        settled = true;
        try { socket.disconnect(); } catch {}
        resolve(value || null);
      };

      const timeoutId = setTimeout(() => settle(null), 6500);

      socket.on('connect_error', () => settle(null));
      socket.on('disconnect', () => settle(null));

      socket.on('camera_feed', (frameData) => {
        if (frameData && frameData.imageData) {
          clearTimeout(timeoutId);
          settle(frameData.imageData);
        }
      });
    } catch (e) {
      resolve(null);
    }
  });
}, []);

// Kick off preview loading with limited concurrency
useEffect(() => {
  const run = async () => {
    try {
      const list = (currentUser?.cameras || []).filter(c => !c?.requestType && !c?.pending);
      const pending = list.filter(c => !(previewFrames[c.ip || c.ipAddress || c.ip_address]));
      if (pending.length === 0) return;

      const concurrency = 2;
      let index = 0;
      const workers = new Array(Math.min(concurrency, pending.length)).fill(0).map(async () => {
        while (index < pending.length) {
          const current = pending[index++];
          const frame = await loadPreviewForCamera(current);
          if (frame) {
            const key = current.ip || current.ipAddress || current.ip_address;
            setPreviewFrames((prev) => ({ ...prev, [key]: frame }));
          }
        }
      });
      await Promise.all(workers);
    } catch {}
  };
  run();
}, [currentUser?.cameras, loadPreviewForCamera]);

  // Google Drive monitoring effect
  useEffect(() => {
    if (currentUser) {
      console.log('🔍 Starting Google Drive monitoring...');
      startMonitoring();
    }
    
    return () => {
      console.log('⏹️ Stopping Google Drive monitoring...');
      stopMonitoring();
    };
  }, [currentUser, startMonitoring, stopMonitoring]);

  // Helper: trigger a guarded refresh (debounced and non-reentrant)
  const triggerGuardedRefresh = useCallback(async () => {
    const now = Date.now();
    if (refreshInFlightRef.current) return;
    if (now - (lastRefreshAtRef.current || 0) < 2500) return; // debounce ~2.5s
    refreshInFlightRef.current = true;
    try {
      await refreshCameraStatuses();
    } catch {}
    try { await manualCheck(); } catch {}
    try { 
      const filteredCount = await notificationService.getFilteredUnreadCount(currentUser);
      setNotificationCount(filteredCount); 
    } catch {}
    lastRefreshAtRef.current = Date.now();
    refreshInFlightRef.current = false;
  }, [refreshCameraStatuses, manualCheck]);

  // Update notification count when currentUser changes
  useEffect(() => {
    const updateNotificationCount = async () => {
      if (currentUser) {
        try {
          const filteredCount = await notificationService.getFilteredUnreadCount(currentUser);
          setNotificationCount(filteredCount);
        } catch (error) {
          console.error('Error updating notification count:', error);
        }
      }
    };
    
    updateNotificationCount();
  }, [currentUser]);

  // One-time auto refresh right after login when user becomes available
  useEffect(() => {
    const run = async () => {
      if (currentUser && !loginRefreshDoneRef.current) {
        await triggerGuardedRefresh();
        loginRefreshDoneRef.current = true;
      }
    };
    run();
  }, [currentUser, triggerGuardedRefresh]);

  // Single refresh each time app returns to foreground (once per transition)
  useEffect(() => {
    const onAppStateChange = async (nextState) => {
      const prev = lastAppStateRef.current;
      lastAppStateRef.current = nextState;
      if (prev && prev.match(/inactive|background/) && nextState === 'active' && currentUser) {
        await triggerGuardedRefresh();
      }
    };
    const sub = AppState.addEventListener('change', onAppStateChange);
    return () => { try { sub.remove(); } catch {} };
  }, [currentUser, triggerGuardedRefresh]);

  // Get location when user logs in and update automatically
  useEffect(() => {
    if (currentUser && !showLogin) {
      // Get phone location immediately
      getCurrentLocation();
      
      // Update location every 5 minutes automatically
      const locationInterval = setInterval(() => {
        getCurrentLocation();
      }, 5 * 60 * 1000); // 5 minutes
      
      return () => clearInterval(locationInterval);
    }
  }, [currentUser, showLogin]);

  // Handle bypass login for UI development
  const handleBypassLogin = (user) => {
    setCurrentUser(user);
    setActiveTab('home'); // Reset to home tab after bypass login
  };

  // Update avatar handler
  const handleChangeAvatar = async (base64OrDataUrl) => {
    if (!currentUser?.username) return;
    try {
      // Prefer FirebaseAuthService if available for realtime DB sync
      if (googleSheetsAuth && typeof googleSheetsAuth.updateUserProfileImage === 'function') {
        const res = await googleSheetsAuth.updateUserProfileImage(currentUser.username, base64OrDataUrl);
        if (!res || res.success === false) {
          throw new Error(res?.message || 'Cloud update failed');
        }
      }

      const updatedUser = { ...currentUser, profileImage: base64OrDataUrl };
      setCurrentUser(updatedUser);
      setUsers((prev) => prev.map(u => u.username === updatedUser.username ? updatedUser : u));
      // Persist to session so it won't revert on reload
      try { await AsyncStorage.setItem('current_user', JSON.stringify(updatedUser)); } catch {}
    } catch (e) {
      Alert.alert('Avatar Update Failed', e?.message || 'Could not update profile photo');
      throw e;
    }
  };

  // Realtime subscribe to profile image changes (Firebase) to update UI immediately
  useEffect(() => {
    let unsubscribe = null;
    try {
      if (currentUser?.username && googleSheetsAuth && typeof googleSheetsAuth.onUserProfileImageChange === 'function') {
        unsubscribe = googleSheetsAuth.onUserProfileImageChange(currentUser.username, (newImg) => {
          const safeImg = newImg || null;
          setCurrentUser((prev) => {
            if (!prev) return prev;
            const next = { ...prev, profileImage: safeImg || prev.profileImage };
            // Persist to session
            try { AsyncStorage.setItem('current_user', JSON.stringify(next)); } catch {}
            return next;
          });
          setUsers((prev) => prev.map(u => u.username === currentUser.username ? { ...u, profileImage: safeImg || u.profileImage } : u));
        });
      }
    } catch {}
    return () => { try { unsubscribe && unsubscribe(); } catch {} };
  }, [currentUser?.username, googleSheetsAuth]);

  // Handle login with cloud auth integration
  const handleLogin = async (username, password) => {
    setAuthLoading(true);
    
    try {
      const inputId = (username || '').trim();
      const inputPass = (password || '').trim();

      if (!inputId || !inputPass) {
        Alert.alert('Error', 'Please enter both username/email and password');
        return false;
      }

      // Try cloud authentication only
      if (googleSheetsAuth) {
        try {
          const result = await googleSheetsAuth.loginUser(inputId, inputPass, users);
          if (result.success) {
            setCurrentUser(result.user);
            setActiveTab('home'); // Reset to home tab after successful login
            const src = result.source || 'firebase';
            console.log(`✅ Login successful via ${src}`);
            try { await notificationService.registerDeviceForPush(result.user?.username || result.user?.email || 'user'); } catch {}
            // Persist session
            try { await AsyncStorage.setItem('current_user', JSON.stringify(result.user)); } catch {}
            // Mark one-time post-login refresh as pending
            loginRefreshDoneRef.current = false;
            return true;
          }
        } catch (authError) {
          console.warn('Cloud login failed:', authError.message);
          // No local fallback when Firebase is required
        }
      }

      // No local authentication fallback

      Alert.alert('Login Failed', 'Invalid username/email or password');
      return false;

    } catch (error) {
      console.error('Login error:', error);
      Alert.alert('Login Error', 'An error occurred during login. Please try again.');
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  // Add bypass method to login function
  handleLogin.bypass = handleBypassLogin;

  // Handle registration with cloud integration
  const handleRegister = async (newUser) => {
    setAuthLoading(true);
    
    try {
      const payload = {
        firstname: newUser.firstname || '',
        lastname: newUser.lastname || '',
        email: (newUser.email || '').trim(),
        username: (newUser.username || newUser.email || '').trim(),
        phone_number: newUser.phone_number || '',
        password: newUser.password || '',
      };

      // Validate required fields
      if (!payload.username || !payload.email || !payload.password) {
        Alert.alert('Error', 'Please fill in all required fields (username, email, password)');
        return false;
      }

      let remoteSucceeded = false;
      let errorMessage = '';

      // Try cloud registration with automatic writing
      if (googleSheetsAuth) {
        try {
          const result = await googleSheetsAuth.registerUser(payload, users);
          if (result.success) {
            console.log('✅ User registration processed');
            
            // Update local users state
            const updatedUsers = [...users, result.user];
            setUsers(updatedUsers);
            
            // Check if automatic sync worked (Firebase method)
            if (result.sheetsSync && result.sheetsSync.success) {
              const method = result.sheetsSync.method || 'cloud';
              console.log(`🎉 User automatically added to ${method}!`);
              errorMessage = `Account created and automatically synced to ${method}! You can login from any device.`;
              remoteSucceeded = true;
            } else {
              console.log('📋 Manual sync may be required');
              if (result.sheetsSync && result.sheetsSync.instructions) {
                errorMessage = `Account created! ${result.sheetsSync.instructions.instructions.join(' ')}`;
              } else {
                errorMessage = 'Account created locally. Will sync when connection is available.';
              }
              remoteSucceeded = true; // Still successful locally
            }
          }
        } catch (authError) {
          console.warn('Registration failed:', authError.message);
          errorMessage = authError.message;
        }
      }

      // Fallback to local registration if cloud failed
      if (!remoteSucceeded) {
        try {
          // Check if user exists locally
          const existing = users.find(u => 
            (u.username || '').toLowerCase() === payload.username.toLowerCase() ||
            (u.email || '').toLowerCase() === payload.email.toLowerCase()
          );
          
          if (existing) {
            Alert.alert('Error', 'User with this username or email already exists');
            return false;
          }

          // Add to local state only
          const updatedUsers = [...users, { ...payload, cameras: [] }];
          setUsers(updatedUsers);
        } catch (localError) {
          console.error('Local registration failed:', localError);
          Alert.alert('Registration Error', 'Failed to register user. Please try again.');
          return false;
        }
      }

      // Show success message with custom design
      if (remoteSucceeded) {
        showAlert(
          'Registration Successful!',
          'Your account is ready! You can now login to your account.',
          'success',
          [
            {
              text: 'Get Started',
              onPress: () => {
                setShowCustomAlert(false);
                setShowLogin(true);
              },
              style: 'primary'
            }
          ]
        );
      } else {
        showAlert(
          'Account Created 📱',
          `Your account is saved locally. ${errorMessage ? `Error: ${errorMessage}` : 'It will sync to the cloud when you have internet connection.'}`,
          'info',
          [
            {
              text: 'Continue',
              onPress: () => {
                setShowCustomAlert(false);
                setShowLogin(true);
              },
              style: 'primary'
            }
          ]
        );
      }
      return true;

    } catch (error) {
      console.error('Registration error:', error);
      Alert.alert('Registration Error', 'An unexpected error occurred. Please try again.');
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  // Handle logout
  const handleLogout = () => {
    setCurrentUser(null);
    setActiveTab('home'); // Reset to home tab for next login
    setIsConnected(false);
    setSocketUrl(null);
    setVideoConfig(null);
    frameQueue.current = [];
    setSelectedCamera(null);
    setSelectedCameras([]);
    setIsSelectionMode(false);
    try { AsyncStorage.removeItem('current_user'); } catch {}
  };

  // Handle switching to the registration form
  const handleSwitchToRegister = () => {
    setShowLogin(false);
  };

  // Handle switching to the login form
  const handleSwitchToLogin = () => {
    setShowLogin(true);
    setShowForgotPassword(false);
  };

  // Simple location for Expo Go - no GPS dependency
  const getCurrentLocation = async () => {
    console.log('🌍 Setting location for Expo Go...');
    
    // Set a static location immediately - no GPS needed
    setCurrentLocation('Getting city...');
    
    // Try GPS in background (optional for Expo Go)
    setTimeout(async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const location = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Lowest,
            timeout: 2000,
          });
          
          const address = await Location.reverseGeocodeAsync({
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          });
          
          if (address && address.length > 0) {
            const city = address[0].city || address[0].district || '';
            if (city) {
              setCurrentLocation(city);
            }
          }
        }
      } catch (error) {
        console.log('GPS failed, keeping static location');
      }
    }, 1000);
  };

  // Handle switching to forgot password form
  const handleSwitchToForgotPassword = () => {
    setShowForgotPassword(true);
    setShowLogin(false);
  };

  // Handle going back from forgot password
  const handleBackFromForgotPassword = () => {
    setShowForgotPassword(false);
    setShowLogin(true);
  };



  // Handle adding a new camera
  // Replace the existing handleAddCamera function with this fixed version:

const handleAddCamera = async (newCamera) => {
  try {
    // Ensure currentUser.cameras exists
    const currentCameras = currentUser.cameras || [];
    
    // Check initial camera status
    const initialStatus = await checkCameraStatus(newCamera);
    const cameraWithStatus = {
      ...newCamera,
      status: initialStatus
    };

    // Create updated cameras list
    const updatedCameras = [...currentCameras, cameraWithStatus];

    // Create updated user object
    const updatedUser = {
      ...currentUser,
      cameras: updatedCameras,
    };

    // Update current user state
    setCurrentUser(updatedUser);

    // Update users array
    const updatedUsers = users.map((user) =>
      user.username === currentUser.username ? updatedUser : user
    );
    setUsers(updatedUsers);

    // Automatically sync cameras to cloud
    if (googleSheetsAuth && googleSheetsAuth.updateUserCameras) {
      try {
        console.log('🔄 Attempting to sync cameras to cloud...');
        const syncResult = await googleSheetsAuth.updateUserCameras(currentUser.username, updatedCameras);
        
        if (syncResult.success) {
          console.log('✅ Camera successfully synced to cloud!');
          showAlert(
            'Camera Connected! 📹',
            `Your camera has been added and automatically synced via ${syncResult.method || 'cloud'}! You can now monitor it from anywhere.`,
            'success',
            [
              {
                text: 'View Camera',
                onPress: () => {
                  setShowCustomAlert(false);
                  setShowAddCamera(false);
                },
                style: 'primary'
              }
            ]
          );
        } else {
          console.log('📋 Automatic sync failed, manual sync may be required');
          if (syncResult.instructions) {
            console.log('📝 Manual sync instructions:', syncResult.instructions.instructions.join(' '));
          }
          showAlert(
            'Camera Added! 📱',
            'Your camera has been saved locally. Manual sync may be required for cross-device access.',
            'info',
            [
              {
                text: 'Continue',
                onPress: () => {
                  setShowCustomAlert(false);
                  setShowAddCamera(false);
                },
                style: 'primary'
              }
            ]
          );
        }
      } catch (error) {
        console.error('Cloud sync error:', error);
        Alert.alert('Camera Added! 📱', 'Camera saved locally. Cloud sync failed - you may need to sync manually.');
      }
    } else {
      console.log('📋 No cloud sync available');
      showAlert(
        'Camera Added! 📹',
        'Your camera has been added locally! You can start monitoring it right away.',
        'success',
        [
          {
            text: 'View Camera',
            onPress: () => {
              setShowCustomAlert(false);
              setShowAddCamera(false);
            },
            style: 'primary'
          }
        ]
      );
    }

    // Local storage removed - users are now only stored in cloud
    
    // Clear cache after adding camera
    cameraAuthService.clearCache();

    // Close add camera form
    setShowAddCamera(false);

    // Preview frame fetching disabled - handled by WebViewCameraStream component
    // try {
    //   const frame = await fetchPreviewFrame(cameraWithStatus);
    //   if (frame) {
    //     setPreviewFrames(prev => ({
    //       ...prev,
    //       [cameraWithStatus.ip]: frame
    //     }));
    //   }
    // } catch (error) {
    //   console.error('Error fetching preview frame:', error);
    // }

  } catch (error) {
    console.error('Error adding camera:', error);
    Alert.alert('Error', 'Failed to save camera. Please try again.');
  }
};

  // Handle selecting/deselecting a camera
  const handleSelectCamera = (camera) => {
    if (isSelectionMode) {
      if (selectedCameras.includes(camera)) {
        setSelectedCameras(selectedCameras.filter((cam) => cam.ip !== camera.ip));
      } else {
        setSelectedCameras([...selectedCameras, camera]);
      }
    } else {
      setSelectedCamera(camera);
      setShowSocketIOCameraView(true);
      console.log('🔌 Opening Socket.IO camera view for:', camera.name || camera.ip);
      
      // Setup HTML template for WebView
      const htmlTemplate = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
            <style>
              body {
                margin: 0;
                padding: 0;
                background-color: black;
                overflow: hidden;
                display: flex;
                justify-content: center;
                align-items: center;
                height: 100vh;
                width: 100vw;
              }
              #videoContainer {
                width: 100%;
                height: 100%;
                display: flex;
                justify-content: center;
                align-items: center;
                overflow: hidden;
              }
              #videoElement {
                max-width: 100%;
                max-height: 100%;
                object-fit: contain;
              }
            </style>
          </head>
          <body>
            <div id="videoContainer">
              <img id="videoElement" src="" alt="Camera Stream"/>
            </div>

            <script>
              const videoElement = document.getElementById('videoElement');
              const imageCache = new Map();
              
              document.addEventListener('message', function(event) {
                try {
                  const message = JSON.parse(event.data);
                  if (message.type === 'videoFrame') {
                    const frameData = message.data;
                    
                    // Use cached image if available
                    if (imageCache.has(frameData)) {
                      videoElement.src = imageCache.get(frameData);
                    } else {
                      const imageUrl = 'data:image/jpeg;base64,' + frameData;
                      videoElement.src = imageUrl;
                      
                      // Cache the image (limit cache size)
                      imageCache.set(frameData, imageUrl);
                      if (imageCache.size > 10) {
                        const firstKey = imageCache.keys().next().value;
                        imageCache.delete(firstKey);
                      }
                    }
                  }
                } catch (error) {
                  console.error('Error processing message:', error);
                }
              });
            </script>
          </body>
        </html>
      `;
      
      setVideoConfig(null);
      setWebViewHTML(htmlTemplate);
      setIsConnected(true);
    }
  };

  // Handle long press to enter selection mode
  const handleLongPressCamera = (camera) => {
    if (!isSelectionMode) {
      setIsSelectionMode(true);
      setSelectedCameras([camera]);
    }
  };

  // Handle removing selected cameras
  const handleRemoveSelectedCameras = () => {
    Alert.alert(
      'Remove Cameras',
      `Are you sure you want to remove ${selectedCameras.length} camera(s)?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            // Build remaining list: keep pending/request items and remove selected visible cameras
            const matchesCamera = (a, b) => {
              const ai = (a?.ip || a?.ipAddress || a?.ip_address || '').trim();
              const bi = (b?.ip || b?.ipAddress || b?.ip_address || '').trim();
              const an = (a?.name || a?.camera_name || '').trim().toLowerCase();
              const bn = (b?.name || b?.camera_name || '').trim().toLowerCase();
              return (ai && bi && ai === bi) || (an && bn && an === bn);
            };

            const remainingCameras = (currentUser.cameras || []).filter((cam) => {
              if (cam?.requestType || cam?.pending) return true;
              return !selectedCameras.some((selected) => matchesCamera(cam, selected));
            });

            const updatedUser = { ...currentUser, cameras: remainingCameras };

            // Try to sync removal to Google Sheets if available
            try {
              if (googleSheetsAuth && googleSheetsAuth.updateUserCameras) {
                const res = await googleSheetsAuth.updateUserCameras(currentUser.username, remainingCameras);
                if (!res || res.success === false) {
                  Alert.alert('Delete failed', 'Could not update Google Sheet.');
                  return;
                }
              }
            } catch (e) {
              Alert.alert('Delete failed', 'Google Sheets update error.');
              return;
            }

            // Update local state regardless
            setCurrentUser(updatedUser);
            const updatedUsers = users.map((user) =>
              user.username === currentUser.username ? updatedUser : user
            );
            setUsers(updatedUsers);

            setSelectedCameras([]);
            setIsSelectionMode(false);
          },
        },
      ]
    );
  };

  // Handle connecting to the camera
  const handleConnect = () => {
    // Create a new camera object
    const newCamera = {
      name: cameraName || 'IP Camera',
      ip: cameraIP,
      location: cameraLocation || '',
      status: 'Online'
    };
    
    // Add the camera to user's cameras list
    handleAddCamera(newCamera);
    
    // Clear form fields
    setCameraName('');
    setCameraIP('');
    setCameraLocation('');
    
    // Close the add camera form
    setShowAddCamera(false);
    handleTabChange('home');
  };

  // Process video frames
  const processNextFrame = useCallback(() => {
    if (frameQueue.current.length > 0 && webViewRef.current && !isProcessingFrame) {
      const now = Date.now();
      const timeSinceLastFrame = now - lastFrameTime.current;
      const frameInterval = 1000 / frameRate;

      if (timeSinceLastFrame >= frameInterval) {
        setIsProcessingFrame(true);

        let frameToProcess;
        if (frameQueue.current.length > 3) {
          frameToProcess = frameQueue.current.pop();
          frameQueue.current = [];
        } else {
          frameToProcess = frameQueue.current.shift();
        }

        InteractionManager.runAfterInteractions(() => {
          if (webViewRef.current) {
            webViewRef.current.postMessage(JSON.stringify({
              type: 'videoFrame',
              data: frameToProcess,
            }));
          }
          lastFrameTime.current = now;
          setIsProcessingFrame(false);
        });
      }
    }

    frameProcessorTimeout.current = setTimeout(processNextFrame, 1000 / frameRate);
  }, [frameRate, isProcessingFrame]);

  useEffect(() => {
    processNextFrame();
    return () => {
      if (frameProcessorTimeout.current) {
        clearTimeout(frameProcessorTimeout.current);
      }
    };
  }, [processNextFrame, isConnected]);

  // WebSocket connection - removed auto-reconnect
  // Socket.IO connection for camera/backend (replaces raw WebSocket client)
  useEffect(() => {
    if (!socketUrl) return;

    let socket;
    try {
      socket = io(socketUrl, {
        transports: ['websocket', 'polling'],
        timeout: 8000,
      });
    } catch (e) {
      console.error('Socket.IO init failed:', e);
      return;
    }

    const handleOpen = () => {
      console.log('Socket.IO connected');
      setIsConnected(true);
      setSelectedCamera((prev) => ({ ...prev, status: 'Online' }));
      try { socket.emit('setVideoQuality', { quality: 'medium' }); } catch {}
    };

    const handleClose = () => {
      console.log('Socket.IO disconnected');
      setIsConnected(false);
      setSelectedCamera((prev) => ({ ...prev, status: 'Offline' }));
      setVideoConfig(null);
      frameQueue.current = [];
    };

    const handleError = (err) => {
      console.error('Socket.IO error:', err);
      Alert.alert('Connection Error', 'Failed to connect to the camera. Please check the IP address and try again.');
      setIsConnected(false);
      setSelectedCamera((prev) => ({ ...prev, status: 'Offline' }));
    };

    // Message/event handlers (support both backend and Pi events)
    const handleConfig = (message) => {
      try {
        const payload = typeof message === 'string' ? JSON.parse(message) : message;
        console.log('Received video config:', payload);
        setVideoConfig(payload);
        const { width, height } = payload || {};
        if (width && height) {
          const pixels = width * height;
          if (pixels > 1000000) setFrameRate(15);
          else if (pixels > 500000) setFrameRate(20);
          else setFrameRate(30);
        }
      } catch (e) {}
    };

    const handleVideo = (message) => {
      try {
        const payload = typeof message === 'string' ? JSON.parse(message) : message;
        const data = payload?.data || payload;
        if (!data) return;
        frameQueue.current.push(data);
        if (frameQueue.current.length > 10) frameQueue.current = frameQueue.current.slice(-5);
      } catch (e) {}
    };

    const handleCameraFeed = (frameData) => {
      try {
        if (frameData && frameData.imageData) {
          frameQueue.current.push(frameData.imageData);
          if (frameQueue.current.length > 10) frameQueue.current = frameQueue.current.slice(-5);
        }
      } catch (e) {}
    };

    const handleSmokeNotification = (message) => {
      try {
        const payload = typeof message === 'string' ? JSON.parse(message) : message;
        const notificationData = payload?.data?.notificationData || payload?.notificationData;
        if (notificationData) notificationService.addSmokeNotification(notificationData);
      } catch (e) {}
    };

    socket.on('connect', handleOpen);
    socket.on('disconnect', handleClose);
    socket.on('connect_error', handleError);
    // Event mappings
    socket.on('config', handleConfig);
    socket.on('video', handleVideo);
    socket.on('camera_feed', handleCameraFeed);
    socket.on('smoke_notification', handleSmokeNotification);
    socket.on('new_smoke_detection', handleSmokeNotification);

    return () => {
      try { socket.off('config', handleConfig); } catch {}
      try { socket.off('video', handleVideo); } catch {}
      try { socket.off('camera_feed', handleCameraFeed); } catch {}
      try { socket.off('smoke_notification', handleSmokeNotification); } catch {}
      try { socket.off('new_smoke_detection', handleSmokeNotification); } catch {}
      try { socket.off('connect', handleOpen); } catch {}
      try { socket.off('disconnect', handleClose); } catch {}
      try { socket.off('connect_error', handleError); } catch {}
      try { socket.disconnect(); } catch {}
    };
  }, [socketUrl]);

  // Function to render individual camera cards
 // Replace your existing renderCameraCard function
const renderCameraCard = ({ item: camera, index }) => {
  const isSelected = selectedCameras.includes(camera);
  const previewKey = camera.ip || camera.ipAddress || camera.ip_address;
  const previewFrame = previewFrames[previewKey];
  
  // Calculate animations for each card
  const inputRange = [
    (index - 1) * (CARD_WIDTH + SPACING),
    index * (CARD_WIDTH + SPACING),
    (index + 1) * (CARD_WIDTH + SPACING)
  ];
  
  const scale = scrollX.interpolate({
    inputRange,
    outputRange: [0.85, 1.02, 0.85],
    extrapolate: 'clamp'
  });
  
  const opacity = scrollX.interpolate({
    inputRange,
    outputRange: [0.6, 1, 0.6],
    extrapolate: 'clamp'
  });
  
  const translateY = scrollX.interpolate({
    inputRange,
    outputRange: [15, -5, 15],
    extrapolate: 'clamp'
  });
  
  const blurIntensity = scrollX.interpolate({
    inputRange,
    outputRange: [90, 0, 90],
    extrapolate: 'clamp'
  });
  
  return (
    <Animated.View
      style={[
        styles.cameraCardContainer,
        {
          transform: [{ scale }, { translateY }],
          opacity,
          width: CARD_WIDTH,
          marginHorizontal: SPACING / 2
        }
      ]}
    >
      <TouchableOpacity
        style={[
          styles.cameraCard,
          isSelected && styles.selectedCameraCard
        ]}
        onPress={() => handleSelectCamera(camera)}
        onLongPress={() => handleLongPressCamera(camera)}
        activeOpacity={0.9}
      >
        <View style={styles.cardContainer}>
          {previewFrame ? (
            <Image
              source={{ uri: `data:image/jpeg;base64,${previewFrame}` }}
              style={styles.previewImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.noPreviewContainer}>
              <Ionicons name="videocam-off" size={48} color="#666" />
              <Text style={styles.noPreviewText}>No Preview</Text>
            </View>
          )}
          
          <Animated.View 
            style={[
              StyleSheet.absoluteFill,
              {
                overflow: 'hidden',
                opacity: 0.5
              }
            ]}
          >
            <BlurView 
              intensity={90} 
              tint="dark" 
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          
          <LinearGradient
            colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.8)']}
            style={styles.cardOverlay}
          >
            <View style={styles.cardHeader}>
              <View style={styles.cameraIcon}>
                <Ionicons name="videocam" size={28} color="#fff" />
              </View>
              <View style={[
                styles.statusIndicator,
                camera.status === 'Online' ? styles.onlineIndicator : styles.offlineIndicator
              ]} />
            </View>
            
            <View style={styles.cameraDetails}>
              <Text style={styles.cameraName}>
                {camera.name}
                {camera.isShared ? ' (Shared)' : ''}
              </Text>
              <View style={styles.locationContainer}>
                <Ionicons name="location-outline" size={16} color="#ccc" />
                <Text style={styles.cameraLocation}>{camera.location}</Text>
              </View>
              <View style={styles.statusContainer}>
                <Text style={[
                  styles.cameraStatus,
                  camera.status === 'Online' ? styles.onlineStatus : styles.offlineStatus,
                ]}>
                  {camera.status}
                </Text>
              </View>
            </View>
          </LinearGradient>
          
          {isSelected && (
            <View style={styles.checkmarkContainer}>
              <Ionicons name="checkmark-circle" size={28} color="#007FFF" />
            </View>
          )}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

  // Function to handle snap to card
  const handleViewableItemsChanged = useCallback(({ viewableItems }) => {
    if (viewableItems.length > 0) {
      setActiveIndex(viewableItems[0].index);
    }
  }, []);

  // Configure viewability
  const viewabilityConfig = {
    itemVisiblePercentThreshold: 50
  };

  const viewabilityConfigCallbackPairs = useRef([
    { viewabilityConfig, onViewableItemsChanged: handleViewableItemsChanged }
  ]);

  // Function to render empty camera list message
  const renderEmptyCameraList = () => (
    <View style={styles.emptyCameraContainer}>
      <Ionicons name="videocam-outline" size={64} color="#666" />
      <Text style={styles.emptyCameraText}>No cameras added yet</Text>
      <Text style={styles.emptyCameraSubtext}>Add your first camera to get started</Text>
    </View>
  );

  // Render pagination dots
  const renderPaginationDots = () => {
    const visibleCameras = (currentUser?.cameras || []).filter(cam => !cam?.requestType && !cam?.pending);
    if (visibleCameras.length <= 1) return null;
    
    return (
      <View style={styles.paginationContainer}>
        {visibleCameras.map((_, index) => {
          const inputRange = [
            (index - 1) * (CARD_WIDTH + SPACING),
            index * (CARD_WIDTH + SPACING),
            (index + 1) * (CARD_WIDTH + SPACING)
          ];
          
          const dotOpacity = scrollX.interpolate({
            inputRange,
            outputRange: [0.5, 1, 0.5],
            extrapolate: 'clamp'
          });
          
          const dotColor = scrollX.interpolate({
            inputRange,
            outputRange: ['#666', '#007FFF', '#666'],
            extrapolate: 'clamp'
          });
          
          return (
            <Animated.View
              key={index}
              style={[
                styles.paginationDot,
                { 
                  opacity: dotOpacity,
                  backgroundColor: dotColor,
                  width: index === activeIndex ? 16 : 8
                }
              ]}
            />
          );
        })}
      </View>
    );
  };

  const handleWifiSetup = (wifiConfig) => {
    // Here you would typically save the WiFi configuration
    console.log('WiFi configuration saved:', wifiConfig);
    Alert.alert('Success', 'WiFi configuration saved successfully!');
  };

  // Modify the function to handle tab changes with improved animation
  const handleTabChange = (tab) => {
    const tabIndex = tab === 'home' ? 0 : tab === 'wifi' ? 1 : tab === 'add' ? 2 : 3;
    
    // Stop any current animation to avoid race conditions
    if (typeof tabBarAnimation.stopAnimation === 'function') {
      tabBarAnimation.stopAnimation();
    }

    // Set the tab indicator position directly
    tabBarAnimation.setValue(tabIndex);
    
    // Then, animate the icon pop effect
    const iconAnim = tab === 'home' ? homeIconAnim : 
                     tab === 'wifi' ? wifiIconAnim : 
                     tab === 'add' ? addIconAnim : profileIconAnim;
    
    // Pop out animation sequence - enhanced to prevent overlapping
    Animated.sequence([
      Animated.timing(iconAnim, {
        toValue: 1.12,
        duration: 90,
        useNativeDriver: true,
      }),
      Animated.spring(iconAnim, {
        toValue: 1,
        friction: 6,
        tension: 80,
        useNativeDriver: true,
      })
    ]).start();
    
    // Update the active tab state
    setActiveTab(tab);
  };

  // Add notification handler function
  const handleNotificationPress = () => {
    setShowNotificationsScreen(true);
  };

  // Add notification close handler
  const handleCloseNotifications = () => {
    setShowNotificationsScreen(false);
  };

  const handleOpenShareDevice = () => setShowShareDevice(true);
  const handleCloseShareDevice = () => setShowShareDevice(false);

  // Load pending shares for current user
  useEffect(() => {
    const loadPendingShares = async () => {
      try {
        if (!currentUser?.username) return;
        const url = `${API_BASE_URL}/shares/pending?userId=${encodeURIComponent(currentUser.username)}`;
        const resp = await fetch(url);
        if (!resp.ok) return;
        const data = await resp.json();
        setPendingShares(Array.isArray(data.shares) ? data.shares : []);
      } catch {}
    };
    loadPendingShares();
  }, [currentUser?.username, showShareDevice]);

  // Load cameras from backend only if Sheets auth is not available
  useEffect(() => {
    const loadCameras = async () => {
      try {
        if (!currentUser?.username) return;
        if (googleSheetsAuth) return; // prefer Sheets data in serverless mode
        const url = `${API_BASE_URL}/cameras?userId=${encodeURIComponent(currentUser.username)}&includeShared=true`;
        const resp = await fetch(url);
        if (!resp.ok) return;
        const data = await resp.json();
        const mapped = (data.cameras || []).map(c => ({
          name: c.camera_name || c.name || 'Camera',
          ip: c.ip || c.ipAddress || c.ip_address,
          port: c.port || 3001,
          location: c.location || '',
          status: 'Offline',
          isShared: c.is_shared === true
        }));
        const updatedUser = { ...currentUser, cameras: mapped };
        setCurrentUser(updatedUser);
        setUsers(users.map(u => u.username === currentUser.username ? updatedUser : u));
      } catch {}
    };
    loadCameras();
  }, [currentUser?.username, showShareDevice, googleSheetsAuth]);

  // FCM removed - using Expo notifications only
  // Setup Expo notification channels for real-time delivery
  useEffect(() => {
    const setupExpoNotifications = async () => {
      try {
        // Default channel
        await Notifications.setNotificationChannelAsync('default', {
          name: 'Default',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#FF231F7C',
          sound: 'default',
          bypassDnd: false,
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        });
        
        // ⚡ HIGH PRIORITY channel for immediate smoke alerts
        await Notifications.setNotificationChannelAsync('smoke_alerts', {
          name: 'Smoke Alerts',
          importance: Notifications.AndroidImportance.MAX,
          // Robust ~5s vibration using repeated pulses (more reliable across devices)
          vibrationPattern: [0, 1000, 200, 1000, 200, 1000, 200, 1000, 200, 1000],
          lightColor: '#FF0000',
          sound: 'default',
          bypassDnd: true, // Bypass Do Not Disturb
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        });
        
        console.log('✅ Expo notification channels configured for real-time delivery');
      } catch (error) {
        console.warn('⚠️ Failed to setup Expo notification channels:', error.message);
      }
    };

    setupExpoNotifications();
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#121212" />
      
      {!currentUser ? (
        showForgotPassword ? (
          <ForgotPasswordForm
            onBack={handleBackFromForgotPassword}
            onSendResetEmail={() => {}}
            authService={googleSheetsAuth}
          />
        ) : showLogin ? (
          <LoginForm
            onLogin={handleLogin}
            onSwitchToRegister={handleSwitchToRegister}
            onForgotPassword={handleSwitchToForgotPassword}
            users={users}
          />
        ) : (
          <RegisterForm
            onRegister={handleRegister}
            onSwitchToLogin={handleSwitchToLogin}
            users={users}
          />
        )
      ) : (
        showNotificationsScreen ? (
          <NotificationsScreen onClose={handleCloseNotifications} currentUser={currentUser} />
        ) : showShareDevice ? (
          <ShareDeviceScreen 
            onBack={handleCloseShareDevice} 
            currentUser={currentUser}
            users={users}
            onUsersChange={(u) => setUsers(u)}
            onCurrentUserChange={(u) => setCurrentUser(u)}
            googleSheetsAuth={googleSheetsAuth}
          />
        ) : (
          <View style={styles.dashboardContainer}>

          {activeTab !== 'profile' && (
            <BlurView intensity={80} tint="dark" style={styles.headerBlur}>
              <View style={styles.header}>
                <View style={styles.headerLeft}>
                  <View style={styles.greetingRow}>
                    {currentUser?.profileImage ? (
                      <Image
                        source={{ uri: currentUser.profileImage.startsWith('data:') ? currentUser.profileImage : `data:image/jpeg;base64,${currentUser.profileImage}` }}
                        style={styles.headerAvatarImage}
                      />
                    ) : (
                      <Ionicons name="person-circle" size={24} color="#e6f0ff" style={styles.greetingIcon} />
                    )}
                    <Text style={styles.greeting}>Hello, <Text style={styles.greetingName}>{currentUser.username}</Text></Text>
                  </View>
                  <View style={styles.locationRow}>
                    <View style={styles.greetingSpacer} />
                    <Ionicons name="location-outline" size={14} color="#9aa5b1" style={styles.locationIcon} />
                    <Text style={styles.locationText}>{currentLocation || 'Getting city...'}</Text>
                  </View>
                </View>
                <View style={styles.headerButtons}>
                  <TouchableOpacity onPress={manualCheck} style={styles.googleDriveButton}>
                    <Ionicons name="cloud-outline" size={24} color="#fff" />
                    {Boolean(isMonitoring) && (
                      <View style={styles.monitoringIndicator}>
                        <View style={styles.monitoringDot} />
                      </View>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleNotificationPress} style={styles.notificationButton}>
                    <Ionicons name="notifications-outline" size={24} color="#fff" />
                    {Boolean(notificationCount > 0) && (
                      <View style={styles.notificationBadge}>
                        <Text style={styles.notificationBadgeText}>
                          {notificationCount > 99 ? '99+' : notificationCount}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </BlurView>
          )}

          {/* Show ProfileScreen when profile tab is active */}
          {activeTab === 'profile' ? (
            <ProfileScreen 
              currentUser={currentUser}
              onLogout={handleLogout}
              onShareDevice={handleOpenShareDevice}
              onChangeAvatar={handleChangeAvatar}
              onUpdateProfile={async (oldUsername, { username, email }) => {
                const newUsername = (username || '').trim();
                const newEmail = (email || '').trim();
                if (!newUsername || !newEmail) {
                  throw new Error('Username and email are required');
                }
                if (!googleSheetsAuth || typeof googleSheetsAuth.updateUserProfile !== 'function') {
                  throw new Error('Profile update service unavailable');
                }
                const res = await googleSheetsAuth.updateUserProfile(oldUsername, { username: newUsername, email: newEmail });
                if (!res || res.success === false) {
                  throw new Error(res?.message || 'Failed to update profile');
                }
                const updatedUser = {
                  ...currentUser,
                  username: newUsername,
                  email: newEmail
                };
                setCurrentUser(updatedUser);
                setUsers(prev => prev.map(u => (u.username === oldUsername ? { ...u, username: newUsername, email: newEmail } : (u.username === newUsername ? { ...u, email: newEmail } : u))));
              }}
            />
          ) : (
            <View style={styles.cameraSection}>
              <View style={styles.sectionTitleContainer}>
                <Text style={styles.sectionTitle}>Your Cameras</Text>
                {Boolean(isSelectionMode) && (
                  <TouchableOpacity
                    style={styles.cancelSelectionButton}
                    onPress={() => {
                      setIsSelectionMode(false);
                      setSelectedCameras([]);
                    }}
                  >
                    <Text style={styles.cancelSelectionText}>Cancel</Text>
                  </TouchableOpacity>
                )}
              </View>
              
              {currentUser.cameras && currentUser.cameras.filter(cam => !cam?.requestType && !cam?.pending).length > 0 ? (
                <View style={styles.cameraSliderContainer}>
                  <Animated.FlatList
                    ref={flatListRef}
                    data={currentUser.cameras.filter(cam => !cam?.requestType && !cam?.pending)}
                    renderItem={renderCameraCard}
                    keyExtractor={(item, index) => `camera-${index}`}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.sliderContentContainer}
                    snapToInterval={CARD_WIDTH + SPACING}
                    snapToAlignment="center"
                    decelerationRate={0.8}
                    bounces={true}
                    onScroll={Animated.event(
                      [{ nativeEvent: { contentOffset: { x: scrollX } } }],
                      { useNativeDriver: true }
                    )}
                    scrollEventThrottle={16}
                    viewabilityConfigCallbackPairs={viewabilityConfigCallbackPairs.current}
                    ListEmptyComponent={renderEmptyCameraList}
                    refreshControl={
                      <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        colors={['#007FFF']}
                        tintColor="#007FFF"
                        title="Refreshing..."
                        titleColor="#ccc"
                      />
                    }
                    removeClippedSubviews={true}
                    maxToRenderPerBatch={3}
                    windowSize={5}
                    initialNumToRender={3}
                  />
                  {renderPaginationDots()}
                </View>
              ) : (
                renderEmptyCameraList()
              )}
              
              {Boolean(isSelectionMode && selectedCameras.length > 0) && (
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={handleRemoveSelectedCameras}
                >
                  <Ionicons name="trash-outline" size={14} color="#fff" />
                  <Text style={styles.removeButtonText}>Remove Selected ({selectedCameras.length})</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          <BlurView intensity={90} tint="dark" style={styles.navbarBlur}>
            <View style={styles.navbar} onLayout={(e) => setNavBarWidth(e.nativeEvent.layout.width)}>
              <Animated.View 
                style={[
                  styles.tabIndicator,
                  {
                    width: indicatorWidth,
                    opacity: activeTab && activeTab !== 'home' ? 1 : 0,
                    transform: [{
                      translateX: tabBarAnimation.interpolate({
                        inputRange: [0, 1, 2, 3],
                        outputRange: [
                          (tabItemWidth - indicatorWidth) / 2,
                          tabItemWidth + (tabItemWidth - indicatorWidth) / 2,
                          2 * tabItemWidth + (tabItemWidth - indicatorWidth) / 2,
                          3 * tabItemWidth + (tabItemWidth - indicatorWidth) / 2
                        ]
                      })
                    }]
                  }
                ]} 
              />
              
              <TouchableOpacity
                style={[styles.navItem, activeTab === 'home' && styles.activeNavItem]}
                onPress={() => handleTabChange('home')}
              >
                <Animated.View style={[
                  styles.navIconContainer,
                  activeTab === 'home' && styles.activeNavIconContainer,
                  {
                    transform: [
                      { scale: homeIconAnim },
                      { scale: activeTab === 'home' ? 0.8 : 1 }
                    ]
                  }
                ]}>
                  <Ionicons 
                    name="home" 
                    size={24} 
                    color={activeTab === 'home' ? '#007FFF' : '#666'} 
                  />
                </Animated.View>
                <Animated.Text style={[
                  styles.navText,
                  activeTab === 'home' && styles.activeNavText,
                  {
                    transform: [{
                      scale: activeTab === 'home' ? 1.1 : 1
                    }]
                  }
                ]}>
                  Home
                </Animated.Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.navItem, activeTab === 'wifi' && styles.activeNavItem]}
                onPress={() => {
                  handleTabChange('wifi');
                  setShowWifiSetup(true);
                }}
              >
                <Animated.View style={[
                  styles.navIconContainer,
                  activeTab === 'wifi' && styles.activeNavIconContainer,
                  {
                    transform: [
                      { scale: wifiIconAnim },
                      { scale: activeTab === 'wifi' ? 0.8 : 1 }
                    ]
                  }
                ]}>
                  <Ionicons 
                    name="wifi" 
                    size={24} 
                    color={activeTab === 'wifi' ? '#34C759' : '#666'} 
                  />
                </Animated.View>
                <Animated.Text style={[
                  styles.navText,
                  activeTab === 'wifi' && styles.activeNavText,
                  {
                    transform: [{
                      scale: activeTab === 'wifi' ? 1.1 : 1
                    }]
                  }
                ]}>
                  WiFi
                </Animated.Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.navItem, activeTab === 'add' && styles.activeNavItem]}
                onPress={() => {
                  console.log('Add Camera button pressed!');
                  console.log('Current showAddCamera state:', showAddCamera);
                  handleTabChange('add');
                  setShowAddCamera(true);
                  console.log('showAddCamera set to true');
                }}
              >
                <Animated.View style={[
                  styles.navIconContainer,
                  activeTab === 'add' && styles.activeNavIconContainer,
                  {
                    transform: [
                      { scale: addIconAnim },
                      { scale: activeTab === 'add' ? 0.8 : 1 }
                    ]
                  }
                ]}>
                  <Ionicons 
                    name="add-circle" 
                    size={24} 
                    color={activeTab === 'add' ? '#007FFF' : '#666'} 
                  />
                </Animated.View>
                <Animated.Text style={[
                  styles.navText,
                  activeTab === 'add' && styles.activeNavText,
                  {
                    transform: [{
                      scale: activeTab === 'add' ? 1.1 : 1
                    }]
                  }
                ]}>
                  Camera
                </Animated.Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.navItem, activeTab === 'profile' && styles.activeNavItem]}
                onPress={() => handleTabChange('profile')}
              >
                <Animated.View style={[
                  styles.navIconContainer,
                  activeTab === 'profile' && styles.activeNavIconContainer,
                  {
                    transform: [
                      { scale: profileIconAnim },
                      { scale: activeTab === 'profile' ? 0.8 : 1}
                    ]
                  }
                ]}>
                  <Ionicons 
                    name="person-circle" 
                    size={24} 
                    color={activeTab === 'profile' ? '#007FFF' : '#666'} 
                  />
                </Animated.View>
                <Animated.Text style={[
                  styles.navText,
                  activeTab === 'profile' && styles.activeNavText,
                  {
                    transform: [{
                      scale: activeTab === 'profile' ? 1.1 : 1
                    }]
                  }
                ]}>
                  Profile
                </Animated.Text>
              </TouchableOpacity>
            </View>
          </BlurView>

          {/* Debug: Show Add Camera state */}
          {console.log('Rendering App - showAddCamera:', showAddCamera)}
          
          {showAddCamera && (
            <ConnectionForm
              cameraName={cameraName}
              setCameraName={setCameraName}
              cameraIP={cameraIP}
              setCameraIP={setCameraIP}
              cameraLocation={cameraLocation}
              setCameraLocation={setCameraLocation}
              handleConnect={handleConnect}
              handleCancel={() => {
                console.log('ConnectionForm Cancel pressed');
                setShowAddCamera(false);
                handleTabChange('home');
              }}
            />
          )}

          <WifiSetupModal
            visible={showWifiSetup}
            onClose={() => {
              setShowWifiSetup(false);
              handleTabChange('home');
            }}
            onSave={handleWifiSetup}
            blurIntensity={wifiIconAnim.interpolate({
              inputRange: [1, 1.5],
              outputRange: [80, 100],
              extrapolate: 'clamp'
            })}
          />

          {/* Socket.IO Camera View Screen */}
          <CameraViewScreen
            camera={selectedCamera}
            isVisible={showSocketIOCameraView}
            onClose={() => {
              setShowSocketIOCameraView(false);
              setSelectedCamera(null);
            }}
          />
        </View>
        )
      )}

      {/* Custom Alert Modal */}
      <CustomAlert
        visible={showCustomAlert}
        title={alertData.title}
        message={alertData.message}
        type={alertData.type}
        buttons={alertData.buttons}
        onClose={() => setShowCustomAlert(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgb(14, 14, 14)',
  },
  dashboardContainer: {
    flex: 1,
    backgroundColor: '#0B1220',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    paddingTop: 0,
    backgroundColor: 'transparent',
    width: '100%',
    height: getHeaderHeight(),
  },
  headerLeft: {
    flexDirection: 'column',
    flexShrink: 1,
    flex: 1,
  },
  greetingRow: {
     flexDirection: 'row',
     alignItems: 'center',
     backgroundColor: 'transparent',
     paddingHorizontal: 0,
     paddingVertical: 0,
     borderRadius: 0,
     marginBottom: 2,
   },
   greetingIcon: {
     marginRight: 6,
   },
   headerAvatarImage: {
     width: 35,
     height: 35,
     borderRadius: 20,
     marginRight: 0,
     top: 13
   },
   greeting: {
     fontSize: fontSize.xxl,
     fontWeight: '700',
     color: '#e6e9ef',
     flexShrink: 1,
     top: 3,
     left: 5,
   },
   greetingName: {
     color: '#1068c9',
   },
  locationText: {
     marginTop: spacing.xs,
     color: '#b6c2cf',
     fontSize: fontSize.sm,
     paddingLeft: 0,
     top: -8,
     left: 5,

    },
  headerButtons: {
     flexDirection: 'row',
     alignItems: 'center',
     gap: spacing.lg,
     marginLeft: spacing.md,
   },
  googleDriveButton: {
    position: 'absolute',
    top: 10,
    right: 50

  },
  monitoringIndicator: {
    position: 'absolute',
    top: 0,
    right: -6,
    width: 12,
    height: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  monitoringDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4CAF50',
  },
  notificationButton: {
    position: 'relative',
    padding: 8,
  },
  notificationBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#FF3B30',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  notificationBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  logoutButton: {
    padding: 8,
    
  },
  cameraSection: {
    flex: 1,
    padding: spacing.xl,
    paddingTop: getHeaderHeight() + spacing.xl, // Responsive padding for header
  },
  sectionTitleContainer: {
     flexDirection: 'row',
     justifyContent: 'space-between',
     alignItems: 'center',
     marginBottom: 12,
     marginTop: 4,
   },
   sectionTitle: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: '#e6e9ef',
    letterSpacing: 0.2,
   },
   cancelSelectionButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignSelf: 'flex-end',
   },
   cancelSelectionText: {
    color: '#cfe0ff',
    fontWeight: '700',
    fontSize: 12,
   },
  cameraSliderContainer: {
    height: getCardHeight() + spacing.xxl, // Responsive height
    marginBottom: spacing.md,
  },
  sliderContentContainer: {
    paddingHorizontal: (screenWidth - CARD_WIDTH) / 10 - SPACING / 2,
    paddingVertical: spacing.sm,
  },
  cameraCard: {
    height: getCardHeight(),
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)'
  },
  selectedCameraCard: {
    borderColor: '#007FFF',
    borderWidth: 2,
  },
  cardGradient: {
    flex: 1,
    padding: spacing.lg,
    justifyContent: 'space-between',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cameraIcon: {
    width: getAvatarSize('medium'),
    height: getAvatarSize('medium'),
    borderRadius: getAvatarSize('medium') / 2,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    position: 'absolute',
    top: 0,
    right: 0,
  },
  onlineIndicator: {
    backgroundColor: '#4CAF50',
  },
  offlineIndicator: {
    backgroundColor: '#FF3B30',
  },
  cameraDetails: {
    marginTop: 'auto',
  },
  cameraName: {
    fontSize: fontSize.xxl,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: spacing.sm,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    
    
  },
  cameraLocation: {
    fontSize: fontSize.md,
    color: '#ccc',
    marginLeft: spacing.xs,
    
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cameraStatus: {
    fontSize: fontSize.md,
    fontWeight: '600',
  },
  onlineStatus: {
    color: '#4CAF50',
  },
  offlineStatus: {
    color: '#FF3B30',
  },
  checkmarkContainer: {
    position: 'absolute',
    top: 350,
    right: 16,
  },
  paginationContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  paginationDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#666',
    marginHorizontal: 4,
  },
  paginationDotActive: {
    backgroundColor: '#007FFF',
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  emptyCameraContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyCameraText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#e6e9ef',
    marginTop: 16,
  },
  emptyCameraSubtext: {
    fontSize: 14,
    color: '#9aa5b1',
    marginTop: 8,
    textAlign: 'center',
  },
  removeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF3B30',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
    width: 250,
    left: 43,
  },
  removeButtonText: {
    color: '#fff',
    fontSize: 16,
    marginLeft: 8,
    fontWeight: 'bold',
  },
  cardContainer: {
      flex: 1,
      borderRadius: 16,
      overflow: 'hidden',
    },
    previewImage: {
      position: 'absolute',
      width: '100%',
      height: '100%',
      backgroundColor: '#1E1E1E',
    },
    cardOverlay: {
      flex: 1,
      padding: 16,
      justifyContent: 'space-between',
    },
    noPreviewContainer: {
      position: 'absolute',
      width: '100%',
      height: '100%',
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: '#1E1E1E',
    },
    noPreviewText: {
      color: '#666',
      marginTop: 8,
      fontSize: 14,
  },
  navbar: {
     flexDirection: 'row',
     justifyContent: 'space-around',
     alignItems: 'center',
     backgroundColor: 'rgba(11, 18, 32, 0.85)',
     paddingVertical: spacing.sm,
     borderTopWidth: 1,
     borderTopColor: 'rgba(255, 255, 255, 0.06)',
     width: '100%',
     height: getNavHeight(),
     flexWrap: 'nowrap',
     position: 'relative',
     zIndex: 0,
     overflow: 'visible',
   },
   tabIndicator: {
     position: 'absolute',
     bottom: -1,
     height: 2,
     backgroundColor: '#1E90FF',
     opacity: 1,
     borderRadius: 4,
     // width is now set dynamically
   },
   navItem: {
     alignItems: 'center',
     justifyContent: 'center',
     paddingVertical: spacing.xs,
     paddingHorizontal: spacing.lg,
     borderRadius: borderRadius.sm,
     width: getNavItemWidth(),
     flexShrink: 0,
     height: '100%',
     zIndex: 1,
     position: 'relative',
   },
   navIconContainer: {
     width: getTouchTargetSize(40),
     height: getTouchTargetSize(20),
     borderRadius: getTouchTargetSize(40) / 2,
     justifyContent: 'center',
     alignItems: 'center',
     marginBottom: spacing.xs,
     backgroundColor: 'transparent',
     zIndex: 2,
     position: 'relative',
     overflow: 'visible',
   },
   activeNavIconContainer: {
     backgroundColor: 'rgba(0, 127, 255, 0.12)',
     borderWidth: 1,
     borderColor: 'rgba(0, 127, 255, 0.35)',
     width: getTouchTargetSize(32),
     height: getTouchTargetSize(32),
     borderRadius: getTouchTargetSize(32) / 2,
     zIndex: 3,
     position: 'relative',
     overflow: 'visible',
   },
   navAvatarImage: {
     width: 24,
     height: 24,
     borderRadius: 12,
   },
   navText: {
     color: '#9fb0c0',
     fontSize: fontSize.xs,
     fontWeight: '500',
     top: -5,
   },
   activeNavText: {
     color: '#eaf2ff',
     fontWeight: '600',
   },
   navbarBlur: {
     position: 'absolute',
     bottom: 0,
     left: 0,
     right: 0,
     height: 65,
     elevation: 8,
     shadowColor: '#000',
     shadowOffset: { width: 0, height: -2 },
     shadowOpacity: 0.2,
     shadowRadius: 4,
     overflow: 'hidden',
     backgroundColor: 'rgba(11,18,32,0.4)'
   },
   headerBlur: {
     position: 'absolute',
     top: 0,
     left: 0,
     right: 0,
     height: 60,
     zIndex: 10,
     shadowColor: '#000',
     shadowOffset: { width: 0, height: 2 },
     shadowOpacity: 0.2,
     shadowRadius: 4,
     overflow: 'hidden',
   },
   cameraCardContainer: {
     height: 400,
     borderRadius: 16,
     overflow: 'hidden',
     shadowColor: '#000',
     shadowOffset: { width: 0, height: 4 },
     shadowOpacity: 0.3,
     shadowRadius: 6,
     elevation: 8,
   },
   locationRow: {
     flexDirection: 'row',
     alignItems: 'center',
   },
   greetingSpacer: {
     width: 24, // to align under the 24px icon in greetingRow
     marginRight: 6,
   },
   locationIcon: {
     marginRight: 6,
     left: 9,
     top: -5,

   },
});

export default App;