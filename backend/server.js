import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { WebSocketSmokeHandler } from './websocket-handler.js';
import { GoogleSheetsDB } from './google-database.js';
import { GoogleDriveStorage } from './google-drive.js';
import { SimpleSmokeSheetsDB } from './simple-sheets.js';
import { OAuthSmokeHandler } from './oauth-smoke-handler.js';
import { DirectSheetsDB } from './direct-sheets.js';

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
const GOOGLE_SPREADSHEET_ID = '1hdKEDFpwFCTrv8S94eVkEHTk0mkTkWXTAXiW8KvnPko';
const GOOGLE_DRIVE_FOLDER_ID = '1WWdHeyJnr6DACOV5HkRogJqGPjrjch4q';

// Initialize services
const googleDB = new GoogleSheetsDB();
const googleDrive = new GoogleDriveStorage();
const smokeHandler = new WebSocketSmokeHandler();
const simpleDB = new SimpleSmokeSheetsDB(GOOGLE_API_KEY, null);
const oauthHandler = new OAuthSmokeHandler();
const directDB = new DirectSheetsDB(GOOGLE_API_KEY, GOOGLE_SPREADSHEET_ID);

let isInitialized = false;
let usingSimpleMode = false;
let usingOAuthMode = false;
let usingDirectMode = false;

// Initialize function
async function initializeServices() {
  try {
    console.log('🚀 Initializing Google Services...');
    
    // Try full service account mode first
    const dbInit = await googleDB.initialize();
    const driveInit = await googleDrive.initialize();
    
    if (dbInit && driveInit) {
      const smokeInit = await smokeHandler.initialize();
      if (smokeInit) {
        isInitialized = true;
        usingSimpleMode = false;
        usingOAuthMode = false;
        console.log('✅ Full Google Services initialized!');
        console.log('🔥 Smoke Detection with Google Drive ready!');
        return;
      }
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
    console.log('📊 Trying direct mode with your Google Sheets...');
    console.log('🔗 Spreadsheet ID:', GOOGLE_SPREADSHEET_ID);
    
    const spreadsheetInfo = await directDB.getSpreadsheetInfo();
    if (spreadsheetInfo) {
      await directDB.setupSmokeDetectionHeaders();
      
      isInitialized = true;
      usingSimpleMode = false;
      usingOAuthMode = false;
      usingDirectMode = true;
      console.log('✅ Direct Google Sheets mode initialized!');
      console.log(`📋 Connected to: "${spreadsheetInfo.title}"`);
      console.log(`🔗 Spreadsheet: ${spreadsheetInfo.url}`);
      console.log('📊 Reading from your actual Google Sheet!');
      console.log('💡 Detection data will be logged for manual entry');
      return;
    }
    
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

    const own = await googleDB.getUserCameras(userId);
    let cameras = own;
    if (includeShared === 'true') {
      const shared = await googleDB.getSharedCamerasForUser(userId);
      cameras = [...own, ...shared];
    }
    res.json({ cameras });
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

    const cameraId = await googleDB.addCamera({
      userId,
      cameraName,
      ipAddress,
      port,
      username,
      password,
      streamUrl,
      location,
      description
    });

    if (cameraId) {
      res.json({ 
        success: true, 
        cameraId, 
        message: 'Camera added successfully' 
      });
    } else {
      res.status(500).json({ error: 'Failed to add camera' });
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
});

export default app;
