/**
 * Android WebView Native Download Bridge Interceptor
 *
 * Bridges JavaScript-generated Blob URLs (`jsPDF.save()`, `XLSX.writeFile()`, CSV/JSON exports)
 * and Base64 Data URLs (`canvas.toDataURL()`) to the native Android `@JavascriptInterface`
 * (`window.AndroidDownloader` / `window.Android`) when running inside the Android APK WebView,
 * while leaving standard browser downloads untouched.
 */

interface AndroidNativeDownloaderBridge {
  saveBase64File?: (base64Data: string, fileName?: string, mimeType?: string) => void;
  onBlobDownloadFailed?: (fileName?: string, errorMsg?: string) => void;
  openDownloadedFile?: (uriString: string, mimeType?: string) => void;
  isNativeDownloadSupported?: () => boolean;
}

declare global {
  interface Window {
    AndroidDownloader?: AndroidNativeDownloaderBridge;
    Android?: AndroidNativeDownloaderBridge;
    __a1NativeBlobBridgeInstalled?: boolean;
    __a1BlobRegistry?: Map<string, Blob>;
    __a1HandledBlobUrls?: Set<string>;
    __a1ConvertBlobToBase64?: (
      blobUrl: string,
      fallbackFileName?: string,
      fallbackMime?: string
    ) => void;
  }
}

function getNativeDownloader(win: Window): AndroidNativeDownloaderBridge | null {
  if (win.AndroidDownloader && typeof win.AndroidDownloader.saveBase64File === 'function') {
    return win.AndroidDownloader;
  }
  if (win.Android && typeof win.Android.saveBase64File === 'function') {
    return win.Android;
  }
  return null;
}

function inferMimeTypeFromFileName(fileName: string, fallbackMime?: string): string {
  const lower = (fileName || '').toLowerCase().trim();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.apk')) return 'application/vnd.android.package-archive';
  if (fallbackMime && fallbackMime !== 'application/octet-stream') {
    return fallbackMime;
  }
  return 'application/pdf';
}

