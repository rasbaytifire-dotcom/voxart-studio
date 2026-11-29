package com.voxart.studio;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends AppCompatActivity {

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private static final int FILE_CHOOSER_RESULT_CODE = 1001;
    private static final int PERMISSION_REQUEST_CODE = 2001;

    private static final String APP_URL = "https://ais-pre-i3grmt5zrq7cmfq7wtekw6-386454114574.europe-west2.run.app";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(0xFF181825);
        window.setNavigationBarColor(0xFF11111B);

        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.webview);
        setupWebView();
        checkAndRequestPermissions();

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(APP_URL);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void setupWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.addJavascriptInterface(new BlobDownloadInterface(this), "AndroidBlobDownloader");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith("https://") || url.startsWith("http://")) {
                    return false;
                }
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    startActivity(intent);
                    return true;
                } catch (Exception e) {
                    return false;
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> request.grant(request.getResources()));
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

                Intent intent = fileChooserParams.createIntent();
                try {
                    startActivityForResult(intent, FILE_CHOOSER_RESULT_CODE);
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    return false;
                }
                return true;
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
                String resolvedMime = cleanBaseMime(mimetype);
                String pendingName = BlobDownloadInterface.consumePendingFileName();
                String guessedName = pendingName != null && !pendingName.isEmpty()
                        ? pendingName
                        : ensureNonBinFileName(URLUtil.guessFileName(url, contentDisposition, resolvedMime), resolvedMime);

                if (url.startsWith("blob:") || url.startsWith("data:")) {
                    String safeName = guessedName.replace("'", "").replace("\"", "");
                    String safeMime = resolvedMime.replace("'", "").replace("\"", "");
                    if (url.startsWith("data:")) {
                        BlobDownloadInterface.saveDataUrlStatic(MainActivity.this, url, safeName, safeMime);
                        return;
                    }
                    String js = "(function(){" +
                            "fetch('" + url + "').then(function(r){return r.blob();}).then(function(b){" +
                            "var rd=new FileReader();rd.onloadend=function(){" +
                            "if(window.AndroidBlobDownloader){AndroidBlobDownloader.saveBase64(rd.result,'" + safeName + "','" + safeMime + "');}" +
                            "};rd.readAsDataURL(b);});})();";
                    webView.evaluateJavascript(js, null);
                } else {
                    try {
                        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                        if (!"application/octet-stream".equals(resolvedMime)) {
                            req.setMimeType(resolvedMime);
                        }
                        req.addRequestHeader("User-Agent", userAgent);
                        String cookies = CookieManager.getInstance().getCookie(url);
                        if (cookies != null && !cookies.isEmpty()) {
                            req.addRequestHeader("Cookie", cookies);
                        }
                        req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                        req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "VoxArt/" + guessedName);
                        DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                        if (dm != null) {
                            dm.enqueue(req);
                            Toast.makeText(MainActivity.this, "Téléchargement démarré : " + guessedName, Toast.LENGTH_SHORT).show();
                        }
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "Erreur de téléchargement", Toast.LENGTH_SHORT).show();
                    }
                }
            }
        });
    }

    private static String cleanBaseMime(String mimeType) {
        if (mimeType == null || mimeType.trim().isEmpty()) {
            return "application/octet-stream";
        }
        int semi = mimeType.indexOf(';');
        String base = (semi >= 0 ? mimeType.substring(0, semi) : mimeType).trim().toLowerCase();
        return base.isEmpty() ? "application/octet-stream" : base;
    }

    private static String extensionFromMime(String mimeType) {
        String base = cleanBaseMime(mimeType);
        if ("audio/mpeg".equals(base) || "audio/mp3".equals(base)) return ".mp3";
        if ("audio/mp4".equals(base) || "audio/aac".equals(base) || "audio/x-m4a".equals(base)) return ".m4a";
        if ("audio/wav".equals(base) || "audio/x-wav".equals(base) || "audio/wave".equals(base)) return ".wav";
        if ("audio/ogg".equals(base)) return ".ogg";
        if ("video/mp4".equals(base)) return ".mp4";
        if ("video/webm".equals(base)) return ".webm";
        if ("application/zip".equals(base)) return ".zip";
        if ("application/json".equals(base)) return ".json";
        if ("application/x-subrip".equals(base)) return ".srt";
        if ("text/vtt".equals(base)) return ".vtt";
        if ("text/plain".equals(base)) return ".txt";
        if ("image/png".equals(base)) return ".png";
        if ("image/jpeg".equals(base)) return ".jpg";
        return "";
    }

    private static String mimeFromExtension(String fileName, String fallbackMime) {
        String lower = fileName != null ? fileName.toLowerCase() : "";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".m4a")) return "audio/mp4";
        if (lower.endsWith(".wav")) return "audio/wav";
        if (lower.endsWith(".ogg")) return "audio/ogg";
        if (lower.endsWith(".mp4")) return "video/mp4";
        if (lower.endsWith(".webm")) return "video/webm";
        if (lower.endsWith(".zip")) return "application/zip";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".srt")) return "application/x-subrip";
        if (lower.endsWith(".vtt")) return "text/vtt";
        if (lower.endsWith(".txt")) return "text/plain";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        return cleanBaseMime(fallbackMime);
    }

    private static String ensureNonBinFileName(String rawName, String mimeType) {
        String safe = (rawName == null ? "" : rawName).replaceAll("[\\\\/:*?\"<>|\\r\\n]+", "_").trim();
        if (safe.isEmpty() || "downloadfile.bin".equalsIgnoreCase(safe) || safe.toLowerCase().endsWith(".bin")) {
            String ext = extensionFromMime(mimeType);
            if (ext.isEmpty()) ext = ".mp3";
            String base = safe.replaceFirst("(?i)\\.bin$", "").trim();
            if (base.isEmpty() || "downloadfile".equalsIgnoreCase(base)) {
                base = "VoxArt_" + System.currentTimeMillis();
            }
            return base + ext;
        }
        return safe;
    }

    public static class BlobDownloadInterface {
        private final Context context;
        private static String pendingFileName = null;
        private static long pendingTimestamp = 0L;
        private final java.util.Map<String, File> activeChunks = new java.util.concurrent.ConcurrentHashMap<>();
        private final java.util.Map<String, String> activeNames = new java.util.concurrent.ConcurrentHashMap<>();
        private final java.util.Map<String, String> activeMimes = new java.util.concurrent.ConcurrentHashMap<>();

        BlobDownloadInterface(Context context) {
            this.context = context;
        }

        static String consumePendingFileName() {
            if (pendingFileName != null && (System.currentTimeMillis() - pendingTimestamp) < 15000L) {
                String res = pendingFileName;
                pendingFileName = null;
                return res;
            }
            return null;
        }

        @JavascriptInterface
        public void setPendingDownloadInfo(String fileName, String mimeType) {
            pendingFileName = ensureNonBinFileName(fileName, mimeType);
            pendingTimestamp = System.currentTimeMillis();
        }

        static void saveDataUrlStatic(Context context, String dataUrl, String fileName, String mimeType) {
            new BlobDownloadInterface(context).saveBase64(dataUrl, fileName, mimeType);
        }

        private void writeBytesToDownloads(byte[] bytes, String fileName, String mimeType) throws Exception {
            String cleanMime = mimeFromExtension(fileName, mimeType);
            String finalName = ensureNonBinFileName(fileName, cleanMime);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, finalName);
                values.put(MediaStore.Downloads.MIME_TYPE, cleanMime);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/VoxArt");
                Uri uri = context.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri != null) {
                    try (OutputStream os = context.getContentResolver().openOutputStream(uri)) {
                        if (os != null) {
                            os.write(bytes);
                        }
                    }
                }
            } else {
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "VoxArt");
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                File outFile = new File(dir, finalName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                }
                MediaScannerConnection.scanFile(context, new String[]{ outFile.getAbsolutePath() }, new String[]{ cleanMime }, null);
            }

            ((Activity) context).runOnUiThread(() ->
                    Toast.makeText(context, "Enregistré dans Téléchargements/VoxArt : " + finalName, Toast.LENGTH_LONG).show()
            );
        }

        @JavascriptInterface
        public void saveBase64(String base64Data, String fileName, String mimeType) {
            try {
                String cleanBase64 = base64Data;
                int commaIdx = base64Data.indexOf(",");
                if (commaIdx >= 0) {
                    cleanBase64 = base64Data.substring(commaIdx + 1);
                }
                byte[] bytes = Base64.decode(cleanBase64, Base64.DEFAULT);
                writeBytesToDownloads(bytes, fileName, mimeType);
            } catch (Exception e) {
                ((Activity) context).runOnUiThread(() ->
                        Toast.makeText(context, "Impossible d'enregistrer le fichier", Toast.LENGTH_SHORT).show()
                );
            }
        }

        @JavascriptInterface
        public boolean beginChunkedSave(String transferId, String fileName, String mimeType) {
            try {
                String cleanMime = mimeFromExtension(fileName, mimeType);
                String finalName = ensureNonBinFileName(fileName, cleanMime);
                File tmp = new File(context.getCacheDir(), "dl_" + transferId.replaceAll("[^a-zA-Z0-9_-]", "_") + ".tmp");
                if (tmp.exists()) {
                    tmp.delete();
                }
                activeChunks.put(transferId, tmp);
                activeNames.put(transferId, finalName);
                activeMimes.put(transferId, cleanMime);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean appendChunkedSave(String transferId, String base64Chunk) {
            File tmp = activeChunks.get(transferId);
            if (tmp == null) return false;
            try {
                byte[] chunkBytes = Base64.decode(base64Chunk, Base64.DEFAULT);
                try (FileOutputStream fos = new FileOutputStream(tmp, true)) {
                    fos.write(chunkBytes);
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean finishChunkedSave(String transferId) {
            File tmp = activeChunks.remove(transferId);
            String finalName = activeNames.remove(transferId);
            String cleanMime = activeMimes.remove(transferId);
            if (tmp == null || !tmp.exists()) return false;
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, finalName != null ? finalName : "VoxArt_Export.mp4");
                    values.put(MediaStore.Downloads.MIME_TYPE, cleanMime != null ? cleanMime : "application/octet-stream");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/VoxArt");
                    Uri uri = context.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream os = context.getContentResolver().openOutputStream(uri);
                             java.io.FileInputStream fis = new java.io.FileInputStream(tmp)) {
                            byte[] buf = new byte[65536];
                            int read;
                            while ((read = fis.read(buf)) != -1) {
                                if (os != null) os.write(buf, 0, read);
                            }
                        }
                    }
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "VoxArt");
                    if (!dir.exists()) dir.mkdirs();
                    File outFile = new File(dir, finalName != null ? finalName : "VoxArt_Export.mp4");
                    try (FileOutputStream fos = new FileOutputStream(outFile);
                         java.io.FileInputStream fis = new java.io.FileInputStream(tmp)) {
                        byte[] buf = new byte[65536];
                        int read;
                        while ((read = fis.read(buf)) != -1) {
                            fos.write(buf, 0, read);
                        }
                    }
                    MediaScannerConnection.scanFile(
                            context,
                            new String[]{ outFile.getAbsolutePath() },
                            new String[]{ cleanMime != null ? cleanMime : "application/octet-stream" },
                            null
                    );
                }
                tmp.delete();
                final String shownName = finalName != null ? finalName : "fichier";
                ((Activity) context).runOnUiThread(() ->
                        Toast.makeText(context, "Enregistré dans Téléchargements/VoxArt : " + shownName, Toast.LENGTH_LONG).show()
                );
                return true;
            } catch (Exception e) {
                tmp.delete();
                ((Activity) context).runOnUiThread(() ->
                        Toast.makeText(context, "Erreur d'enregistrement vidéo", Toast.LENGTH_SHORT).show()
                );
                return false;
            }
        }
    }

    private void checkAndRequestPermissions() {
        String[] permissions = {
                Manifest.permission.RECORD_AUDIO,
                Manifest.permission.MODIFY_AUDIO_SETTINGS
        };

        boolean allGranted = true;
        for (String perm : permissions) {
            if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
                allGranted = false;
                break;
            }
        }

        if (!allGranted) {
            ActivityCompat.requestPermissions(this, permissions, PERMISSION_REQUEST_CODE);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_RESULT_CODE) {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                String dataString = data.getDataString();
                if (dataString != null) {
                    results = new Uri[]{Uri.parse(dataString)};
                } else if (data.getClipData() != null) {
                    final int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }
}
