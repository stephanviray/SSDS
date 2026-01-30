import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { GoogleDriveStorage } from './google-drive.js';
import { OAuthSmokeHandler } from './oauth-smoke-handler.js';
import { WebSocketSmokeHandler } from './websocket-handler.js';
import { FirebaseCameraAuthorizationService } from './firebase-camera-authorization.js';
import FirebaseAuthService from '../services/FirebaseAuthService.js';
import fetch from 'node-fetch';
import AsyncStorage from '@react-native-async-storage/async-storage';
import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';
import FIREBASE_CONFIG from '../config/firebaseConfig.js';

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const port = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Increased limit for image uploads
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Configuration - Your Google credentials and resources
const GOOGLE_API_KEY = 'AIzaSyDtU4m8N4WqmX3oxnPKkd2aq8MEpVOo0-s';
const GOOGLE_AUTH_CODE = 'AQ.Ab8RN6Js-jIfu7xp055bmT3Cq61E49pEWuOyYj0U9IQoX4YExA';
const GOOGLE_DRIVE_FOLDER_ID = '1WWdHeyJnr6DACOV5HkRogJqGPjrjch4q';

// Initialize services
const googleDrive = new GoogleDriveStorage();
const smokeHandler = new WebSocketSmokeHandler();
const oauthHandler = new OAuthSmokeHandler();
const cameraAuthService = new FirebaseCameraAuthorizationService();
const firebaseAuthService = new FirebaseAuthService();

// Minimal in-memory detection log (used for simple mode)
const _memory = { detections: [] };
const simpleDB = {
  async logSmokeDetection(det) {
    _memory.detections.unshift(det);
    if (_memory.detections.length > 100) _memory.detections = _memory.detections.slice(0, 100);
    return true;
  },
  async getRecentDetections(limit = 10) {
    return _memory.detections.slice(0, limit);
  },
  async getStats() {
    return { detections: _memory.detections.length };
  }
};
// Direct mode not implemented; keep disabled
const directDB = null;

// In-memory app database (users, cameras, shares, recordings, settings)
const _db = {
  users: new Map(),
  cameras: new Map(),
  shares: new Map(),
  recordings: new Map(),
  settings: new Map(),
};

const googleDB = {
  async getUser({ email, username, userId }) {
    for (const user of _db.users.values()) {
      if ((email && user.email === email) || (username && user.username === username) || (userId && user.user_id === userId)) {
        return { ...user };
      }
    }
    return null;
  },
  async createUser({ email, username, fullName, profileData = {} }) {
    const user_id = `u_${Date.now()}`;
    const user = { user_id, email, username, full_name: fullName || '', created_at: new Date().toISOString(), lastLogin: '', is_active: true, profileData };
    _db.users.set(user_id, user);
    return user_id;
  },
  async updateUser(userId, data) {
    const u = _db.users.get(userId);
    if (!u) return false;
    Object.assign(u, data);
    _db.users.set(userId, u);
    return true;
  },
  async addCamera({ userId, cameraName, ipAddress, port, username, password, streamUrl, location, description }) {
    const camera_id = `c_${Date.now()}_${Math.floor(Math.random()*1000)}`;
    _db.cameras.set(camera_id, { camera_id, user_id: userId, camera_name: cameraName, ip_address: ipAddress, port, username, password, stream_url: streamUrl, created_at: new Date().toISOString(), is_active: true, location, description });
    return camera_id;
  },
  async getUserCameras(userId) {
    return Array.from(_db.cameras.values()).filter(c => c.user_id === userId);
  },
  async deleteCamera(cameraId) {
    return _db.cameras.delete(cameraId);
  },
  async createShare({ ownerUserId, cameraId, targetUserId, permissions = 'view' }) {
    const share_id = `s_${Date.now()}`;
    _db.shares.set(share_id, { share_id, owner_user_id: ownerUserId, camera_id: cameraId, target_user_id: targetUserId, status: 'pending', permissions, created_at: new Date().toISOString() });
    return share_id;
  },
  async approveShare(shareId) {
    const s = _db.shares.get(shareId); if (!s) return false; s.status = 'approved'; _db.shares.set(shareId, s); return true;
  },
  async rejectShare(shareId) {
    return _db.shares.delete(shareId);
  },
  async getPendingSharesForUser(userId) {
    return Array.from(_db.shares.values()).filter(s => s.target_user_id === userId && s.status === 'pending');
  },
  async getSharedCamerasForUser(userId) {
    const approved = Array.from(_db.shares.values()).filter(s => s.target_user_id === userId && s.status === 'approved');
    const cameras = [];
    for (const s of approved) {
      const cam = _db.cameras.get(s.camera_id);
      if (cam) cameras.push({ ...cam, is_shared: true });
    }
    return cameras;
  },
  async saveRecording({ cameraId, userId, filename, filePath, duration, recordingType }) {
    const recording_id = `r_${Date.now()}`;
    _db.recordings.set(recording_id, { recording_id, camera_id: cameraId, user_id: userId, filename, file_path: filePath, duration, file_size: 0, created_at: new Date().toISOString(), recording_type: recordingType, thumbnail_url: '', drive_file_id: '' });
    return recording_id;
  },
  async getUserRecordings(userId, cameraId = null) {
    return Array.from(_db.recordings.values()).filter(r => r.user_id === userId && (!cameraId || r.camera_id === cameraId));
  },
  async setSetting(userId, key, value) {
    const k = `${userId}:${key}`;
    _db.settings.set(k, { user_id: userId, setting_key: key, setting_value: value, updated_at: new Date().toISOString() });
    return true;
  },
  async getUserSettings(userId) {
    const out = {};
    for (const v of _db.settings.values()) {
      if (v.user_id === userId) out[v.setting_key] = v.setting_value;
    }
    return out;
  },
  async getStats() {
    return {
      users: _db.users.size,
      cameras: _db.cameras.size,
      shares: _db.shares.size,
      recordings: _db.recordings.size,
      detections: _memory.detections.length,
    };
  }
};

