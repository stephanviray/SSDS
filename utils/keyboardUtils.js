import { Platform, Keyboard } from 'react-native';

/**
 * Keyboard utility functions for consistent behavior across the app
 */

// Keyboard behavior configuration
export const KEYBOARD_BEHAVIOR = Platform.OS === 'ios' ? 'padding' : 'padding';

// Keyboard vertical offset for different platforms
export const KEYBOARD_VERTICAL_OFFSET = Platform.OS === 'ios' ? 0 : 20;

// Dismiss keyboard function
export const dismissKeyboard = () => {
  Keyboard.dismiss();
};

// Keyboard event listeners for debugging
export const addKeyboardListeners = (onKeyboardShow, onKeyboardHide) => {
  const showSubscription = Keyboard.addListener('keyboardDidShow', onKeyboardShow);
  const hideSubscription = Keyboard.addListener('keyboardDidHide', onKeyboardHide);
  
  return () => {
    showSubscription?.remove();
    hideSubscription?.remove();
  };
};

// Common keyboard avoiding view props
export const getKeyboardAvoidingViewProps = (customOffset = null) => ({
  behavior: KEYBOARD_BEHAVIOR,
  keyboardVerticalOffset: customOffset !== null ? customOffset : KEYBOARD_VERTICAL_OFFSET,
});

// Text input common props for better keyboard handling
export const getTextInputProps = () => ({
  returnKeyType: 'done',
  blurOnSubmit: true,
  ...(Platform.OS === 'android' && {
    underlineColorAndroid: 'transparent',
  }),
});