export function installAndroidWebViewDownloadBridge(win: Window = window): void {
  if (typeof win === 'undefined' || win.__a1NativeBlobBridgeInstalled) {
    return;
  }
  win.__a1NativeBlobBridgeInstalled = true;

  const blobRegistry = win.__a1BlobRegistry || new Map<string, Blob>();
  const handledBlobUrls = win.__a1HandledBlobUrls || new Set<string>();
  win.__a1BlobRegistry = blobRegistry;
  win.__a1HandledBlobUrls = handledBlobUrls;

  // 1. Patch URL.createObjectURL & URL.revokeObjectURL so Blobs created by jsPDF, SheetJS (XLSX),
  //    or CSV/JSON export functions remain accessible even if URL.revokeObjectURL is called synchronously.
  const origCreateObjectURL = URL.createObjectURL?.bind(URL);
  const origRevokeObjectURL = URL.revokeObjectURL?.bind(URL);

  if (origCreateObjectURL && !(URL as any).__a1Patched) {
    (URL as any).__a1Patched = true;

    URL.createObjectURL = function (obj: Blob | MediaSource): string {
      const url = origCreateObjectURL(obj);
      try {
        if (obj instanceof Blob) {
          blobRegistry.set(url, obj);
          setTimeout(() => {
            blobRegistry.delete(url);
          }, 60000);
        }
      } catch {
        // ignore
      }
      return url;
    };

    if (origRevokeObjectURL) {
      URL.revokeObjectURL = function (url: string): void {
        if (getNativeDownloader(win)) {
          // Delay revocation in Android WebView so async native reader can always access the Blob URL
          setTimeout(() => {
            try {
              origRevokeObjectURL(url);
            } catch {
              // ignore
            }
          }, 30000);
        } else {
          origRevokeObjectURL(url);
        }
      };
    }
  }

  // 2. Helper to convert a Blob or blob: URL into a Base64 Data URL and send to native Android
  const convertBlobToBase64AndSave = (
    blobUrl: string,
    fallbackFileName?: string,
    fallbackMime?: string
  ) => {
    const nativeBridge = getNativeDownloader(win);
    if (!nativeBridge || !nativeBridge.saveBase64File) return;

    if (handledBlobUrls.has(blobUrl)) {
      return;
    }
    handledBlobUrls.add(blobUrl);
    setTimeout(() => {
      handledBlobUrls.delete(blobUrl);
    }, 10000);

    const processBlob = (blob: Blob) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64Data = typeof reader.result === 'string' ? reader.result : '';
        const resolvedName = fallbackFileName || `A1_Mobiles_Export_${Date.now()}.pdf`;
        const resolvedMime = inferMimeTypeFromFileName(
          resolvedName,
          blob.type || fallbackMime
        );
        nativeBridge.saveBase64File?.(base64Data, resolvedName, resolvedMime);
      };
      reader.onerror = () => {
        nativeBridge.onBlobDownloadFailed?.(
          fallbackFileName || 'file',
          'Failed to read Blob via FileReader'
        );
      };
      reader.readAsDataURL(blob);
    };

    const cachedBlob = blobRegistry.get(blobUrl);
    if (cachedBlob) {
      processBlob(cachedBlob);
      return;
    }

    fetch(blobUrl)
      .then((res) => res.blob())
      .then(processBlob)
      .catch((err) => {
        nativeBridge.onBlobDownloadFailed?.(
          fallbackFileName || 'file',
          err instanceof Error ? err.message : String(err)
        );
      });
  };

  win.__a1ConvertBlobToBase64 = convertBlobToBase64AndSave;

  // 3. Intercept programmatic anchor `.click()` calls (used by jsPDF.save, XLSX.writeFile, CSV & PNG exports)
  //    ONLY when running inside the Android APK WebView (`getNativeDownloader(win) !== null`).
  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    const nativeBridge = getNativeDownloader(win);
    if (nativeBridge && nativeBridge.saveBase64File) {
      const href = this.getAttribute('href') || this.href || '';
      const downloadAttr =
        this.getAttribute('download') ||
        this.download ||
        '';

      if (href.startsWith('blob:')) {
        const fileName = downloadAttr || `A1_Mobiles_Report_${Date.now()}.pdf`;
        const mimeType = inferMimeTypeFromFileName(fileName);
        convertBlobToBase64AndSave(href, fileName, mimeType);
        return;
      }

      if (href.startsWith('data:')) {
        const fileName = downloadAttr || `A1_Mobiles_Export_${Date.now()}.png`;
        const mimeType = inferMimeTypeFromFileName(fileName);
        nativeBridge.saveBase64File(href, fileName, mimeType);
        return;
      }
    }

    return origAnchorClick.apply(this, arguments as any);
  };

  // 4. Also intercept direct user clicks on `<a download>` elements with `blob:` or `data:` URLs
  win.document?.addEventListener(
    'click',
    (event: MouseEvent) => {
      const nativeBridge = getNativeDownloader(win);
      if (!nativeBridge || !nativeBridge.saveBase64File) return;

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.('a') as HTMLAnchorElement | null;
      if (!anchor) return;

      const href = anchor.getAttribute('href') || anchor.href || '';
      const downloadAttr = anchor.getAttribute('download') || anchor.download || '';

      if (href.startsWith('blob:')) {
        event.preventDefault();
        event.stopPropagation();
        const fileName = downloadAttr || `A1_Mobiles_Report_${Date.now()}.pdf`;
        const mimeType = inferMimeTypeFromFileName(fileName);
        convertBlobToBase64AndSave(href, fileName, mimeType);
      } else if (href.startsWith('data:') && downloadAttr) {
        event.preventDefault();
        event.stopPropagation();
        const mimeType = inferMimeTypeFromFileName(downloadAttr);
        nativeBridge.saveBase64File(href, downloadAttr, mimeType);
      }
    },
    true
  );
}