let isInitialized = false;
let usingSimpleMode = false;
let usingOAuthMode = false;
let usingDirectMode = false;

// In-memory storage of FCM tokens per userId
const userIdToFcmTokens = new Map();

// In-memory storage of Expo push tokens per userId
const userIdToExpoTokens = new Map();

// Initialize Firebase Admin SDK for FCM HTTP v1
let firebaseInitialized = false;
function ensureFirebaseAdminInitialized() {
  if (firebaseInitialized) return;
  try {
    if (!admin.apps.length) {
      const saJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
      if (saJson) {
        const credential = admin.credential.cert(JSON.parse(saJson));
        admin.initializeApp({ 
          credential,
          projectId: FIREBASE_CONFIG.PROJECT_ID 
        });
      } else {
        // Try to load local firebase-service-account.json
        try {
          const possiblePath = path.resolve(process.cwd(), 'firebase-service-account.json');
          if (fs.existsSync(possiblePath)) {
            const fileCred = JSON.parse(fs.readFileSync(possiblePath, 'utf8'));
            const credential = admin.credential.cert(fileCred);
            admin.initializeApp({ credential });
          } else {
            // Fallback minimal init (may fail to send FCM without creds)
            admin.initializeApp({ projectId: FIREBASE_CONFIG.PROJECT_ID });
          }
        } catch (fileErr) {
          // Final fallback
          admin.initializeApp({ projectId: FIREBASE_CONFIG.PROJECT_ID });
        }
      }
    }
    firebaseInitialized = true;
    console.log('✅ Firebase Admin initialized (FCM v1)');
  } catch (e) {
    console.error('❌ Failed to initialize Firebase Admin:', e.message);
  }
}

