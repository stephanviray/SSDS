/**
 * Test Socket Server for Camera Connection Debugging
 * 
 * This creates a simple Socket.IO server that simulates a camera feed
 * Use this to test if your React Native app can connect to Socket.IO
 * 
 * Usage:
 *   node test-socket-server.js
 * 
 * Then in your app, add a camera with IP: YOUR_PC_IP
 */

import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import fs from 'fs';
import path from 'path';

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  transports: ['websocket', 'polling']
});

const PORT = 3001;

// Serve a simple web interface for testing
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Test Camera Server</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          max-width: 800px;
          margin: 50px auto;
          padding: 20px;
          background: #f5f5f5;
        }
        .status {
          padding: 20px;
          background: white;
          border-radius: 8px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .success { color: #4CAF50; }
        .info { color: #2196F3; }
        h1 { color: #333; }
        .code {
          background: #f0f0f0;
          padding: 10px;
          border-radius: 4px;
          font-family: monospace;
          margin: 10px 0;
        }
      </style>
    </head>
    <body>
      <div class="status">
        <h1 class="success">✅ Test Camera Server Running</h1>
        <p class="info"><strong>Port:</strong> ${PORT}</p>
        <p class="info"><strong>Socket.IO:</strong> Active</p>
        <p class="info"><strong>Connected Clients:</strong> <span id="clients">0</span></p>
        
        <h2>How to Connect from Your App</h2>
        <p>1. Find your PC's IP address:</p>
        <div class="code">ipconfig</div>
        
        <p>2. In your React Native app, add a camera with:</p>
        <div class="code">
          Camera Name: Test Camera<br>
          IP Address: YOUR_PC_IP<br>
          Location: Test Location
        </div>
        
        <p>3. You should see test frames being streamed!</p>
      </div>
      
      <script src="/socket.io/socket.io.js"></script>
      <script>
        const socket = io();
        socket.on('connect', () => {
          console.log('Connected to test server');
        });
        
        setInterval(() => {
          fetch('/api/clients')
            .then(r => r.json())
            .then(data => {
              document.getElementById('clients').textContent = data.count;
            });
        }, 1000);
      </script>
    </body>
    </html>
  `);
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    service: 'test-camera-server',
    port: PORT,
    clients: io.engine.clientsCount
  });
});

// Client count API
app.get('/api/clients', (req, res) => {
  res.json({ count: io.engine.clientsCount });
});

// Create a simple test image (1x1 red pixel JPEG)
const createTestImage = () => {
  // Base64 encoded 1x1 red JPEG
  return '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
};

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('✅ Client connected:', socket.id);
  console.log('   Total clients:', io.engine.clientsCount);
  
  // Send welcome message
  socket.emit('connection_status', {
    message: 'Connected to test camera server',
    serverId: 'test-server-001',
    timestamp: new Date().toISOString()
  });
  
  // Simulate camera feed (10 FPS)
  const feedInterval = setInterval(() => {
    const testImage = createTestImage();
    
    socket.emit('camera_feed', {
      imageData: testImage,
      timestamp: new Date().toISOString(),
      frameNumber: Date.now(),
      detections: [] // No smoke detected in test
    });
  }, 100); // 10 FPS
  
  // Simulate occasional smoke detection (every 30 seconds)
  const smokeInterval = setInterval(() => {
    socket.emit('smoke_detected', {
      imageData: createTestImage(),
      timestamp: new Date().toISOString(),
      confidence: 0.85,
      location: 'Test Location',
      detectionId: `test_${Date.now()}`
    });
    
    console.log('🔥 Simulated smoke detection sent to client:', socket.id);
  }, 30000);
  
  // Handle client messages
  socket.on('request_frame', () => {
    socket.emit('camera_feed', {
      imageData: createTestImage(),
      timestamp: new Date().toISOString(),
      frameNumber: Date.now(),
      detections: []
    });
  });
  
  socket.on('ping', () => {
    socket.emit('pong', { timestamp: Date.now() });
  });
  
  // Handle disconnection
  socket.on('disconnect', () => {
    clearInterval(feedInterval);
    clearInterval(smokeInterval);
    console.log('❌ Client disconnected:', socket.id);
    console.log('   Remaining clients:', io.engine.clientsCount);
  });
});

// Start server
server.listen(PORT, () => {
  console.log('\n========================================');
  console.log('🎥 Test Camera Server Started');
  console.log('========================================');
  console.log(`Port: ${PORT}`);
  console.log(`Web Interface: http://localhost:${PORT}`);
  console.log('\nTo connect from your app:');
  console.log('1. Find your PC IP: ipconfig');
  console.log('2. Add camera with that IP in your app');
  console.log('3. You should see test frames streaming');
  console.log('========================================\n');
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down test server...');
  io.close();
  server.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
});

export default app;

