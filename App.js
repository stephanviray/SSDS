import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  View, 
  StyleSheet, 
  SafeAreaView, 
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
  Platform
  
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useWebSocket from 'react-native-use-websocket';
import { BlurView } from 'expo-blur';
import LoginForm from './components/LoginForm';
import RegisterForm from './components/RegisterForm';
import ConnectionForm from './components/ConnectionForm';
import CameraView from './components/CameraView';
import CameraViewScreen from './components/CameraViewScreen';
import WifiSetupModal from './components/WifiSetupModal';
import ProfileScreen from './components/ProfileScreen';
import NotificationsScreen from './components/NotificationsScreen';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as FileSystem from 'expo-file-system';
import { format } from 'date-fns';
import recordingService from './components/RecordingService';
import ShareDeviceScreen from './components/ShareDeviceScreen';
import API_CONFIG from './api-config';
import FixedGoogleSheetsAuth from './services/FixedGoogleSheetsAuth';
import OAuth2GoogleSheetsAuth from './services/OAuth2GoogleSheetsAuth';
import AutoWriteGoogleSheetsAuth from './services/AutoWriteGoogleSheetsAuth';
import GOOGLE_SHEETS_CONFIG, { validateConfig } from './config/googleSheetsConfig';
import notificationService from './services/NotificationService';
import { useGoogleDriveMonitor } from './components/GoogleDriveMonitor';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.85;
const SPACING = width * 0.03;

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
  const [showAddCamera, setShowAddCamera] = useState(false);
  const [selectedCamera, setSelectedCamera] = useState(null);
  const [selectedCameras, setSelectedCameras] = useState([]);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [showWifiSetup, setShowWifiSetup] = useState(false);
  const [activeTab, setActiveTab] = useState('home');

  // Google Drive monitoring
  const {
    startMonitoring,
    stopMonitoring,
    manualCheck,
    isMonitoring,
    status: driveStatus
  } = useGoogleDriveMonitor(notificationService);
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
  const [navBarWidth, setNavBarWidth] = useState(width);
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
  }, [refreshCameraStatuses]);

  // Initialize Google Sheets authentication on app start
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        // Validate Google Sheets configuration
        const configValidation = validateConfig();
        if (!configValidation.isValid) {
          console.warn('Google Sheets config invalid:', configValidation.errors);
          // Fall back to loading local users
          await loadLocalUsers();
          return;
        }

        // Try OAuth2 authentication first (full access), then fallback to API key
        let authService;
        
        if (GOOGLE_SHEETS_CONFIG.OAUTH2_ACCESS_TOKEN) {
          console.log('🔑 Initializing OAuth2 Google Sheets authentication...');
          authService = new OAuth2GoogleSheetsAuth(
            GOOGLE_SHEETS_CONFIG.OAUTH2_ACCESS_TOKEN,
            GOOGLE_SHEETS_CONFIG.SPREADSHEET_ID
          );
        } else {
          console.log('🔑 Initializing Auto-Write Google Sheets authentication...');
          authService = new AutoWriteGoogleSheetsAuth(
            GOOGLE_SHEETS_CONFIG.API_KEY,
            GOOGLE_SHEETS_CONFIG.SPREADSHEET_ID
          );
        }

        // Test connection
        const connectionTest = await authService.testConnection();
        if (connectionTest.success) {
          setGoogleSheetsAuth(authService);
          
          if (connectionTest.needsSetup) {
            console.warn('⚠️ Google Sheets connected but needs setup');
            console.log('📋 Active sheet:', connectionTest.activeSheet);
            console.log('📋 Available sheets:', connectionTest.availableSheets?.join(', '));
            console.log('🔧 Please add headers to your sheet for user data');
            
            // Show setup instructions
            const setupInfo = authService.getSetupInstructions();
            console.log('📝 Setup steps:', setupInfo.steps.join('\n'));
            
            await loadLocalUsers(); // Use local storage until setup is complete
          } else {
            // Load users from Google Sheets
            await loadUsersFromSheets(authService);
            console.log('✅ Google Sheets authentication fully initialized');
          }
        } else {
          console.warn('❌ Google Sheets connection failed:', connectionTest.message);
          await loadLocalUsers();
        }
      } catch (error) {
        console.error('Error initializing Google Sheets auth:', error);
        await loadLocalUsers();
      }
    };

    const loadLocalUsers = async () => {
      try {
        const storedUsers = await AsyncStorage.getItem('users');
        if (storedUsers) {
          setUsers(JSON.parse(storedUsers));
        }
      } catch (error) {
        console.error('Failed to load local users:', error);
      }
    };

    const loadUsersFromSheets = async (authService) => {
      try {
        const sheetsUsers = await authService.getUsersFromSheets();
        setUsers(sheetsUsers);
        
        // Backup to local storage
        if (GOOGLE_SHEETS_CONFIG.BACKUP_TO_LOCAL_STORAGE) {
          await AsyncStorage.setItem('users', JSON.stringify(sheetsUsers));
        }
      } catch (error) {
        console.error('Failed to load users from Google Sheets:', error);
        await loadLocalUsers();
      }
    };

    initializeAuth();
  }, []);

  // Initialize notification service
  useEffect(() => {
    const initializeNotifications = async () => {
      try {
        await notificationService.initialize();
        console.log('✅ Notification service initialized');
        
        // Set up notification listeners
        const handleNewNotification = () => {
          const unreadCount = notificationService.getUnreadCount();
          setNotificationCount(unreadCount);
        };

        const handleNotificationRead = () => {
          const unreadCount = notificationService.getUnreadCount();
          setNotificationCount(unreadCount);
        };

        notificationService.addListener('new_notification', handleNewNotification);
        notificationService.addListener('notification_read', handleNotificationRead);
        notificationService.addListener('all_notifications_read', handleNewNotification);

        // Set initial notification count
        setNotificationCount(notificationService.getUnreadCount());

      } catch (error) {
        console.error('❌ Failed to initialize notification service:', error);
      }
    };

    initializeNotifications();
  }, []);

  // Save users to AsyncStorage whenever the users state changes
  useEffect(() => {
    const saveUsers = async () => {
      try {
        await AsyncStorage.setItem('users', JSON.stringify(users));
      } catch (error) {
        console.error('Failed to save users:', error);
      }
    };
    saveUsers();
  }, [users]);