// Initialize function
async function initializeServices() {
  try {
    console.log('🚀 Initializing Google Services...');
    // Initialize Google Drive and smoke service (no Google Sheets)
    const driveInit = await googleDrive.initialize();
    const smokeInit = await smokeHandler.initialize();
    if (driveInit && smokeInit) {
      isInitialized = true;
      usingSimpleMode = false;
      usingOAuthMode = false;
      console.log('✅ Services initialized (Drive + Smoke Handler)!');
      console.log('🔥 Smoke Detection with Google Drive ready!');
      return;
    }
    
    // Try OAuth mode with your authorization code
    console.log('🔐 Trying OAuth mode with authorization code...');
    const oauthInit = await oauthHandler.loadExistingTokens();
    
    if (!oauthInit && GOOGLE_AUTH_CODE) {
      console.log('🔑 Using authorization code:', GOOGLE_AUTH_CODE.substring(0, 20) + '...');
      const authInit = await oauthHandler.initializeWithAuthCode(GOOGLE_AUTH_CODE);
      
      if (authInit) {
        isInitialized = true;
        usingSimpleMode = false;
        usingOAuthMode = true;
        console.log('✅ OAuth Google Services initialized!');
        console.log('🔥 Smoke Detection with OAuth Drive access ready!');
        console.log('📁 Images will be uploaded to Google Drive');
        console.log('📊 Data stored in memory + optional Google Sheets');
        return;
      }
    } else if (oauthInit) {
      isInitialized = true;
      usingSimpleMode = false;
      usingOAuthMode = true;
      console.log('✅ OAuth loaded from saved tokens!');
      console.log('🔥 Smoke Detection with OAuth Drive access ready!');
      return;
    }
    
    // Try direct mode with your existing spreadsheet
    // Direct mode skipped (not implemented in this build)
    
    // Fallback to simple mode with API key
    console.log('📝 Falling back to simple mode with API key...');
    console.log('🔑 Using API Key:', GOOGLE_API_KEY.substring(0, 10) + '...');
    
    isInitialized = true;
    usingSimpleMode = true;
    usingOAuthMode = false;
    usingDirectMode = false;
    console.log('✅ Simple Smoke Detection initialized!');
    console.log('💡 Images will be logged only (no Google Drive upload)');
    console.log('📊 Data stored in memory (no Google Sheets write)');
    
  } catch (error) {
    console.error('❌ Initialization error:', error);
  }
}

// Middleware to check if services are initialized
const checkInitialized = (req, res, next) => {
  if (!isInitialized) {
    return res.status(503).json({ 
      error: 'Services not initialized. Please check Google credentials.' 
    });
  }
  next();
};

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    initialized: isInitialized,
    timestamp: new Date().toISOString()
  });
});

