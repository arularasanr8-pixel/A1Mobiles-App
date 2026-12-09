import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { AuthProvider } from './context/AuthContext.tsx';
import { RealtimeDataProvider } from './context/RealtimeDataContext.tsx';
import { patchGetComputedStyle } from './lib/colorSanitizer.ts';
import { installAndroidWebViewDownloadBridge } from './lib/androidWebViewDownloadBridge.ts';
import { initAppFontScale } from './utils/fontScale.ts';

// Apply global computed style patches to solve html2canvas modern color function crashes once and for all
patchGetComputedStyle(window);

// Install Android WebView native download bridge for PDF, Excel, CSV and image Blob/Base64 downloads
installAndroidWebViewDownloadBridge(window);

// Apply persisted app-wide font scale across all pages on startup
initAppFontScale();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <RealtimeDataProvider>
        <App />
      </RealtimeDataProvider>
    </AuthProvider>
  </StrictMode>,
);
