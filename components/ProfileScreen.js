import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Alert,
  Dimensions,
  ScrollView
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { Image, TextInput, Modal } from 'react-native';
import * as FileSystem from 'expo-file-system';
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
  getAvatarSize,
  getButtonHeight,
  getButtonPadding,
  spacing,
  borderRadius,
  fontSize,
  iconSize
} from '../utils/responsive';

const ProfileScreen = ({ 
  currentUser,
  onLogout,
  onShareDevice,
  onChangeAvatar,
  onUpdateProfile
}) => {
  const [isSaving, setIsSaving] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editUsername, setEditUsername] = useState(currentUser?.username || '');
  const [editEmail, setEditEmail] = useState(currentUser?.email || '');
  const [showEditModal, setShowEditModal] = useState(false);

  const pickImageFromGallery = async () => {
    try {
      // Request permissions
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission required', 'We need access to your photos to set a profile picture.');
        return;
      }

      const mediaTypeImages = (ImagePicker.MediaType && ImagePicker.MediaType.Images) || ImagePicker.MediaTypeOptions.Images;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: mediaTypeImages,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true
      });

      if (result.canceled) return;

      const asset = result.assets && result.assets[0];
      if (!asset) {
        Alert.alert('Error', 'Failed to load image. Please try another photo.');
        return;
      }

      let base64Data = asset.base64;
      try {
        if (!base64Data && asset.uri) {
          base64Data = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
        }
      } catch {}
      if (!base64Data) {
        Alert.alert('Error', 'Could not process selected image.');
        return;
      }

      const mime = asset.mimeType || 'image/jpeg';
      const dataUrl = `data:${mime};base64,${base64Data}`;
      setIsSaving(true);
      await onChangeAvatar?.(dataUrl);
      setIsSaving(false);
      Alert.alert('Success', 'Profile photo updated');
    } catch (e) {
      setIsSaving(false);
      Alert.alert('Error', e?.message || 'Failed to update profile photo');
    }
  };
  const handleLogout = () => {
    onLogout();
  };

  return (
    <View style={styles.container}>
      <BlurView intensity={80} tint="dark" style={styles.headerBlur}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Profile</Text>
        </View>
      </BlurView>

      <ScrollView 
        style={styles.content} 
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Avatar Section */}
        <View style={styles.avatarSection}>
          <LinearGradient
            colors={["#0ea5e9", "#3b82f6", "#8b5cf6"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.avatarRing}
          >
            <TouchableOpacity style={styles.avatarInner} onPress={pickImageFromGallery} activeOpacity={0.8}>
              {currentUser?.profileImage ? (
                <>
                  <Image
                    source={{ uri: currentUser.profileImage.startsWith('data:') ? currentUser.profileImage : `data:image/jpeg;base64,${currentUser.profileImage}` }}
                    style={styles.avatarImageTag}
                  />
                  <View style={styles.cameraBadge}>
                    <Ionicons name="camera" size={16} color="#0B1220" />
                  </View>
                </>
              ) : (
                <>
                  <Ionicons name="person" size={54} color="#e5f0ff" />
                  <View style={styles.cameraBadge}>
                    <Ionicons name="camera" size={16} color="#0B1220" />
                  </View>
                </>
              )}
            </TouchableOpacity>
          </LinearGradient>
          <Text style={styles.username}>{currentUser?.username || 'User'}</Text>
          <Text style={styles.subtitle}></Text>
          {isSaving && (
            <Text style={styles.savingText}>Saving photo...</Text>
          )}
        </View>

        {/* User Information Section */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Account Information</Text>
          {editMode ? (
            <>
              <View style={styles.row}>
                <View style={styles.rowIconWrap}>
                  <Ionicons name="person-outline" size={18} color="#9aa5b1" />
                </View>
                <View style={styles.infoContent}> 
                  <Text style={styles.infoLabel}>Username</Text>
                  <View style={styles.inputWrap}>
                    <TextInput
                      style={styles.input}
                      value={editUsername}
                      onChangeText={setEditUsername}
                      placeholder="Username"
                      placeholderTextColor="#9aa5b1"
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                    />
                  </View>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.row}>
                <View style={styles.rowIconWrap}>
                  <Ionicons name="mail-outline" size={18} color="#9aa5b1" />
                </View>
                <View style={styles.infoContent}> 
                  <Text style={styles.infoLabel}>Email</Text>
                  <View style={styles.inputWrap}>
                    <TextInput
                      style={styles.input}
                      value={editEmail}
                      onChangeText={setEditEmail}
                      placeholder="Email"
                      placeholderTextColor="#9aa5b1"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                    />
                  </View>
                </View>
              </View>

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.cancelBtn]}
                  onPress={() => {
                    setEditMode(false);
                    setEditUsername(currentUser?.username || '');
                    setEditEmail(currentUser?.email || '');
                  }}
                >
                  <Text style={styles.actionBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.saveBtn]}
                  onPress={async () => {
                    try {
                      setIsSaving(true);
                      await onUpdateProfile?.(currentUser?.username, { username: editUsername, email: editEmail });
                      setIsSaving(false);
                      setEditMode(false);
                      Alert.alert('Saved', 'Profile updated');
                    } catch (e) {
                      setIsSaving(false);
                      Alert.alert('Error', e?.message || 'Failed to update profile');
                    }
                  }}
                >
                  <Text style={[styles.actionBtnText, { color: '#fff' }]}>Save</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
          
          <View style={styles.row}>
            <View style={styles.rowIconWrap}>
              <Ionicons name="person-outline" size={18} color="#9aa5b1" />
            </View>
            <View style={styles.infoContent}>
              <Text style={styles.infoLabel}>Full Name</Text>
              <Text style={styles.infoValue}>
                {currentUser?.firstname && currentUser?.lastname 
                  ? `${currentUser.firstname} ${currentUser.lastname}` 
                  : currentUser?.firstname || currentUser?.lastname || 'N/A'}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.row}>
            <View style={styles.rowIconWrap}>
              <Ionicons name="mail-outline" size={18} color="#9aa5b1" />
            </View>
            <View style={styles.infoContent}>
              <Text style={styles.infoLabel}>Email</Text>
              <Text style={styles.infoValue}>{currentUser?.email || 'N/A'}</Text>
            </View>
          </View>

          <View style={styles.divider} />

              <TouchableOpacity style={styles.editProfileBtn} onPress={() => {
                setEditUsername(currentUser?.username || '');
                setEditEmail(currentUser?.email || '');
                setShowEditModal(true);
              }}>
                <Ionicons name="create-outline" size={18} color="#e6e9ef" />
                <Text style={styles.editProfileText}></Text>
              </TouchableOpacity>
            </>
          )}

          <View style={styles.row}>
            <View style={styles.rowIconWrap}>
              <Ionicons name="camera-outline" size={18} color="#9aa5b1" />
            </View>
            <View style={styles.infoContentRow}>
              <View>
                <Text style={styles.infoLabel}>Cameras</Text>
                <Text style={styles.infoValue}>Connected devices</Text>
              </View>
              <View style={styles.chip}>
                <Text style={styles.chipText}>{currentUser?.cameras?.length || 0}</Text>
              </View>
            </View>
          </View>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.settingItem} onPress={onShareDevice}>
            <View style={styles.rowIconWrap}>
              <Ionicons name="share-social-outline" size={18} color="#9aa5b1" />
            </View>
            <Text style={styles.settingText}>Share device</Text>
            <Ionicons name="chevron-forward" size={18} color="#788290" />
          </TouchableOpacity>
        </View>


        {/* Logout Section */}
        <View style={styles.logoutSection}>
          <TouchableOpacity 
            style={styles.logoutButton} 
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <Ionicons name="log-out-outline" size={20} color="#fff" />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      {/* Edit Profile Modal */}
      <Modal
        visible={showEditModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowEditModal(false)}
      >
        <BlurView intensity={100} tint="dark" style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Profile</Text>
            <View style={styles.row}>
              <View style={styles.infoContent}> 
                <Text style={styles.infoLabel}>Username</Text>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.input}
                    value={editUsername}
                    onChangeText={setEditUsername}
                    placeholder="Username"
                    placeholderTextColor="#9aa5b1"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                  />
                </View>
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.infoContent}> 
                <Text style={styles.infoLabel}>Email</Text>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.input}
                    value={editEmail}
                    onChangeText={setEditEmail}
                    placeholder="Email"
                    placeholderTextColor="#9aa5b1"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                  />
                </View>
              </View>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton]}
                onPress={() => {
                  setShowEditModal(false);
                  setEditUsername(currentUser?.username || '');
                  setEditEmail(currentUser?.email || '');
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.modalButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalPrimary]}
                onPress={async () => {
                  try {
                    setIsSaving(true);
                    await onUpdateProfile?.(currentUser?.username, { username: editUsername, email: editEmail });
                    setIsSaving(false);
                    setShowEditModal(false);
                    Alert.alert('Saved', 'Profile updated');
                  } catch (e) {
                    setIsSaving(false);
                    Alert.alert('Error', e?.message || 'Failed to update profile');
                  }
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.modalButtonText, { color: '#fff' }]}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </BlurView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1220',
  },
  headerBlur: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 50,
    zIndex: 10,
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    overflow: 'visible',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    paddingTop: 0,
    backgroundColor: 'transparent',
    width: '100%',
    height: 65,
  },
  headerTitle: {
    fontSize: fontSize.xxl,
    fontWeight: 'bold',
    color: '#fff',
  },
  content: {
    flex: 1,
    padding: spacing.xl,
    paddingTop: spacing.xxxl + spacing.xl,
  },
  contentContainer: {
    paddingBottom: hp(12), // ensure bottom space so navbar doesn't cover logout button
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: spacing.xxl,
    marginTop: spacing.md,
  },
  avatarRing: {
    width: getAvatarSize('large'),
    height: getAvatarSize('large'),
    borderRadius: getAvatarSize('large') / 2,
    padding: spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  avatarInner: {
    width: getAvatarSize('large') - spacing.xs * 2,
    height: getAvatarSize('large') - spacing.xs * 2,
    borderRadius: (getAvatarSize('large') - spacing.xs * 2) / 2,
    backgroundColor: 'rgba(24, 24, 28, 1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImageTag: {
    width: getAvatarSize('large') - spacing.xs * 2,
    height: getAvatarSize('large') - spacing.xs * 2,
    borderRadius: (getAvatarSize('large') - spacing.xs * 2) / 2,
    resizeMode: 'cover'
  },
  cameraBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    backgroundColor: '#cfe0ff',
    borderRadius: 12,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savingText: {
    marginTop: 8,
    fontSize: 12,
    color: '#9aa5b1'
  },
  username: {
    fontSize: fontSize.xxl,
    fontWeight: '700',
    color: '#e6e9ef',
  },
  subtitle: {
    marginTop: spacing.xs,
    fontSize: fontSize.sm,
    color: '#9aa5b1',
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  sectionTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: '#e6e9ef',
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  rowIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  infoContent: {
    flex: 1,
    marginLeft: 12,
  },
  inputWrap: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    paddingVertical: 1,
    paddingHorizontal: 12,
  },
  input: {
    color: '#e6e9ef',
    fontSize: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 12,
  },
  actionBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  cancelBtn: {
    borderColor: 'rgba(255,255,255,0.12)'
  },
  saveBtn: {
    backgroundColor: '#4B6BFB',
    borderColor: 'rgba(255,255,255,0.0)'
  },
  actionBtnText: {
    color: '#e6e9ef',
    fontWeight: '700'
  },
  editProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    left: 273,
    color: '#e6e9ef',
    top: -136,
    marginTop: -18,
  },
  editProfileText: {
    color: '#e6e9ef',
    marginLeft: 8,
    fontWeight: '700'
  },
  infoContentRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginLeft: 12,
    
  },
  infoLabel: {
    fontSize: 12,
    color: '#9aa5b1',
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 14,
    color: '#e6e9ef',
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  settingText: {
    flex: 1,
    fontSize: 14,
    color: '#e6e9ef',
    marginLeft: 12,
  },
  logoutSection: {
    marginTop: 'auto',
    paddingBottom: 20,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF3B30',
    borderRadius: 24,
    paddingVertical: 10,
    paddingHorizontal: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
    alignSelf: 'center',
    width: '78%',
  },
  logoutText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    marginLeft: 8,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4B6BFB',
    borderRadius: 12,
    paddingVertical: 12,
    marginHorizontal: 4,
    marginBottom: 16,
  },
  shareButtonText: {
    color: '#fff',
    fontWeight: '700',
    marginLeft: 8,
  },
  chip: {
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    borderColor: 'rgba(59, 130, 246, 0.35)',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  chipText: {
    color: '#cfe0ff',
    fontSize: 12,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#001229',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 16,
  },
  modalTitle: {
    left: 95,
    fontSize: 18,
    fontWeight: '700',
    color: '#E6E9EF',
    marginBottom: 8,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 8,
  },
  modalButton: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  modalPrimary: {
    backgroundColor: '#4B6BFB',
    borderColor: 'rgba(255,255,255,0.0)'
  },
  modalButtonText: {
    color: '#E6E9EF',
    fontWeight: '600',
  },
});

export default ProfileScreen;
