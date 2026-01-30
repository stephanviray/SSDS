// API Configuration - Universal IP Access
// This allows connections to ANY IP address
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// 🔧 CONFIGURE YOUR IP HERE:
// Set your Raspberry Pi's IP address, or leave empty for platform defaults
const LAN_IP = ''; // e.g., '192.168.1.100', '10.0.0.50', '172.16.0.25', etc.

const DEFAULTS = {
  android: 'http://10.0.2.2:3001/api', // Android emulator (localhost)
  ios: 'http://localhost:3001/api',     // iOS simulator (localhost)
  web: 'http://localhost:3001/api',     // Web browser (localhost)
};

// Build the API URL
const resolvedBaseUrl = LAN_IP
  ? `http://${LAN_IP}:3001/api`
  : (DEFAULTS[Platform.OS] || DEFAULTS.web);

// --- Auto-discovery of backend on local network ---
let cachedDiscoveredBaseUrl = null;
let discoveryInFlight = null;

async function tryFetch(url, timeoutMs = 1500) {
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(t);
    return res && res.ok;
  } catch (_) {
    return false;
  }
}

async function discoverBaseUrl() {
  if (cachedDiscoveredBaseUrl) return cachedDiscoveredBaseUrl;
  if (discoveryInFlight) return discoveryInFlight;

  discoveryInFlight = (async () => {
    // 1) Use stored value first
    try {
      const stored = await AsyncStorage.getItem('api_base_url');
      if (stored && await tryFetch(`${stored.replace(/\/$/, '')}/health`)) {
        cachedDiscoveredBaseUrl = stored.replace(/\/$/, '');
        return cachedDiscoveredBaseUrl;
      }
    } catch {}

    // 2) If LAN_IP configured, use it
    if (LAN_IP) {
      const candidate = `http://${LAN_IP}:3001/api`;
      if (await tryFetch(`${candidate}/health`)) {
        cachedDiscoveredBaseUrl = candidate;
        try { await AsyncStorage.setItem('api_base_url', cachedDiscoveredBaseUrl); } catch {}
        return cachedDiscoveredBaseUrl;
      }
    }

    // 3) Try common LAN candidates quickly in parallel
    const commonHosts = [
      '192.168.0.10','192.168.0.20','192.168.0.50','192.168.0.100','192.168.0.101','192.168.0.150','192.168.0.200',
      '192.168.1.10','192.168.1.20','192.168.1.50','192.168.1.100','192.168.1.101','192.168.1.150','192.168.1.200',
      '10.0.0.10','10.0.0.20','10.0.0.50','10.0.0.100','10.0.0.101','10.0.0.150','10.0.0.200'
    ];
    const urls = commonHosts.map(ip => `http://${ip}:3001/api`);
    const checks = urls.map(async (base) => (await tryFetch(`${base}/health`)) ? base : null);
    const results = await Promise.all(checks);
    const found = results.find(Boolean);
    if (found) {
      cachedDiscoveredBaseUrl = found;
      try { await AsyncStorage.setItem('api_base_url', cachedDiscoveredBaseUrl); } catch {}
      return cachedDiscoveredBaseUrl;
    }

    // 4) Fallback to defaults
    cachedDiscoveredBaseUrl = resolvedBaseUrl.replace(/\/$/, '');
    return cachedDiscoveredBaseUrl;
  })();

  return discoveryInFlight;
}

export const API_CONFIG = {
  BASE_URL: resolvedBaseUrl,
  // Async resolver that discovers backend on the LAN and caches it
  async getBaseUrl() {
    return await discoverBaseUrl();
  },
  // Helper function to get WebSocket URL for any IP
  getWebSocketUrl: (ip, port = 3001) => `http://${ip}:${port}`,
  // Helper function to get API URL for any IP
  getApiUrl: (ip, port = 3001) => `http://${ip}:${port}/api`,
};

export default API_CONFIG;