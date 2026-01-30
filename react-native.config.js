module.exports = {
    dependencies: {
      'react-native-worklets': { platforms: { android: null } },
      '@react-native-firebase/app': {
        platforms: {
          android: {
            sourceDir: '../node_modules/@react-native-firebase/app/android',
            packageImportPath: 'import io.invertase.firebase.app.ReactNativeFirebaseAppPackage;',
          },
        },
      },
      '@react-native-firebase/messaging': {
        platforms: {
          android: {
            sourceDir: '../node_modules/@react-native-firebase/messaging/android',
            packageImportPath: 'import io.invertase.firebase.messaging.ReactNativeFirebaseMessagingPackage;',
          },
        },
      },
    },
  };