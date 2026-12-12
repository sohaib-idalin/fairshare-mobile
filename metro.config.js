// https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// rem is 16px, as on the web app, so its sizes carry over.
module.exports = withNativeWind(config, { input: './src/global.css', inlineRem: 16 });