// Disabled - using WebViewCameraStream instead
// const fetchPreviewFrame = useCallback(async (camera) => {
//   // This function has been replaced by WebViewCameraStream component
//   return null;
// }, []);
// Add after other useEffects
useEffect(() => {
  // Preview loading disabled - now handled by WebViewCameraStream component
  // const loadPreviews = async () => {
  //   if (currentUser?.cameras) {
  //     const frames = {};
  //     for (const camera of currentUser.cameras) {
  //       try {
  //         const frame = await fetchPreviewFrame(camera);
  //         if (frame) {
  //           frames[camera.ip] = frame;
  //         }
  //       } catch (error) {
  //         console.error('Error loading preview for camera:', camera.name, error);
  //       }
  //     }
  //     setPreviewFrames(frames);
  //   }
  // };

  // loadPreviews();
}, [currentUser?.cameras]);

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

  // Handle bypass login for UI development
  const handleBypassLogin = (user) => {
    setCurrentUser(user);
  };

  // Handle login with Google Sheets integration
  const handleLogin = async (username, password) => {
    setAuthLoading(true);
    
    try {
      const inputId = (username || '').trim();
      const inputPass = (password || '').trim();

      if (!inputId || !inputPass) {
        Alert.alert('Error', 'Please enter both username/email and password');
        return false;
      }

      // Try Google Sheets authentication first
      if (googleSheetsAuth) {
        try {
          const result = await googleSheetsAuth.loginUser(inputId, inputPass, users);
          if (result.success) {
            setCurrentUser(result.user);
            console.log(`✅ Login successful via ${result.source === 'sheets' ? 'Google Sheets' : 'local data'}`);
            return true;
          }
        } catch (sheetsError) {
          console.warn('Google Sheets login failed:', sheetsError.message);
          // Fall back to local authentication
        }
      }

      // Fallback to local user authentication
      const localMatch = users.find(u => {
        const uid = (u.username || '').trim().toLowerCase();
        const mail = (u.email || '').trim().toLowerCase();
        const idLower = inputId.toLowerCase();
        return (uid === idLower || mail === idLower) && (u.password === inputPass);
      });

      if (localMatch) {
        const normalizedUser = {
          username: localMatch.username || inputId,
          email: localMatch.email || '',
          firstname: localMatch.firstname || '',
          lastname: localMatch.lastname || '',
          phone_number: localMatch.phone_number || '',
          cameras: Array.isArray(localMatch.cameras) ? localMatch.cameras : [],
        };
        setCurrentUser(normalizedUser);
        console.log('✅ Login successful via local storage');
        return true;
      }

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

  // Handle registration with Google Sheets integration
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

      let sheetsSucceeded = false;
      let errorMessage = '';

      // Try Google Sheets registration with automatic writing
      if (googleSheetsAuth) {
        try {
          const result = await googleSheetsAuth.registerUser(payload, users);
          if (result.success) {
            console.log('✅ User registration processed');
            
            // Update local users state
            const updatedUsers = [...users, result.user];
            setUsers(updatedUsers);
            
            // Backup to local storage
            await AsyncStorage.setItem('users', JSON.stringify(updatedUsers));
            
            // Check if automatic sync worked
            if (result.sheetsSync.success) {
              console.log('🎉 User automatically added to Google Sheets!');
              errorMessage = 'Account created and automatically synced to Google Sheets! You can login from any device.';
              sheetsSucceeded = true;
            } else {
              console.log('📋 Manual sync required');
              if (result.sheetsSync.instructions) {
                errorMessage = `Account created! ${result.sheetsSync.instructions.instructions.join(' ')}`;
              } else {
                errorMessage = 'Account created locally. Manual sync to Google Sheets required.';
              }
              sheetsSucceeded = true; // Still successful locally
            }
          }
        } catch (sheetsError) {
          console.warn('Registration failed:', sheetsError.message);
          errorMessage = sheetsError.message;
        }
      }

      // Fallback to local registration if Google Sheets failed
      if (!sheetsSucceeded) {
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

          // Add to local storage
          const updatedUsers = [...users, { ...payload, cameras: [] }];
          setUsers(updatedUsers);
          await AsyncStorage.setItem('users', JSON.stringify(updatedUsers));
          
          console.log('✅ User registered locally');
        } catch (localError) {
          console.error('Local registration failed:', localError);
          Alert.alert('Registration Error', 'Failed to register user. Please try again.');
          return false;
        }
      }

      // Show success message
      if (sheetsSucceeded) {
        Alert.alert('Success! 🎉', 'Account created and synced to Google Sheets. You can now log in from any device!');
      } else {
        Alert.alert('Registered Locally', `Account created locally. ${errorMessage ? `Google Sheets error: ${errorMessage}` : 'Will sync when connection is available.'}`);
      }

      // Switch to login screen
      setShowLogin(true);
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
    setIsConnected(false);
    setSocketUrl(null);
    setVideoConfig(null);
    frameQueue.current = [];
    setSelectedCamera(null);
    setSelectedCameras([]);
    setIsSelectionMode(false);
  };

  // Handle switching to the registration form
  const handleSwitchToRegister = () => {
    setShowLogin(false);
  };

  // Handle switching to the login form
  const handleSwitchToLogin = () => {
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

    // Automatically sync cameras to Google Sheets
    if (googleSheetsAuth && googleSheetsAuth.updateUserCameras) {
      try {
        console.log('🔄 Attempting to sync cameras to Google Sheets...');
        const syncResult = await googleSheetsAuth.updateUserCameras(currentUser.username, updatedCameras);
        
        if (syncResult.success) {
          console.log('✅ Camera successfully synced to Google Sheets!');
          Alert.alert('Success! 🎉', `Camera added and automatically synced to Google Sheets via ${syncResult.method}!`);
        } else {
          console.log('📋 Automatic sync failed, manual sync required');
          if (syncResult.instructions) {
            console.log('📝 Manual sync instructions:', syncResult.instructions.instructions.join(' '));
          }
          Alert.alert('Camera Added! 📱', 'Camera saved locally. Manual Google Sheets sync may be required for cross-device access.');
        }
      } catch (error) {
        console.error('Google Sheets sync error:', error);
        Alert.alert('Camera Added! 📱', 'Camera saved locally. Google Sheets sync failed - you may need to sync manually.');
      }
    } else {
      console.log('📋 No Google Sheets sync available');
      Alert.alert('Success! 🎉', 'Camera added locally!');
    }

    // Save to local storage as backup
    await AsyncStorage.setItem('users', JSON.stringify(updatedUsers));
    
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
            try {
              await AsyncStorage.setItem('users', JSON.stringify(updatedUsers));
            } catch (error) {
              console.error('Failed to save users:', error);
            }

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
  const { sendMessage, readyState } = useWebSocket(socketUrl, {
    onOpen: () => {
      console.log('WebSocket connection opened');
      setIsConnected(true);
      setSelectedCamera((prevCamera) => ({
        ...prevCamera,
        status: 'Online', // Update status to Online
      }));
      sendMessage(JSON.stringify({ command: 'setVideoQuality', quality: 'medium' }));
    },
    onClose: () => {
      console.log('WebSocket connection closed');
      setIsConnected(false);
      setSelectedCamera((prevCamera) => ({
        ...prevCamera,
        status: 'Offline', // Update status to Offline
      }));
      setVideoConfig(null);
      frameQueue.current = [];
    },
    onError: (error) => {
      console.error('WebSocket error:', error);
      Alert.alert('Connection Error', 'Failed to connect to the camera. Please check the IP address and try again.');
      setIsConnected(false);
      setSelectedCamera((prevCamera) => ({
        ...prevCamera,
        status: 'Offline', // Update status to Offline
      }));
    },
    onMessage: (event) => {
      try {
        const message = JSON.parse(event.data);

        if (message.type === 'config') {
          console.log('Received video config:', message);
          setVideoConfig(message);

          if (message.width && message.height) {
            const pixels = message.width * message.height;
            if (pixels > 1000000) {
              setFrameRate(15);
            } else if (pixels > 500000) {
              setFrameRate(20);
            } else {
              setFrameRate(30);
            }
          }
        } else if (message.type === 'video') {
          frameQueue.current.push(message.data);

          if (frameQueue.current.length > 10) {
            frameQueue.current = frameQueue.current.slice(-5);
          }
        } else if (message.type === 'smoke_notification') {
          // Handle real-time smoke detection notification
          console.log('🔥 Received smoke notification:', message);
          if (message.data && message.data.notificationData) {
            notificationService.addSmokeNotification(message.data.notificationData);
          }
        } else if (message.type === 'new_smoke_detection') {
          // Handle smoke detection broadcast
          console.log('🔥 Received smoke detection broadcast:', message);
          if (message.notificationData) {
            notificationService.addSmokeNotification(message.notificationData);
          }
        }
      } catch (error) {
        console.error('Error processing WebSocket message:', error);
      }
    },
    // Removed auto-reconnect options:
    // shouldReconnect: (closeEvent) => true,
    // reconnectInterval: 3000,
    // reconnectAttempts: 0,
    enabled: socketUrl !== null,
  });

  // Function to render individual camera cards
 // Replace your existing renderCameraCard function
const renderCameraCard = ({ item: camera, index }) => {
  const isSelected = selectedCameras.includes(camera);
  const previewFrame = previewFrames[camera.ip];
  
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
    
    // Pop out animation sequence
    Animated.sequence([
      Animated.timing(iconAnim, {
        toValue: 1.5,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.spring(iconAnim, {
        toValue: 1,
        friction: 4,
        tension: 40,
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

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#121212" />
      
      {!currentUser ? (
        showLogin ? (
          <LoginForm
            onLogin={handleLogin}
            onSwitchToRegister={handleSwitchToRegister}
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
          <NotificationsScreen onClose={handleCloseNotifications} />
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
                    <Ionicons name="person-circle" size={24} color="#e6f0ff" style={styles.greetingIcon} />
                    <Text style={styles.greeting}>Hello, <Text style={styles.greetingName}>{currentUser.username}</Text></Text>
                  </View>
                  <View style={styles.locationRow}>
                    <View style={styles.greetingSpacer} />
                    <Ionicons name="location-outline" size={14} color="#9aa5b1" style={styles.locationIcon} />
                    <Text style={styles.locationText}>{cameraLocation ? cameraLocation : 'Location not set'}</Text>
                  </View>
                </View>
                <View style={styles.headerButtons}>
                  <TouchableOpacity onPress={manualCheck} style={styles.googleDriveButton}>
                    <Ionicons name="cloud-outline" size={24} color="#fff" />
                    {isMonitoring && (
                      <View style={styles.monitoringIndicator}>
                        <View style={styles.monitoringDot} />
                      </View>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleNotificationPress} style={styles.notificationButton}>
                    <Ionicons name="notifications-outline" size={24} color="#fff" />
                    {notificationCount > 0 && (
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
            />
          ) : (
            <View style={styles.cameraSection}>
              <View style={styles.sectionTitleContainer}>
                <Text style={styles.sectionTitle}>Your Cameras</Text>
                {isSelectionMode && (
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
              
              {isSelectionMode && selectedCameras.length > 0 && (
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
                      { scale: activeTab === 'home' ? 1.1 : 1 }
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
                      { scale: activeTab === 'wifi' ? 1.1 : 1 }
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
                      { scale: activeTab === 'add' ? 1.1 : 1 }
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
                      { scale: activeTab === 'profile' ? 1.1 : 1 }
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
    padding: 16,
    paddingTop: 35,
    backgroundColor: 'transparent',
    width: '100%',
    height: 100,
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
   greeting: {
     fontSize: 22,
     fontWeight: '700',
     color: '#e6e9ef',
     flexShrink: 1,
   },
   greetingName: {
     color: '#cfe0ff',
   },
  locationText: {
     marginTop: 2,
     color: '#b6c2cf',
     fontSize: 12,
     paddingLeft: 0,
    },
  headerButtons: {
     flexDirection: 'row',
     alignItems: 'center',
     gap: 16,
     marginLeft: 12,
   },
  googleDriveButton: {
    position: 'relative',
    padding: 8,
    marginRight: 8,
  },
  monitoringIndicator: {
    position: 'absolute',
    top: 4,
    right: 4,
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
    padding: 20,
    paddingTop: 120, // Added padding to account for the header
  },
  sectionTitleContainer: {
     flexDirection: 'row',
     justifyContent: 'space-between',
     alignItems: 'center',
     marginBottom: 12,
     marginTop: 4,
   },
   sectionTitle: {
    fontSize: 18,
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
    height: 430,
    marginBottom: 12,
  },
  sliderContentContainer: {
    paddingHorizontal: (width - CARD_WIDTH) / 10 - SPACING / 2,
    paddingVertical: 8,
  },
  cameraCard: {
    height: 400,
    borderRadius: 16,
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
    padding: 16,
    justifyContent: 'space-between',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cameraIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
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
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  cameraLocation: {
    fontSize: 14,
    color: '#ccc',
    marginLeft: 4,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cameraStatus: {
    fontSize: 14,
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
    left: 5,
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
     paddingVertical: 10,
     borderTopWidth: 1,
     borderTopColor: 'rgba(255, 255, 255, 0.06)',
     width: '100%',
     height: 65,
     flexWrap: 'nowrap',
   },
   tabIndicator: {
     position: 'absolute',
     bottom: 0,
     height: 3,
     backgroundColor: '#1E90FF',
     opacity: 0.9,
     borderRadius: 4,
     // width is now set dynamically
   },
   navItem: {
     alignItems: 'center',
     justifyContent: 'center',
     paddingVertical: 6,
     paddingHorizontal: 16,
     borderRadius: 8,
     width: width / 4,
     flexShrink: 0,
     height: '100%',
   },
   navIconContainer: {
     width: 40,
     height: 40,
     borderRadius: 20,
     justifyContent: 'center',
     alignItems: 'center',
     marginBottom: 2,
     backgroundColor: 'transparent'
   },
   activeNavIconContainer: {
     backgroundColor: 'rgba(0, 127, 255, 0.12)',
     borderWidth: 1,
     borderColor: 'rgba(0, 127, 255, 0.35)'
   },
   navText: {
     color: '#9fb0c0',
     fontSize: 11,
     fontWeight: '500',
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
     height: 100,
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
   },
});

export default App;