// Push notification endpoints
app.post('/api/push/register', async (req, res) => {
  try {
    const { userId, fcmToken, expoToken } = req.body || {};
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }
    
    let fcmCount = 0;
    let expoCount = 0;
    
    // Register FCM token if provided
    if (fcmToken) {
      const fcmSet = userIdToFcmTokens.get(userId) || new Set();
      fcmSet.add(fcmToken);
      userIdToFcmTokens.set(userId, fcmSet);
      fcmCount = fcmSet.size;
    }
    
    // Register Expo token if provided
    if (expoToken) {
      const expoSet = userIdToExpoTokens.get(userId) || new Set();
      expoSet.add(expoToken);
      userIdToExpoTokens.set(userId, expoSet);
      expoCount = expoSet.size;
    }
    
    res.json({ 
      success: true, 
      fcmTokensCount: fcmCount,
      expoTokensCount: expoCount,
      message: 'Tokens registered successfully'
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

async function sendFcmMessages(tokens, { title, body, data, priority }) {
  ensureFirebaseAdminInitialized();
  if (!firebaseInitialized) {
    throw new Error('Firebase Admin not initialized');
  }

  const tokenList = Array.from(tokens);
  if (tokenList.length === 0) return { successCount: 0, failureCount: 0 };

  // FCM v1 requires data values to be strings
  const stringData = {};
  if (data && typeof data === 'object') {
    for (const [k, v] of Object.entries(data)) {
      stringData[k] = typeof v === 'string' ? v : JSON.stringify(v);
    }
  }

  const message = {
    tokens: tokenList,
    notification: (title || body) ? { title, body } : undefined,
    data: stringData,
    android: { priority: priority === 'high' ? 'high' : 'normal' }
  };

  const response = await admin.messaging().sendEachForMulticast(message);
  return response;
}

// Send Expo push notifications
async function sendExpoPushMessages(tokens, { title, body, data, priority }) {
  const tokenList = Array.from(tokens);
  if (tokenList.length === 0) return { successCount: 0, failureCount: 0 };

  try {
    const messages = tokenList.map(token => ({
      to: token,
      title,
      body,
      data: data || {},
      sound: 'default',
      priority: priority === 'high' ? 'high' : 'normal',
      channelId: data?.type === 'smoke_detection' ? 'smoke_alerts' : 'default'
    }));

    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });

    const result = await response.json();
    
    // Count successes and failures
    let successCount = 0;
    let failureCount = 0;
    
    if (Array.isArray(result.data)) {
      result.data.forEach(receipt => {
        if (receipt.status === 'ok') {
          successCount++;
        } else {
          failureCount++;
        }
      });
    }
    
    return { successCount, failureCount, result };
  } catch (error) {
    console.error('❌ Expo push notification error:', error.message);
    return { successCount: 0, failureCount: tokenList.length, error: error.message };
  }
}

// Poll Google Drive for new files and broadcast FCM when detected
function startDrivePoller() {
  let lastSeenIds = new Set();
  let firstRun = true;
  const POLL_MS = 500; // ⚡ REDUCED TO 0.5s for near real-time detection

  async function tick() {
    try {
      if (!isInitialized || !googleDrive?.initialized) return;
      const files = await googleDrive.listFiles(null, null, 50);

      if (firstRun) {
        files.forEach(f => lastSeenIds.add(f.id));
        firstRun = false;
        return;
      }

      const newFiles = files.filter(f => !lastSeenIds.has(f.id));
      if (newFiles.length === 0) return;
      newFiles.forEach(f => lastSeenIds.add(f.id));

      // Trim cache occasionally
      if (lastSeenIds.size > 500) {
        const keep = new Set(files.map(f => f.id));
        lastSeenIds = keep;
      }

      for (const file of newFiles) {
        const name = file.name || '';
        // Extract IPv4 and confidence from filename like:
        // smoke_detection_2025-09-22_18-14-33_10.74.199.168_conf79
        const ipMatch = name.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/);
        const confMatch = name.match(/_conf(\d{1,3})\b/i);
        const ip = ipMatch ? ipMatch[1] : 'unknown';
        const confPct = confMatch ? Math.min(100, Math.max(0, parseInt(confMatch[1], 10))) : 80;
        const confFloat = (confPct / 100).toFixed(2);

        const title = confPct >= 80 ? 'Severe Smoke Alert!' : (confPct >= 60 ? 'Moderate Smoke Warning' : 'Light Smoke Detected');
        const body = `${ip} • ${confPct}% • ${name}`;
        const data = {
          type: 'smoke_detection',
          cameraId: ip,
          location: ip,
          confidenceLevel: String(confFloat),
          imageUrl: file.webViewLink || ''
        };

        try {
          // Get users who have access to this camera IP
          const authorizedUsers = await cameraAuthService.getUsersWithCameraAccess(ip);
          console.log(`🔐 Camera IP ${ip} authorized users:`, authorizedUsers);

          // Send FCM notifications only to authorized users
          const fcmTargets = new Set();
          for (const username of authorizedUsers) {
            const userTokens = userIdToFcmTokens.get(username);
            if (userTokens) {
              userTokens.forEach(token => fcmTargets.add(token));
            }
          }
          if (fcmTargets.size > 0) {
            await sendFcmMessages(fcmTargets, { title, body, data, priority: 'high' });
            console.log(`📱 FCM notifications sent to ${fcmTargets.size} authorized devices for camera ${ip}`);
          }

          // Send Expo push notifications only to authorized users
          const expoTargets = new Set();
          for (const username of authorizedUsers) {
            const userTokens = userIdToExpoTokens.get(username);
            if (userTokens) {
              userTokens.forEach(token => expoTargets.add(token));
            }
          }
          if (expoTargets.size > 0) {
            await sendExpoPushMessages(expoTargets, { title, body, data, priority: 'high' });
            console.log(`📱 Expo notifications sent to ${expoTargets.size} authorized devices for camera ${ip}`);
          }

          // Log if no authorized users found
          if (authorizedUsers.length === 0) {
            console.log(`⚠️ No authorized users found for camera IP ${ip} - notification blocked`);
          }
        } catch (e) {
          console.error('Drive poller push error:', e.message);
        }
      }
    } catch (e) {
      console.error('Drive poller error:', e.message);
    }
  }

  setInterval(tick, POLL_MS);
}

app.post('/api/push/broadcast', async (req, res) => {
  try {
    const { title, body, data, priority = 'normal', userIds } = req.body || {};
    
    // Collect FCM targets
    const fcmTargets = new Set();
    if (Array.isArray(userIds) && userIds.length > 0) {
      userIds.forEach((uid) => {
        const set = userIdToFcmTokens.get(uid);
        if (set) set.forEach((t) => fcmTargets.add(t));
      });
    } else {
      for (const set of userIdToFcmTokens.values()) {
        set.forEach((t) => fcmTargets.add(t));
      }
    }

    // Collect Expo targets
    const expoTargets = new Set();
    if (Array.isArray(userIds) && userIds.length > 0) {
      userIds.forEach((uid) => {
        const set = userIdToExpoTokens.get(uid);
        if (set) set.forEach((t) => expoTargets.add(t));
      });
    } else {
      for (const set of userIdToExpoTokens.values()) {
        set.forEach((t) => expoTargets.add(t));
      }
    }

    if (fcmTargets.size === 0 && expoTargets.size === 0) {
      return res.json({ success: true, fcmDelivered: 0, expoDelivered: 0 });
    }

    let fcmResult = null;
    let expoResult = null;

    // Send FCM notifications
    if (fcmTargets.size > 0) {
      fcmResult = await sendFcmMessages(fcmTargets, { title, body, data, priority });
    }

    // Send Expo notifications
    if (expoTargets.size > 0) {
      expoResult = await sendExpoPushMessages(expoTargets, { title, body, data, priority });
    }

    res.json({ 
      success: true, 
      fcmDelivered: fcmTargets.size,
      expoDelivered: expoTargets.size,
      fcmResult,
      expoResult
    });
  } catch (e) {
    console.error('Push broadcast error:', e);
    res.status(500).json({ error: e.message });
  }
});

// Serve test page
app.get('/test', (req, res) => {
  res.sendFile(new URL('./test-smoke-detection.html', import.meta.url).pathname);
});

// User endpoints
app.post('/api/users/register', checkInitialized, async (req, res) => {
  try {
    const { email, username, fullName } = req.body;
    
    if (!email || !username) {
      return res.status(400).json({ error: 'Email and username are required' });
    }

    // Check if user exists
    const existingUser = await googleDB.getUser({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    const userId = await googleDB.createUser({
      email,
      username,
      fullName: fullName || '',
      profileData: {}
    });

    if (userId) {
      res.json({ 
        success: true, 
        userId, 
        message: 'User created successfully' 
      });
    } else {
      res.status(500).json({ error: 'Failed to create user' });
    }
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/users/login', checkInitialized, async (req, res) => {
  try {
    const { email, username } = req.body;
    
    if (!email && !username) {
      return res.status(400).json({ error: 'Email or username required' });
    }

    const user = await googleDB.getUser({ email, username });
    if (user) {
      // Update last login
      await googleDB.updateUser(user.user_id, { 
        lastLogin: new Date().toISOString() 
      });
      
      res.json({ 
        success: true, 
        user, 
        message: 'Login successful' 
      });
    } else {
      res.status(404).json({ error: 'User not found' });
    }
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Lookup user by username or email (for share validation)
app.get('/api/users', checkInitialized, async (req, res) => {
  try {
    const { username, email } = req.query;
    if (!username && !email) return res.status(400).json({ error: 'username or email required' });
    const user = await googleDB.getUser({ username, email });
    if (!user) return res.status(404).json({});
    res.json({ user });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Camera endpoints
app.get('/api/cameras', checkInitialized, async (req, res) => {
  try {
    const { userId, includeShared } = req.query;
    
    if (!userId) {
      return res.status(400).json({ error: 'User ID required' });
    }

    // Get user by userId to find username
    const user = await googleDB.getUser({ userId });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get cameras from Firebase using username
    const cameras = await firebaseAuthService.getUserCameras(user.username);
    
    // Format cameras for API response
    const formattedCameras = cameras.map((camera, index) => ({
      camera_id: `firebase_${index}`,
      user_id: userId,
      camera_name: camera.name || camera.camera_name || 'Camera',
      ip_address: camera.ip || camera.ipAddress || camera.ip_address,
      port: camera.port || 3001,
      username: camera.username || '',
      password: camera.password || '',
      stream_url: camera.streamUrl || camera.stream_url || '',
      created_at: camera.createdAt || camera.created_at || new Date().toISOString(),
      is_active: true,
      location: camera.location || '',
      description: camera.description || ''
    }));

    res.json({ cameras: formattedCameras });
  } catch (error) {
    console.error('Get cameras error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/cameras', checkInitialized, async (req, res) => {
  try {
    const { 
      userId, 
      cameraName, 
      ipAddress, 
      port = 80, 
      username = '', 
      password = '',
      streamUrl = '',
      location = '',
      description = ''
    } = req.body;
    
    if (!userId || !cameraName || !ipAddress) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Get user by userId to find username
    const user = await googleDB.getUser({ userId });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get current cameras from Firebase
    const currentCameras = await firebaseAuthService.getUserCameras(user.username);
    
    // Add new camera to the list
    const newCamera = {
      name: cameraName,
      ip: ipAddress,
      port: port,
      username: username,
      password: password,
      streamUrl: streamUrl,
      location: location,
      description: description,
      createdAt: new Date().toISOString()
    };
    
    const updatedCameras = [...currentCameras, newCamera];
    
    // Update cameras in Firebase
    const result = await firebaseAuthService.updateUserCameras(user.username, updatedCameras);
    
    if (result.success) {
      res.json({ 
        success: true, 
        cameraId: `firebase_${Date.now()}`, 
        message: 'Camera added successfully to Firebase' 
      });
    } else {
      res.status(500).json({ error: 'Failed to add camera to Firebase' });
    }
  } catch (error) {
    console.error('Add camera error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/cameras/:cameraId', checkInitialized, async (req, res) => {
  try {
    const { cameraId } = req.params;
    
    const success = await googleDB.deleteCamera(cameraId);
    if (success) {
      res.json({ success: true, message: 'Camera deleted successfully' });
    } else {
      res.status(500).json({ error: 'Failed to delete camera' });
    }
  } catch (error) {
    console.error('Delete camera error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Share endpoints
app.post('/api/shares', checkInitialized, async (req, res) => {
  try {
    const { ownerUserId, cameraId, targetUserId, permissions } = req.body;
    if (!ownerUserId || !cameraId || !targetUserId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const shareId = await googleDB.createShare({ ownerUserId, cameraId, targetUserId, permissions });
    if (!shareId) return res.status(500).json({ error: 'Failed to create share' });
    res.json({ success: true, shareId });
  } catch (error) {
    console.error('Create share error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/shares/pending', checkInitialized, async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ error: 'User ID required' });
    const shares = await googleDB.getPendingSharesForUser(userId);
    res.json({ shares });
  } catch (error) {
    console.error('Get pending shares error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/shares/:shareId/approve', checkInitialized, async (req, res) => {
  try {
    const { shareId } = req.params;
    const ok = await googleDB.approveShare(shareId);
    if (!ok) return res.status(404).json({ error: 'Share not found' });
    res.json({ success: true });
  } catch (error) {
    console.error('Approve share error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/shares/:shareId/reject', checkInitialized, async (req, res) => {
  try {
    const { shareId } = req.params;
    const ok = await googleDB.rejectShare(shareId);
    if (!ok) return res.status(404).json({ error: 'Share not found' });
    res.json({ success: true });
  } catch (error) {
    console.error('Reject share error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Recording endpoints
app.get('/api/recordings', checkInitialized, async (req, res) => {
  try {
    const { userId, cameraId } = req.query;
    
    if (!userId) {
      return res.status(400).json({ error: 'User ID required' });
    }

    const recordings = await googleDB.getUserRecordings(userId, cameraId);
    res.json({ recordings });
  } catch (error) {
    console.error('Get recordings error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/recordings', checkInitialized, async (req, res) => {
  try {
    const { 
      cameraId, 
      userId, 
      filename, 
      filePath = '', 
      duration = 0, 
      recordingType = 'manual' 
    } = req.body;
    
    if (!cameraId || !userId || !filename) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const recordingId = await googleDB.saveRecording({
      cameraId,
      userId,
      filename,
      filePath,
      duration,
      recordingType
    });

    if (recordingId) {
      res.json({ 
        success: true, 
        recordingId, 
        message: 'Recording saved successfully' 
      });
    } else {
      res.status(500).json({ error: 'Failed to save recording' });
    }
  } catch (error) {
    console.error('Save recording error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Settings endpoints
app.get('/api/settings', checkInitialized, async (req, res) => {
  try {
    const { userId } = req.query;
    
    if (!userId) {
      return res.status(400).json({ error: 'User ID required' });
    }

    const settings = await googleDB.getUserSettings(userId);
    res.json({ settings });
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/settings', checkInitialized, async (req, res) => {
  try {
    const { userId, settings } = req.body;
    
    if (!userId || !settings) {
      return res.status(400).json({ error: 'User ID and settings required' });
    }

    let successCount = 0;
    for (const [key, value] of Object.entries(settings)) {
      const success = await googleDB.setSetting(userId, key, value);
      if (success) successCount++;
    }

    res.json({ 
      success: successCount > 0, 
      updatedCount: successCount, 
      message: `Updated ${successCount} settings` 
    });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Database stats endpoint
app.get('/api/stats', checkInitialized, async (req, res) => {
  try {
    const stats = await googleDB.getStats();
    res.json({ stats });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

// File upload endpoint
app.post('/api/upload', checkInitialized, async (req, res) => {
  try {
    // This would handle file uploads to Google Drive
    // Implementation depends on your file upload needs
    res.json({ message: 'File upload endpoint - implement as needed' });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Smoke Detection Endpoints
app.post('/api/smoke/detect', checkInitialized, async (req, res) => {
  try {
    if (usingOAuthMode) {
      // OAuth mode - upload to Google Drive
      const result = await oauthHandler.handleSmokeDetection(req.body);
      res.json(result);
    } else if (usingDirectMode) {
      // Direct mode - log to your specific Google Sheet
      const { cameraId, location, imageData, filename, confidenceLevel } = req.body;
      const detection = {
        detectionId: `direct_${Date.now()}`,
        timestamp: new Date().toISOString(),
        cameraId: cameraId || 'unknown',
        location: location || 'unknown',
        filename: filename || 'smoke_detection.jpg',
        driveFileId: GOOGLE_DRIVE_FOLDER_ID, // Reference to your drive folder
        imageUrl: `https://drive.google.com/drive/folders/${GOOGLE_DRIVE_FOLDER_ID}`,
        confidenceLevel: confidenceLevel || 0.0
      };
      
      await directDB.logSmokeDetection(detection);
      res.json({ 
        success: true, 
        ...detection, 
        mode: 'direct',
        spreadsheet_url: `https://docs.google.com/spreadsheets/d/${GOOGLE_SPREADSHEET_ID}`
      });
    } else if (usingSimpleMode) {
      // Simple mode - just log the detection
      const { cameraId, location, imageData, filename, confidenceLevel } = req.body;
      const detection = {
        detectionId: `simple_${Date.now()}`,
        timestamp: new Date().toISOString(),
        cameraId: cameraId || 'unknown',
        location: location || 'unknown',
        imageUrl: 'data:image/jpeg;base64,...', // Placeholder
        confidenceLevel: confidenceLevel || 0.0
      };
      
      await simpleDB.logSmokeDetection(detection);
      res.json({ success: true, ...detection, mode: 'simple' });
    } else {
      // Full service account mode
      const result = await smokeHandler.handleSmokeDetection(req.body);
      res.json(result);
    }
  } catch (error) {
    console.error('Smoke detection error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/smoke/detections', checkInitialized, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    
    if (usingOAuthMode) {
      const detections = await oauthHandler.getRecentDetections(limit);
      res.json({ detections, mode: 'oauth' });
    } else if (usingDirectMode) {
      const detections = await directDB.getRecentDetections(limit);
      res.json({ 
        detections, 
        mode: 'direct',
        spreadsheet_url: `https://docs.google.com/spreadsheets/d/${GOOGLE_SPREADSHEET_ID}`
      });
    } else if (usingSimpleMode) {
      const detections = await simpleDB.getRecentDetections(limit);
      res.json({ detections, mode: 'simple' });
    } else {
      const detections = await smokeHandler.smokeService.getRecentDetections(limit);
      res.json({ detections, mode: 'full' });
    }
  } catch (error) {
    console.error('Get detections error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/smoke/stats', checkInitialized, async (req, res) => {
  try {
    if (usingOAuthMode) {
      const stats = await oauthHandler.getStats();
      res.json({ stats });
    } else if (usingDirectMode) {
      const stats = await directDB.getStats();
      res.json({ stats });
    } else if (usingSimpleMode) {
      const stats = await simpleDB.getStats();
      res.json({ stats: { ...stats, mode: 'simple' } });
    } else {
      const stats = await smokeHandler.smokeService.getDetectionStats();
      res.json({ stats: { ...stats, mode: 'full' } });
    }
  } catch (error) {
    console.error('Get smoke stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/smoke/test', checkInitialized, async (req, res) => {
  try {
    console.log('🧪 Testing smoke detection...');
    
    if (usingOAuthMode) {
      const result = await oauthHandler.simulateDetection();
      res.json(result);
    } else if (usingSimpleMode) {
      const detection = {
        detectionId: `test_${Date.now()}`,
        timestamp: new Date().toISOString(),
        cameraId: 'test_camera_001',
        location: 'Test Location',
        imageUrl: 'simulated_image_data',
        confidenceLevel: 0.95
      };
      
      await simpleDB.logSmokeDetection(detection);
      res.json({ success: true, ...detection, mode: 'simple' });
    } else {
      const result = await smokeHandler.simulateDetection();
      res.json(result);
    }
  } catch (error) {
    console.error('Test smoke detection error:', error);
    res.status(500).json({ error: error.message });
  }
});

// WebSocket handling for real-time smoke detection
io.on('connection', (socket) => {
  console.log('🔌 Client connected:', socket.id);

  // Handle smoke detection from client
  socket.on('smoke_detected', async (data) => {
    try {
      console.log('🔥 Received smoke detection via WebSocket:', data);
      
      const result = await smokeHandler.handleSmokeDetection(data);
      
      // Send result back to the client
      socket.emit('smoke_detection_result', result);
      
      // Broadcast to all connected clients
      if (result.success) {
        const broadcastData = {
          detectionId: result.detectionId,
          timestamp: result.timestamp,
          imageUrl: result.imageUrl,
          cameraId: data.cameraId || 'unknown',
          location: data.location || 'unknown',
          confidenceLevel: data.confidenceLevel || 0.0,
          notificationData: result.notificationData
        };
        
        io.emit('new_smoke_detection', broadcastData);
        
        // Also emit a specific notification event for real-time notifications
        io.emit('smoke_notification', {
          type: 'smoke_detection',
          data: broadcastData,
          timestamp: new Date().toISOString()
        });

        // Send FCM notifications to all registered tokens
        try {
          const title = broadcastData.confidenceLevel >= 0.8 ? 'Severe Smoke Alert!' : (broadcastData.confidenceLevel >= 0.6 ? 'Moderate Smoke Warning' : 'Light Smoke Detected');
          const body = `${broadcastData.location} • Confidence ${(broadcastData.confidenceLevel * 100).toFixed(0)}%`;
          const targets = new Set();
          for (const set of userIdToFcmTokens.values()) {
            set.forEach((t) => targets.add(t));
          }
          if (targets.size > 0) {
            await sendFcmMessages(targets, {
              title,
              body,
              data: { type: 'smoke_detection', ...broadcastData },
              priority: broadcastData.confidenceLevel >= 0.8 ? 'high' : 'normal'
            });
          }
        } catch (e) {
          console.error('Push send error:', e.message);
        }
      }
      
    } catch (error) {
      console.error('WebSocket smoke detection error:', error);
      socket.emit('smoke_detection_error', { error: error.message });
    }
  });

  socket.on('disconnect', () => {
    console.log('🔌 Client disconnected:', socket.id);
  });
});

// Start server
server.listen(port, async () => {
  console.log(`🌐 Server running on port ${port}`);
  console.log(`🔌 WebSocket server ready for smoke detection`);
  console.log(`📊 Access dashboard: http://localhost:${port}/health`);
  await initializeServices();
  // Start Drive poller after services attempt to initialize
  startDrivePoller();
});

export default app;
