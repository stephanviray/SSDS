import { NativeModules, Platform, PermissionsAndroid } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import WifiManager from 'react-native-wifi-reborn';

// Check if we're running in bridgeless mode
const isBridgeless = Object.keys(NativeModules).length === 0;
console.log('Running in bridgeless mode:', isBridgeless);

// Extract the WifiScanner module, if available
const { WifiScanner } = NativeModules;

// REAL-TIME WiFi implementation
const WifiScannerModule = {
  // Get available networks using actual hardware when possible
  getAvailableNetworks: async () => {
    // First try using NetInfo which works in bridgeless mode
    try {
      // Get real network info (works with or without bridge)
      const netInfo = await NetInfo.fetch();
      
      // If we have WiFi connection, create a real entry for it
      if (netInfo.type === 'wifi' && netInfo.details) {
        const wifiDetails = netInfo.details;
        console.log('ACTUAL CONNECTED NETWORK:', wifiDetails);
        
        let networkSsid = wifiDetails.ssid || '';
        let networkBssid = wifiDetails.bssid || '';
        
        // If SSID is not available from NetInfo, try to get it from the native module
        if (!networkSsid && Platform.OS === 'android' && WifiScanner && !isBridgeless) {
          try {
            // Call the native module directly to avoid circular reference
            const currentWifi = await WifiScanner.getCurrentWifiSSID();
            if (currentWifi && currentWifi.SSID) {
              networkSsid = currentWifi.SSID;
              // If BSSID was also provided, use it
              if (currentWifi.BSSID) {
                networkBssid = currentWifi.BSSID;
              }
              console.log('Retrieved SSID from native module:', networkSsid);
            }
          } catch (ssidError) {
            console.error('Failed to get SSID from native module:', ssidError);
          }
        }
        
        // Return the actually connected network with real data
        const realWifiNetwork = {
          SSID: networkSsid || '',
          BSSID: networkBssid || '00:00:00:00:00:00', 
          level: netInfo.strength ? Math.floor(-50 * (1 - netInfo.strength)) : -60,
          frequency: wifiDetails.frequency || 2462,
          capabilities: wifiDetails.ipAddress ? 'CONNECTED' : 'UNKNOWN',
          isSecured: true,
          isCurrentNetwork: true
        };
        
        // Now try to get neighboring networks if bridge is available
        if (Platform.OS === 'android' && WifiScanner && !isBridgeless) {
          try {
            // Get additional networks from native module
            const nativeNetworks = await WifiScanner.getAvailableNetworks();
            
            // Filter out the current network to avoid duplicates
            const otherNetworks = nativeNetworks.filter(n => n.BSSID !== realWifiNetwork.BSSID);
            
            // Return current network first, then other networks
            return [realWifiNetwork, ...otherNetworks];
          } catch (error) {
            console.log('Native WiFi scan failed, returning only current connection:', error.message);
            return [realWifiNetwork];
          }
        }
        
        // If native scanning isn't available, just return the current network
        return [realWifiNetwork];
      }
      
      // Fall back to native scanning if no WiFi info from NetInfo
      if (Platform.OS === 'android' && WifiScanner && !isBridgeless) {
        try {
          return await WifiScanner.getAvailableNetworks();
        } catch (error) {
          console.error('Native WiFi scan failed:', error.message);
          throw new Error('Cannot access WiFi hardware: ' + error.message);
        }
      }
      
      // No WiFi connection and no native scanning available
      throw new Error('No WiFi connection available and cannot scan for networks');
    } catch (error) {
      console.error('Error scanning WiFi networks:', error);
      throw error;
    }
  },
  
  // Check if WiFi is enabled using real hardware info
  isWifiEnabled: async () => {
    try {
      // Use NetInfo to check real connection state (works in bridgeless mode)
      const netInfo = await NetInfo.fetch();
      
      // If we're on WiFi, it's definitely enabled
      if (netInfo.type === 'wifi') {
        return true;
      }
      
      // If NetInfo says we're connected but not on WiFi, check if WiFi is just disabled
      if (Platform.OS === 'android' && WifiScanner && !isBridgeless) {
        try {
          return await WifiScanner.isWifiEnabled();
        } catch (error) {
          console.error('Native WiFi state check failed:', error.message);
          // Best guess based on netInfo
          return netInfo.isConnected && netInfo.isInternetReachable;
        }
      }
      
      // Best guess if we can't check native state
      return netInfo.isConnected && netInfo.type !== 'cellular';
    } catch (error) {
      console.error('Error checking WiFi state:', error);
      throw error;
    }
  },
  
  // Get details about current connection
  getCurrentConnection: async () => {
    try {
      const netInfo = await NetInfo.fetch();
      if (netInfo.type === 'wifi' && netInfo.details) {
        let ssid = netInfo.details.ssid || '';
        let bssid = netInfo.details.bssid || '';
        let ipAddress = netInfo.details.ipAddress || '';

        // Fallback to WifiManager when SSID/BSSID missing or privacy placeholder
        if (!ssid || bssid === '02:00:00:00:00:00') {
          try {
            await WifiScannerModule.requestWifiPermissions();
            const [ssidFallback, bssidFallback] = await Promise.all([
              WifiManager.getCurrentWifiSSID().catch(() => ''),
              WifiManager.getBSSID().catch(() => '')
            ]);
            if (ssidFallback) ssid = ssidFallback;
            if (bssidFallback && bssidFallback !== '02:00:00:00:00:00') bssid = bssidFallback;
          } catch (e) {}
        }

        // Fallback to WifiManager for IP if missing
        if (!ipAddress && Platform.OS === 'android') {
          try {
            const ip4 = await WifiManager.getIPV4Address();
            if (ip4) ipAddress = ip4;
          } catch (e) {}
        }

        return {
          ...netInfo.details,
          ssid,
          bssid,
          ipAddress,
          strength: netInfo.strength || 0,
          isConnected: true,
          timestamp: new Date().toISOString()
        };
      }
      return null;
    } catch (error) {
      console.error('Error getting current WiFi connection:', error);
      throw error;
    }
  },
  
  // Get current WiFi SSID directly from the device
  getCurrentWifiSSID: async () => {
    try {
      // Try with NetInfo first (most reliable on iOS)
      const netInfo = await NetInfo.fetch();
      if (netInfo.type === 'wifi' && netInfo.details) {
        const netDetails = netInfo.details;
        if (netDetails.ssid && netDetails.bssid && netDetails.bssid !== '02:00:00:00:00:00') {
          return { SSID: netDetails.ssid, BSSID: netDetails.bssid, available: true };
        }
      }
      
      // If NetInfo doesn't provide SSID and native module is available (better for Android)
      if (WifiScanner && !isBridgeless) {
        try {
          console.log('Trying native getCurrentWifiSSID method...');
          const wifiInfo = await WifiScanner.getCurrentWifiSSID();
          console.log('Native SSID result:', wifiInfo);
          if (wifiInfo && wifiInfo.SSID) return wifiInfo;
        } catch (error) {
          console.error('Native WiFi SSID retrieval failed:', error.message);
        }
      }

      // Final Android fallback using react-native-wifi-reborn
      if (Platform.OS === 'android') {
        try {
          await WifiScannerModule.requestWifiPermissions();
          const [ssid, bssid] = await Promise.all([
            WifiManager.getCurrentWifiSSID().catch(() => ''),
            WifiManager.getBSSID().catch(() => '')
          ]);
          if (ssid) {
            return { SSID: ssid, BSSID: bssid || '', available: true };
          }
        } catch (e) {}
      }
      
      return { SSID: '', available: false };
    } catch (error) {
      console.error('Error getting current WiFi SSID:', error);
      return { SSID: '', available: false };
    }
  }
};

