// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// expo-sqlite runs as WebAssembly on the web build.
config.resolver.assetExts.push('wasm');

// SQLite on the web needs a cross-origin isolated page (for SharedArrayBuffer).
// The hosting for the web build needs the same two headers (see vercel.json).
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  middleware(req, res, next);
};

// rem is 16px everywhere, as on the web app, so its sizes carry over.
module.exports = withNativeWind(config, { input: './src/global.css', inlineRem: 16 });
