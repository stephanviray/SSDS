// Debug script to test WebSocket connection
// Run this with: node debug-connection.js

import io from 'socket.io-client';

const testConnection = (ip, port = 3001) => {
  const socketUrl = `http://${ip}:${port}`;
  console.log(`🔌 Testing connection to: ${socketUrl}`);
  
  const socket = io(socketUrl, {
    transports: ['websocket', 'polling'],
    timeout: 10000,
    forceNew: true
  });

  socket.on('connect', () => {
    console.log('✅ Connected successfully!');
    console.log('📡 Socket ID:', socket.id);
    console.log('🔄 Transport:', socket.io.engine.transport.name);
    socket.disconnect();
  });

  socket.on('connect_error', (error) => {
    console.log('❌ Connection failed:', error.message);
    console.log('🔍 Error details:', {
      type: error.type,
      description: error.description,
      context: error.context
    });
  });

  socket.on('disconnect', (reason) => {
    console.log('🔌 Disconnected:', reason);
  });

  // Test after 5 seconds
  setTimeout(() => {
    if (!socket.connected) {
      console.log('⏰ Connection timeout after 5 seconds');
      socket.disconnect();
    }
  }, 5000);
};

// Test with your Raspberry Pi IP
// 🔧 CHANGE THIS TO YOUR ACTUAL PI IP:
const PI_IP = '192.168.1.10'; // Replace with your Pi's actual IP

console.log('🧪 Testing WebSocket connection...');
console.log('📱 This will test if your Pi is accessible from your network');
console.log('🔧 Make sure to update PI_IP with your actual Pi address');

testConnection(PI_IP);