// Real-time subscription to connection changes
WifiScannerModule.addConnectionListener = (callback) => {
  // callback receives { isConnected, type, ssid, bssid, ipAddress, strength, details, timestamp }
  const unsubscribe = NetInfo.addEventListener((state) => {
    const isWifi = state.type === 'wifi';
    const details = state.details || {};
    const update = {
      isConnected: !!state.isConnected && (isWifi ? true : !!state.isInternetReachable),
      type: state.type,
      ssid: isWifi ? details.ssid || '' : '',
      bssid: isWifi ? details.bssid || '' : '',
      ipAddress: isWifi ? details.ipAddress || '' : '',
      strength: typeof state.strength === 'number' ? state.strength : 0,
      details,
      timestamp: new Date().toISOString()
    };
    callback(update);
  });
  return unsubscribe;
};

// Polling-based real-time monitor with Android enrichment (Android 10+)
WifiScannerModule.startConnectionMonitor = (callback, intervalMs = 2000) => {
  let stopped = false;
  let lastSignature = '';

  const tick = async () => {
    if (stopped) return;
    try {
      const state = await NetInfo.fetch();
      const isWifi = state.type === 'wifi';
      let details = state.details || {};
      let ssid = isWifi ? details.ssid || '' : '';
      let bssid = isWifi ? details.bssid || '' : '';
      let ipAddress = isWifi ? details.ipAddress || '' : '';

      // Enrich on Android when SSID missing or BSSID is privacy placeholder
      if (Platform.OS === 'android' && isWifi && (!ssid || bssid === '02:00:00:00:00:00')) {
        try {
          await WifiScannerModule.requestWifiPermissions();
          const [ssidFb, bssidFb] = await Promise.all([
            WifiManager.getCurrentWifiSSID().catch(() => ''),
            WifiManager.getBSSID().catch(() => '')
          ]);
          if (ssidFb) ssid = ssidFb;
          if (bssidFb && bssidFb !== '02:00:00:00:00:00') bssid = bssidFb;
        } catch (e) {}
      }

      // Also enrich IP via WifiManager if missing
      if (Platform.OS === 'android' && isWifi && !ipAddress) {
        try {
          const ip4 = await WifiManager.getIPV4Address();
          if (ip4) ipAddress = ip4;
        } catch (e) {}
      }

      const update = {
        isConnected: !!state.isConnected && (isWifi ? true : !!state.isInternetReachable),
        type: state.type,
        ssid,
        bssid,
        ipAddress,
        strength: typeof state.strength === 'number' ? state.strength : 0,
        details,
        timestamp: new Date().toISOString()
      };

      const signature = `${update.type}|${update.isConnected}|${update.ssid}|${update.bssid}|${update.ipAddress}`;
      if (signature !== lastSignature) {
        lastSignature = signature;
        callback(update);
      }
    } catch (e) {
      // swallow errors and keep polling
    } finally {
      if (!stopped) {
        setTimeout(tick, intervalMs);
      }
    }
  };

  // kick off
  setTimeout(tick, 0);

  return () => { stopped = true; };
};

