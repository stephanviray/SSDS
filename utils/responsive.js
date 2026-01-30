import { Dimensions, PixelRatio } from 'react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Base dimensions (iPhone 12/13/14 - 390x844)
const BASE_WIDTH = 375;
const BASE_HEIGHT = 812;

// Responsive scaling factors
export const scale = (size) => {
  const scaleWidth = SCREEN_WIDTH / BASE_WIDTH;
  const scaleHeight = SCREEN_HEIGHT / BASE_HEIGHT;
  const scaleFactor = Math.min(scaleWidth, scaleHeight);
  return Math.ceil(PixelRatio.roundToNearestPixel(size * scaleFactor));
};

// Font scaling with limits
export const scaleFont = (size) => {
  const scaleWidth = SCREEN_WIDTH / BASE_WIDTH;
  const scaleHeight = SCREEN_HEIGHT / BASE_HEIGHT;
  const scaleFactor = Math.min(scaleWidth, scaleHeight);
  const scaledSize = size * scaleFactor;
  
  // Limit scaling between 0.8 and 1.3
  return Math.max(0.8, Math.min(1.3, scaledSize / size)) * size;
};

// Width percentage
export const wp = (percentage) => {
  return (SCREEN_WIDTH * percentage) / 100;
};

// Height percentage
export const hp = (percentage) => {
  return (SCREEN_HEIGHT * percentage) / 100;
};

// Screen dimensions
export const screenWidth = SCREEN_WIDTH;
export const screenHeight = SCREEN_HEIGHT;
export const height = SCREEN_HEIGHT; // For backward compatibility

// Responsive breakpoints
export const isSmallScreen = SCREEN_WIDTH < 375;
export const isMediumScreen = SCREEN_WIDTH >= 375 && SCREEN_WIDTH < 414;
export const isLargeScreen = SCREEN_WIDTH >= 414;
export const isTablet = SCREEN_WIDTH >= 768;

// Responsive padding/margin
export const getResponsivePadding = (basePadding) => {
  if (isSmallScreen) return basePadding * 0.8;
  if (isLargeScreen) return basePadding * 1.2;
  return basePadding;
};

// Responsive font sizes
export const getResponsiveFontSize = (baseSize) => {
  if (isSmallScreen) return Math.max(12, baseSize * 0.9);
  if (isLargeScreen) return baseSize * 1.1;
  return baseSize;
};

// Touch target size (minimum 44px for accessibility)
export const getTouchTargetSize = (baseSize = 44) => {
  return Math.max(44, scale(baseSize));
};

// Card dimensions
export const getCardWidth = () => {
  return wp(85); // 85% of screen width
};

export const getCardHeight = () => {
  return hp(50); // 50% of screen height
};

// Navigation dimensions
export const getNavItemWidth = () => {
  return wp(25); // 25% for 4 items
};

export const getNavHeight = () => {
  return scale(65);
};

// Header dimensions
export const getHeaderHeight = () => {
  return scale(80);
};

// Avatar sizes
export const getAvatarSize = (size = 'medium') => {
  const sizes = {
    small: scale(32),
    medium: scale(48),
    large: scale(104),
    xlarge: scale(120)
  };
  return sizes[size] || sizes.medium;
};

// Button dimensions
export const getButtonHeight = () => {
  return scale(55);
};

export const getButtonPadding = () => {
  return {
    horizontal: scale(16),
    vertical: scale(12)
  };
};

// Input dimensions
export const getInputHeight = () => {
  return scale(55);
};

export const getInputPadding = () => {
  return {
    horizontal: scale(18),
    vertical: scale(12)
  };
};

// Spacing system
export const spacing = {
  xs: scale(4),
  sm: scale(8),
  md: scale(12),
  lg: scale(16),
  xl: scale(20),
  xxl: scale(24),
  xxxl: scale(32)
};

// Border radius
export const borderRadius = {
  sm: scale(4),
  md: scale(8),
  lg: scale(12),
  xl: scale(16),
  xxl: scale(24),
  round: scale(50)
};

// Font sizes
export const fontSize = {
  xs: scaleFont(10),
  sm: scaleFont(12),
  md: scaleFont(14),
  lg: scaleFont(16),
  xl: scaleFont(18),
  xxl: scaleFont(20),
  xxxl: scaleFont(24),
  huge: scaleFont(28)
};

// Icon sizes
export const iconSize = {
  xs: scale(12),
  sm: scale(16),
  md: scale(20),
  lg: scale(24),
  xl: scale(32),
  xxl: scale(48)
};
