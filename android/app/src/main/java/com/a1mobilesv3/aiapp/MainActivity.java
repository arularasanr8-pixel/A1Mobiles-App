package com.a1mobilesv3.aiapp;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int REQUEST_AUDIO_PERMISSION_CODE = 1042;
    private PermissionRequest pendingWebViewPermissionRequest = null;

    private volatile String downloadState = "idle";
    private volatile int downloadPercentage = 0;
    private volatile long downloadedBytes = 0;
    private volatile long totalBytes = 0;
    private volatile String lastUpdaterError = "";
    private volatile boolean isDownloading = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        installCrashLogger();
        super.onCreate(savedInstanceState);

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);

            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setMediaPlaybackRequiresUserGesture(false);

            webView.addJavascriptInterface(new AndroidAppBridge(), "AndroidAppUpdater");

            webView.setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        boolean needsAudio = false;
                        for (String res : request.getResources()) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                                needsAudio = true;
                                break;
                            }
                        }

                        if (needsAudio) {
                            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                                    == PackageManager.PERMISSION_GRANTED) {
                                request.grant(request.getResources());
                            } else {
                                pendingWebViewPermissionRequest = request;
                                ActivityCompat.requestPermissions(
                                        MainActivity.this,
                                        new String[]{Manifest.permission.RECORD_AUDIO},
                                        REQUEST_AUDIO_PERMISSION_CODE
                                );
                            }
                        } else {
                            super.onPermissionRequest(request);
                        }
                    });
                }
            });
        }
    }

    private void installCrashLogger() {
        final Thread.UncaughtExceptionHandler defaultHandler = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, throwable) -> {
            try {
                StringWriter sw = new StringWriter();
                throwable.printStackTrace(new PrintWriter(sw));
                File logFile = new File(getFilesDir(), "last_crash.txt");
                try (FileOutputStream fos = new FileOutputStream(logFile, false)) {
                    fos.write(sw.toString().getBytes(StandardCharsets.UTF_8));
                }
            } catch (Exception ignored) {}
            if (defaultHandler != null) {
                defaultHandler.uncaughtException(thread, throwable);
            }
        });
    }

    private File getUpdateApkFile() {
        File updatesDir = new File(getCacheDir(), "updates");
        if (!updatesDir.exists()) {
            updatesDir.mkdirs();
        }
        return new File(updatesDir, "a1mobiles-update.apk");
    }

    private boolean isValidApkFile(File file) {
        if (file == null || !file.exists() || file.length() < 100 * 1024) {
            return false;
        }
        byte[] header = new byte[4];
        try (FileInputStream fis = new FileInputStream(file)) {
            int read = fis.read(header);
            return read == 4 && header[0] == 0x50 && header[1] == 0x4B && header[2] == 0x03 && header[3] == 0x04;
        } catch (Exception e) {
            return false;
        }
    }

    private void dispatchJsEvent(final String eventName, final JSONObject detail) {
        runOnUiThread(() -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                String js = "window.dispatchEvent(new CustomEvent("
                        + JSONObject.quote(eventName)
                        + ", { detail: "
                        + (detail != null ? detail.toString() : "{}")
                        + " }));";
                getBridge().getWebView().evaluateJavascript(js, null);
            }
        });
    }

    public class AndroidAppBridge {
        @JavascriptInterface
        public boolean hasNativeFirebase() {
            try {
                int resId = getResources().getIdentifier("google_app_id", "string", getPackageName());
                return resId != 0 && !getString(resId).isEmpty();
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public int getInstalledVersionCode() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                return (int) PackageInfoCompat.getLongVersionCode(info);
            } catch (Exception e) {
                return 109;
            }
        }

        @JavascriptInterface
        public String getInstalledVersionName() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                return info.versionName != null ? info.versionName : "1.2.1";
            } catch (Exception e) {
                return "1.2.1";
            }
        }

        @JavascriptInterface
        public int getAndroidSdkInt() {
            return Build.VERSION.SDK_INT;
        }

        @JavascriptInterface
        public String getLastError() {
            return lastUpdaterError != null ? lastUpdaterError : "";
        }

        @JavascriptInterface
        public String getDownloadProgressJson() {
            try {
                JSONObject obj = new JSONObject();
                obj.put("state", downloadState);
                obj.put("percentage", downloadPercentage);
                obj.put("bytesDownloaded", downloadedBytes);
                obj.put("totalBytes", totalBytes);
                return obj.toString();
            } catch (Exception e) {
                return "{\"state\":\"idle\",\"percentage\":0}";
            }
        }

        @JavascriptInterface
        public boolean hasDownloadedApk() {
            return isValidApkFile(getUpdateApkFile());
        }

        @JavascriptInterface
        public void clearCachedApk() {
            try {
                File apk = getUpdateApkFile();
                if (apk.exists()) {
                    apk.delete();
                }
            } catch (Exception ignored) {}
            downloadState = "idle";
            downloadPercentage = 0;
            downloadedBytes = 0;
            totalBytes = 0;
            lastUpdaterError = "";
        }

        @JavascriptInterface
        public boolean canRequestPackageInstalls() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                return getPackageManager().canRequestPackageInstalls();
            }
            return true;
        }

        @JavascriptInterface
        public void openInstallPermissionSettings() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        Intent intent = new Intent(
                                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + getPackageName())
                        );
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    }
                } catch (Exception e) {
                    lastUpdaterError = e.getMessage() != null ? e.getMessage() : "Failed to open install permission settings";
                }
            });
        }

        @JavascriptInterface
        public boolean installDownloadedApk() {
            try {
                File apkFile = getUpdateApkFile();
                if (!isValidApkFile(apkFile)) {
                    lastUpdaterError = "Downloaded APK file is missing or invalid.";
                    return false;
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
                    lastUpdaterError = "Install unknown apps permission is required.";
                    return false;
                }

                Uri apkUri = FileProvider.getUriForFile(
                        MainActivity.this,
                        getPackageName() + ".fileprovider",
                        apkFile
                );
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            } catch (Exception e) {
                lastUpdaterError = e.getMessage() != null ? e.getMessage() : "Unable to launch package installer.";
                return false;
            }
        }

        @JavascriptInterface
        public void startDownload(final String apkUrl, final String expectedSha256) {
            if (isDownloading) {
                return;
            }
            if (apkUrl == null || !apkUrl.trim().toLowerCase(Locale.US).startsWith("https://")) {
                lastUpdaterError = "APK download URL must use HTTPS.";
                try {
                    JSONObject err = new JSONObject();
                    err.put("error", lastUpdaterError);
                    dispatchJsEvent("a1_apk_download_error", err);
                } catch (Exception ignored) {}
                return;
            }

            isDownloading = true;
            downloadState = "downloading";
            downloadPercentage = 0;
            downloadedBytes = 0;
            totalBytes = 0;
            lastUpdaterError = "";

            new Thread(() -> {
                HttpURLConnection conn = null;
                File targetFile = getUpdateApkFile();
                File tempFile = new File(targetFile.getParentFile(), "a1mobiles-update.tmp");
                try {
                    if (tempFile.exists()) {
                        tempFile.delete();
                    }

                    String currentUrl = apkUrl.trim();
                    for (int redirects = 0; redirects < 5; redirects++) {
                        URL url = new URL(currentUrl);
                        conn = (HttpURLConnection) url.openConnection();
                        conn.setInstanceFollowRedirects(false);
                        conn.setConnectTimeout(20000);
                        conn.setReadTimeout(30000);
                        conn.setRequestProperty("User-Agent", "A1MobilesERP-Android");
                        int code = conn.getResponseCode();
                        if (code == HttpURLConnection.HTTP_MOVED_PERM
                                || code == HttpURLConnection.HTTP_MOVED_TEMP
                                || code == 307 || code == 308) {
                            String location = conn.getHeaderField("Location");
                            conn.disconnect();
                            if (location == null || !location.toLowerCase(Locale.US).startsWith("https://")) {
                                throw new Exception("Insecure or invalid redirect URL during APK download.");
                            }
                            currentUrl = location;
                            continue;
                        }
                        break;
                    }

                    if (conn == null) {
                        throw new Exception("Could not open HTTPS connection.");
                    }
                    int status = conn.getResponseCode();
                    if (status < 200 || status >= 300) {
                        throw new Exception("Update server returned HTTP " + status);
                    }

                    long contentLength = conn.getContentLengthLong();
                    totalBytes = Math.max(0L, contentLength);
                    MessageDigest sha256 = MessageDigest.getInstance("SHA-256");

                    try (InputStream in = new BufferedInputStream(conn.getInputStream());
                         FileOutputStream out = new FileOutputStream(tempFile)) {
                        byte[] buffer = new byte[16384];
                        int bytesRead;
                        long received = 0;
                        long lastNotifyTime = 0;

                        while ((bytesRead = in.read(buffer)) != -1) {
                            out.write(buffer, 0, bytesRead);
                            sha256.update(buffer, 0, bytesRead);
                            received += bytesRead;
                            downloadedBytes = received;

                            int pct = totalBytes > 0
                                    ? (int) Math.min(99L, (received * 100L) / totalBytes)
                                    : 0;
                            downloadPercentage = pct;

                            long now = System.currentTimeMillis();
                            if (now - lastNotifyTime >= 200) {
                                lastNotifyTime = now;
                                JSONObject prog = new JSONObject();
                                prog.put("percentage", pct);
                                prog.put("bytesDownloaded", received);
                                prog.put("totalBytes", totalBytes);
                                dispatchJsEvent("a1_apk_download_progress", prog);
                            }
                        }
                        out.flush();
                    }

                    downloadState = "verifying";
                    JSONObject verifyingDetail = new JSONObject();
                    verifyingDetail.put("state", "verifying");
                    verifyingDetail.put("message", "Verifying downloaded APK package...");
                    dispatchJsEvent("a1_apk_download_state", verifyingDetail);

                    if (!isValidApkFile(tempFile)) {
                        throw new Exception("Downloaded file is not a valid Android APK package.");
                    }

                    if (expectedSha256 != null && !expectedSha256.trim().isEmpty() && !"null".equalsIgnoreCase(expectedSha256.trim())) {
                        byte[] digest = sha256.digest();
                        StringBuilder hex = new StringBuilder();
                        for (byte b : digest) {
                            hex.append(String.format(Locale.US, "%02x", b));
                        }
                        if (!hex.toString().equalsIgnoreCase(expectedSha256.trim())) {
                            throw new Exception("APK SHA-256 checksum verification failed.");
                        }
                    }

                    if (targetFile.exists()) {
                        targetFile.delete();
                    }
                    if (!tempFile.renameTo(targetFile)) {
                        throw new Exception("Failed to finalize downloaded APK file.");
                    }

                    downloadState = "completed";
                    downloadPercentage = 100;
                    JSONObject done = new JSONObject();
                    done.put("sizeBytes", targetFile.length());
                    dispatchJsEvent("a1_apk_download_complete", done);
                } catch (Exception e) {
                    if (tempFile.exists()) {
                        tempFile.delete();
                    }
                    downloadState = "error";
                    lastUpdaterError = e.getMessage() != null ? e.getMessage() : "Download failed.";
                    try {
                        JSONObject err = new JSONObject();
                        err.put("error", lastUpdaterError);
                        dispatchJsEvent("a1_apk_download_error", err);
                    } catch (Exception ignored) {}
                } finally {
                    isDownloading = false;
                    if (conn != null) {
                        conn.disconnect();
                    }
                }
            }).start();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_AUDIO_PERMISSION_CODE && pendingWebViewPermissionRequest != null) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                pendingWebViewPermissionRequest.grant(pendingWebViewPermissionRequest.getResources());
            } else {
                pendingWebViewPermissionRequest.deny();
            }
            pendingWebViewPermissionRequest = null;
        }
    }
}