// Convenience helper to get current IP address
WifiScannerModule.getCurrentIpAddress = async () => {
  const info = await NetInfo.fetch();
  if (info && info.type === 'wifi' && info.details) {
    return info.details.ipAddress || '';
  }
  return '';
};

// Android runtime permission helper for WiFi/SSID access
WifiScannerModule.requestWifiPermissions = async () => {
  if (Platform.OS !== 'android') return true;

  try {
    // Android 13+ requires NEARBY_WIFI_DEVICES; earlier versions need location
    const sdkVersion = Platform.constants?.Release ? parseInt(Platform.constants.Release, 10) : undefined;
    const isTiramisuOrNewer = (Platform.Version && Platform.Version >= 33) || (sdkVersion && sdkVersion >= 13);

    if (isTiramisuOrNewer) {
      const granted = await PermissionsAndroid.request(
        'android.permission.NEARBY_WIFI_DEVICES',
        {
          title: 'Wi‑Fi Permission',
          message: 'Allow access to nearby Wi‑Fi to read SSID/BSSID for setup.',
          buttonPositive: 'Allow'
        }
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) return false;
      // Still request fine location to maximize compatibility across OEMs
      const fine = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: 'Location Permission',
          message: 'Allow precise location to access Wi‑Fi SSID/BSSID.',
          buttonPositive: 'Allow'
        }
      );
      if (fine !== PermissionsAndroid.RESULTS.GRANTED) return false;
      return true;
    }

    // Android 12 and below: need fine location for SSID/BSSID
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      {
        title: 'Location Permission',
        message: 'Allow location to access Wi‑Fi SSID/BSSID for setup.',
        buttonPositive: 'Allow'
      }
    );
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) return false;
    // Request coarse as well for completeness
    const coarse = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION
    );
    return coarse === PermissionsAndroid.RESULTS.GRANTED;
  } catch (e) {
    return false;
  }
};

// Open OS app settings to let user grant permissions manually
WifiScannerModule.openAppSettings = async () => {
  try {
    const { Linking } = require('react-native');
    if (Linking && Linking.openSettings) {
      await Linking.openSettings();
      return true;
    }
  } catch (e) {}
  return false;
};

export default WifiScannerModule; 