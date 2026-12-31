// Adds to app.json. Kept separate because Expo writes your project id into app.json.
module.exports = ({ config }) => ({
  ...config,
  version: '0.2.0',
  android: { ...config.android, versionCode: 2, adaptiveIcon: { ...config.android.adaptiveIcon, backgroundColor: '#2443d8' } },
  plugins: config.plugins.map((p) => (Array.isArray(p) && p[0] === 'expo-build-properties'
    // Real phones only. Leaving out the emulator versions makes the APK smaller.
    ? [p[0], { ...p[1], android: { ...p[1].android, buildArchs: ['arm64-v8a', 'armeabi-v7a'] } }] : p)),
});
