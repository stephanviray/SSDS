import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import API_CONFIG from '../api-config';

const fetchWithTimeout = async (url, options = {}, timeoutMs = 8000) => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...options, signal: controller.signal });
    return resp;
  } finally {
    clearTimeout(id);
  }
};

const getApiRoot = () => {
  // API_CONFIG.BASE_URL typically ends with /api
  try {
    const base = API_CONFIG.BASE_URL || '';
    if (base.endsWith('/api')) return base.slice(0, -4);
    return base;
  } catch {
    return '';
  }
};

const ShareDeviceScreen = ({ onBack, currentUser, users = [], onUsersChange, onCurrentUserChange, googleSheetsAuth }) => {
  const [targetUsername, setTargetUsername] = useState('');
  const [requests, setRequests] = useState([]);
  const [selectIndex, setSelectIndex] = useState(0);
  const [actionLoadingId, setActionLoadingId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cameraSelected, setCameraSelected] = useState(false);
  const ownCameras = useMemo(() => {
    const cameras = currentUser?.cameras || [];
    // Filter out share requests and invalid camera objects
    return cameras.filter(cam => 
      cam && 
      cam.requestType !== 'share' && 
      !cam.pending &&
      (cam.ip || cam.ipAddress || cam.ip_address)
    );
  }, [currentUser?.cameras]);
  const canShare = !!currentUser?.username && !!targetUsername && ownCameras.length > 0 && !submitting && cameraSelected;

  // Load pending share requests for this user from Google Sheets (serverless)
  useEffect(() => {
    const loadPending = async () => {
      try {
        if (!currentUser?.username || !googleSheetsAuth || !googleSheetsAuth.getUsersFromSheets) return;
        const usersFromSheets = await googleSheetsAuth.getUsersFromSheets();
        const me = usersFromSheets.find(u => (u.username || '').toLowerCase() === (currentUser.username || '').toLowerCase());
        const pending = [];
        const cams = Array.isArray(me?.cameras) ? me.cameras : [];
        for (const item of cams) {
          if (item && item.requestType === 'share' && item.pending === true && (item.to || '').toLowerCase() === (currentUser.username || '').toLowerCase()) {
            pending.push({ id: item.id || `share_${item.from}_${item.to}_${item.camera?.ip || Date.now()}`, email: item.from, label: `Share request: ${item.camera?.name || 'Camera'}`, raw: item });
          }
        }
        setRequests(pending);
      } catch {}
    };
    loadPending();
  }, [currentUser?.username, googleSheetsAuth]);

  const sendShareRequest = async (recipientUsername, camera) => {
    try {
      // Serverless mode: write directly to Google Sheets via existing auth service (if available)
      if (googleSheetsAuth && googleSheetsAuth.getUsersFromSheets && googleSheetsAuth.updateUserCameras) {
        // Load all users from Sheets
        const sheetUsers = await googleSheetsAuth.getUsersFromSheets();
        const recipient = sheetUsers.find(u => (u.username || '').toLowerCase() === recipientUsername.toLowerCase());
        if (!recipient) {
          Alert.alert('User not found', `No user '${recipientUsername}' in Google Sheet.`);
          return false;
        }

        // Create a pending share request in recipient's cameras array (serverless approval)
        const requestId = `share_${Date.now()}`;
        const requestItem = {
          requestType: 'share',
          id: requestId,
          from: currentUser?.username || '',
          to: recipient.username,
          pending: true,
          camera: {
            name: camera.name || 'Camera',
            ip: camera.ip || camera.ipAddress || camera.ip_address || '',
            port: camera.port || 3001,
            location: camera.location || '',
            isShared: true,
            sharedFrom: currentUser?.username || ''
          }
        };
        const updated = Array.isArray(recipient.cameras) ? [...recipient.cameras, requestItem] : [requestItem];
        const res = await googleSheetsAuth.updateUserCameras(recipient.username, updated);
        if (!res || res.success === false) {
          Alert.alert('Share failed', 'Could not write to Google Sheets.');
          return false;
        }
        // Also reflect locally if recipient exists in local users
        if (Array.isArray(users) && onUsersChange) {
          const idx = users.findIndex(u => (u.username || '').toLowerCase() === recipient.username.toLowerCase());
          if (idx !== -1) {
            const newUsers = [...users];
            const recipientLocal = newUsers[idx];
            const localCams = Array.isArray(recipientLocal.cameras) ? recipientLocal.cameras : [];
            newUsers[idx] = { ...recipientLocal, cameras: [...localCams, requestItem] };
            onUsersChange(newUsers);
            try { await AsyncStorage.setItem('users', JSON.stringify(newUsers)); } catch {}
          }
        }
        return true;
      }

      Alert.alert('Not available', 'Google Sheets auth is not initialized. Please login with Sheets enabled.');
      return false;
    } catch (e) {
      Alert.alert('Network error', 'Could not reach server. Check BASE_URL and server status.');
      return false;
    }
  };

  const handleAccept = async (req) => {
    try {
      if (!googleSheetsAuth || !googleSheetsAuth.getUsersFromSheets || !googleSheetsAuth.updateUserCameras) return;
      setActionLoadingId(req.id);
      const sheetUsers = await googleSheetsAuth.getUsersFromSheets();
      const me = sheetUsers.find(u => (u.username || '').toLowerCase() === (currentUser.username || '').toLowerCase());
      const cams = Array.isArray(me?.cameras) ? me.cameras : [];
      const remaining = [];
      let approvedCamera = null;
      for (const item of cams) {
        if (item && item.requestType === 'share' && (item.id === req.id || (item.from || '') === (req.email || ''))) {
          approvedCamera = { ...(item.camera || {}), isShared: true, sharedFrom: item.from };
          continue;
        }
        remaining.push(item);
      }
      if (approvedCamera) remaining.push(approvedCamera);
      const res = await googleSheetsAuth.updateUserCameras(currentUser.username, remaining);
      if (!res || res.success === false) {
        Alert.alert('Approve failed', 'Could not update Google Sheet.');
        setActionLoadingId('');
        return;
      }
      // Update local users cache for current user
      if (Array.isArray(users) && onUsersChange) {
        const idx = users.findIndex(u => (u.username || '').toLowerCase() === (currentUser.username || '').toLowerCase());
        if (idx !== -1) {
          const newUsers = [...users];
          newUsers[idx] = { ...newUsers[idx], cameras: remaining };
          onUsersChange(newUsers);
          try { await AsyncStorage.setItem('users', JSON.stringify(newUsers)); } catch {}
        }
      }
      // Update current user state so camera list refreshes immediately
      if (onCurrentUserChange) {
        onCurrentUserChange({ ...currentUser, cameras: remaining });
      }
    setRequests(requests.filter(r => r.id !== req.id));
      Alert.alert('Approved', 'Camera added to your list.');
    } catch {}
    finally {
      setActionLoadingId('');
    }
  };

  const handleReject = (req) => {
    (async () => {
      try {
        if (!googleSheetsAuth || !googleSheetsAuth.getUsersFromSheets || !googleSheetsAuth.updateUserCameras) return;
        setActionLoadingId(req.id);
        const sheetUsers = await googleSheetsAuth.getUsersFromSheets();
        const me = sheetUsers.find(u => (u.username || '').toLowerCase() === (currentUser.username || '').toLowerCase());
        const cams = Array.isArray(me?.cameras) ? me.cameras : [];
        const remaining = cams.filter(item => !(item && item.requestType === 'share' && (item.id === req.id || (item.from || '') === (req.email || ''))));
        const res = await googleSheetsAuth.updateUserCameras(currentUser.username, remaining);
        if (!res || res.success === false) {
          Alert.alert('Reject failed', 'Could not update Google Sheet.');
          setActionLoadingId('');
          return;
        }
        // Update local users cache
        if (Array.isArray(users) && onUsersChange) {
          const idx = users.findIndex(u => (u.username || '').toLowerCase() === (currentUser.username || '').toLowerCase());
          if (idx !== -1) {
            const newUsers = [...users];
            newUsers[idx] = { ...newUsers[idx], cameras: remaining };
            onUsersChange(newUsers);
            try { await AsyncStorage.setItem('users', JSON.stringify(newUsers)); } catch {}
          }
        }
        // Update current user immediately
        if (onCurrentUserChange) {
          onCurrentUserChange({ ...currentUser, cameras: remaining });
        }
    setRequests(requests.filter(r => r.id !== req.id));
        Alert.alert('Rejected', 'Request removed.');
      } catch {}
      finally {
        setActionLoadingId('');
      }
    })();
  };

  return (
    <View style={styles.container}>
      <BlurView intensity={80} tint="dark" style={styles.headerBlur}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.backButton}>
            <Ionicons name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Share Device</Text>
          <View style={{ width: 26 }} />
        </View>
      </BlurView>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        <View style={styles.inputRow}>
          <View style={styles.iconCircle}>
            <Ionicons name="play" size={14} color="#0b0b0b" />
          </View>
          <TextInput
            style={styles.input}
            placeholder="Enter recipient username"
            placeholderTextColor="#cbd5e1"
            value={targetUsername}
            onChangeText={setTargetUsername}
          />
        </View>

        {ownCameras.length > 0 ? (
          <View style={styles.userCard}>
            <View style={styles.userAvatar}>
              <Ionicons name="videocam" size={20} color="#0b0b0b" />
            </View>
            <View style={[styles.userInfo, !cameraSelected && { transform: [{ translateY: 6 }] }]}>
              <Text style={styles.userEmail}>
                {cameraSelected ? (ownCameras[selectIndex]?.name || 'Camera') : 'Select Camera'}
              </Text>
              <Text style={styles.userLabel}>
                {cameraSelected ? (ownCameras[selectIndex]?.ip || ownCameras[selectIndex]?.ipAddress || ownCameras[selectIndex]?.ip_address || '') : ''}
              </Text>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <TouchableOpacity onPress={() => { setCameraSelected(true); setSelectIndex((selectIndex - 1 + ownCameras.length) % ownCameras.length); }} style={styles.navBtn}><Ionicons name="chevron-back" size={16} color="#fff" /></TouchableOpacity>
              <TouchableOpacity onPress={() => { setCameraSelected(true); setSelectIndex((selectIndex + 1) % ownCameras.length); }} style={styles.navBtn}><Ionicons name="chevron-forward" size={16} color="#fff" /></TouchableOpacity>
            </View>
          </View>
        ) : (
          <Text style={{ color: '#9aa5b1', marginBottom: 12 }}>No cameras to share. Add a camera first.</Text>
        )}

        <TouchableOpacity 
          style={[styles.primaryButton, !canShare && { opacity: 0.3, backgroundColor: '#003366' }]}
          disabled={!canShare}
          activeOpacity={canShare ? 0.7 : 1}
          onPress={async () => {
            if (!canShare) return;
            if (!currentUser?.username) {
              Alert.alert('Not logged in', 'Please login first.');
              return;
            }
            if (!targetUsername) {
              Alert.alert('Missing recipient', 'Enter the recipient username.');
              return;
            }
            if ((targetUsername || '').trim().toLowerCase() === (currentUser.username || '').trim().toLowerCase()) {
              Alert.alert('Invalid recipient', 'You cannot share a camera to yourself.');
              return;
            }
            if (ownCameras.length === 0) {
              Alert.alert('No cameras', 'Add a camera before sharing.');
              return;
            }
            if (!cameraSelected) {
              Alert.alert('No camera selected', 'Please select a camera to share.');
              return;
            }
            setSubmitting(true);
            const camera = ownCameras[selectIndex];
            const ok = await sendShareRequest(targetUsername, camera);
            setSubmitting(false);
            if (ok) {
              Alert.alert('Request sent', `Share request sent to ${targetUsername}.`);
              setTargetUsername('');
              setCameraSelected(false);
            } else {
              Alert.alert('Failed', 'Could not send share request. Check network/server and try again.');
            }
          }}
        >
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={[styles.primaryButtonText, !canShare && { opacity: 0.5 }]}>Share</Text>}
        </TouchableOpacity>

        <Text style={styles.sectionHeading}>Requesting devices:</Text>

        {requests.map(req => (
          <View key={req.id} style={styles.requestRow}>
            <View style={styles.requestCard}>
              <View style={styles.userAvatar}>
                <Ionicons name="person" size={18} color="#0b0b0b" />
              </View>
              <View style={styles.requestInfo}>
                <Text style={styles.requestEmail}>{req.email}</Text>
                <Text style={styles.requestLabel}>{req.label}</Text>
              </View>
            </View>
            <View style={styles.requestActions}>
              <TouchableOpacity disabled={actionLoadingId === req.id} onPress={async () => {
                // Approve via backend
                try {
                  await fetchWithTimeout(`${API_CONFIG.BASE_URL}/shares/${encodeURIComponent(req.id)}/approve`, { method: 'POST' });
                } catch {}
                handleAccept(req);
              }} style={[styles.acceptBtn, actionLoadingId === req.id && { opacity: 0.7 }]}>
                {actionLoadingId === req.id ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="checkmark" size={16} color="#fff" />
                )}
              </TouchableOpacity>
              <TouchableOpacity disabled={actionLoadingId === req.id} onPress={async () => {
                try {
                  await fetchWithTimeout(`${API_CONFIG.BASE_URL}/shares/${encodeURIComponent(req.id)}/reject`, { method: 'POST' });
                } catch {}
                handleReject(req);
              }} style={[styles.rejectBtn, actionLoadingId === req.id && { opacity: 0.7 }]}>
                {actionLoadingId === req.id ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="close" size={16} color="#fff" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1220'
  },
  headerBlur: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 60,
    zIndex: 10,
    overflow: 'hidden'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    paddingTop: 12
  },
  backButton: {
    padding: 4
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700'
  },
  content: {
    flex: 1,
    paddingTop: 110,
    paddingHorizontal: 16
  },
  contentContainer: {
    paddingBottom: 120
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 16
  },
  iconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8
  },
  input: {
    flex: 1,
    color: '#e6e9ef',
    fontSize: 13
  },
  menuButton: {
    padding: 6
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0,149,255,0.5)',
    padding: 12,
    marginBottom: 16
  },
  userAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12
  },
  userInfo: {
    flex: 1
  },
  userEmail: {
    color: '#e6e9ef',
    fontWeight: '700'
  },
  userLabel: {
    color: '#9aa5b1',
    fontSize: 12
  },
  primaryButton: {
    backgroundColor: '#00377A',
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 24,
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 20,
    minWidth: 220,
  },
  primaryButtonText: {
    color: '#fff',
    fontWeight: '700'
  },
  sectionHeading: {
    color: '#e6e9ef',
    marginBottom: 10,
    fontWeight: '700'
  },
  requestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12
  },
  requestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 12,
    flex: 1,
    marginRight: 10
  },
  requestInfo: {
    marginLeft: 10
  },
  requestEmail: {
    color: '#e6e9ef',
    fontWeight: '700'
  },
  requestLabel: {
    color: '#9aa5b1',
    fontSize: 12
  },
  requestActions: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  acceptBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8
  },
  rejectBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center'
  },
  navBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#00377A',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8
  }
});

export default ShareDeviceScreen;
