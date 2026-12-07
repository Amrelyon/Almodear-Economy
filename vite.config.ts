import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

interface LocalFirebaseConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

function readLocalFirebaseFallback(): LocalFirebaseConfig {
  const localCfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (!fs.existsSync(localCfgPath)) {
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(localCfgPath, 'utf-8')) as LocalFirebaseConfig;
  } catch {
    return {};
  }
}

export default defineConfig(() => {
  const localFb = readLocalFirebaseFallback();
  const basePath = process.env.VITE_BASE_PATH || '/';

  // Use CI / .env secrets first; fall back only to gitignored local config when present
  const fbEnv = {
    apiKey: process.env.VITE_FIREBASE_API_KEY || localFb.apiKey || '',
    authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || localFb.authDomain || '',
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || localFb.projectId || '',
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || localFb.storageBucket || '',
    messagingSenderId:
      process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || localFb.messagingSenderId || '',
    appId: process.env.VITE_FIREBASE_APP_ID || localFb.appId || '',
    firestoreDatabaseId:
      process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
      localFb.firestoreDatabaseId ||
      '(default)',
  };

  return {
    base: basePath,
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    define: {
      'import.meta.env.VITE_FIREBASE_API_KEY': JSON.stringify(fbEnv.apiKey),
      'import.meta.env.VITE_FIREBASE_AUTH_DOMAIN': JSON.stringify(fbEnv.authDomain),
      'import.meta.env.VITE_FIREBASE_PROJECT_ID': JSON.stringify(fbEnv.projectId),
      'import.meta.env.VITE_FIREBASE_STORAGE_BUCKET': JSON.stringify(fbEnv.storageBucket),
      'import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID': JSON.stringify(
        fbEnv.messagingSenderId
      ),
      'import.meta.env.VITE_FIREBASE_APP_ID': JSON.stringify(fbEnv.appId),
      'import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID': JSON.stringify(
        fbEnv.firestoreDatabaseId
      ),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
