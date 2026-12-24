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
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class MainActivity extends AppCompatActivity {

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private static final int FILE_CHOOSER_RESULT_CODE = 1001;
    private static final int PERMISSION_REQUEST_CODE = 2001;

    private static final String APP_URL = "https://ais-pre-i3grmt5zrq7cmfq7wtekw6-386454114574.europe-west2.run.app";
    private static final String ALLOWED_HOST_SUFFIX = ".europe-west2.run.app";

    private volatile boolean trustedOriginActive = true;
    private volatile boolean isImmersiveFullscreen = false;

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

    private boolean isTrustedAppUrl(String url) {
        if (url == null || url.isEmpty()) return false;
        try {
            Uri uri = Uri.parse(url);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (!"https".equalsIgnoreCase(scheme) || host == null) {
                return false;
            }
            String lowerHost = host.toLowerCase();
            return lowerHost.endsWith(ALLOWED_HOST_SUFFIX)
                    || "localhost".equals(lowerHost)
                    || "127.0.0.1".equals(lowerHost);
        } catch (Exception e) {
            return false;
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void setupWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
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
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                trustedOriginActive = isTrustedAppUrl(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (isTrustedAppUrl(url)) {
                    trustedOriginActive = true;
                    return false;
                }
                // External links open in the device browser rather than inside the privileged WebView
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    startActivity(intent);
                    return true;
                } catch (Exception e) {
                    return true;
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (trustedOriginActive) {
                        request.grant(request.getResources());
                    } else {
                        request.deny();
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

                Intent intent = fileChooserParams.createIntent();
                if (fileChooserParams.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }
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
                String finalMime = mimeFromExtension(guessedName, resolvedMime);

                if (url.startsWith("blob:") || url.startsWith("data:")) {
                    String safeName = sanitizeFileName(guessedName).replace("'", "").replace("\"", "");
                    String safeMime = finalMime.replace("'", "").replace("\"", "");
                    String target = safeMime.startsWith("image/") ? "gallery" : "downloads";
                    if (url.startsWith("data:")) {
                        BlobDownloadInterface.saveDataUrlStatic(MainActivity.this, url, safeName, safeMime, target, "");
                        return;
                    }
                    String js = "(function(){" +
                            "fetch('" + url + "').then(function(r){return r.blob();}).then(function(b){" +
                            "var rd=new FileReader();rd.onloadend=function(){" +
                            "if(window.AndroidBlobDownloader){" +
                            "if(AndroidBlobDownloader.saveBase64ToTarget){AndroidBlobDownloader.saveBase64ToTarget(rd.result,'" + safeName + "','" + safeMime + "','" + target + "','');}" +
                            "else{AndroidBlobDownloader.saveBase64(rd.result,'" + safeName + "','" + safeMime + "');}" +
                            "}" +
                            "};rd.readAsDataURL(b);});})();";
                    webView.evaluateJavascript(js, null);
                } else if (isTrustedAppUrl(url)) {
                    try {
                        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                        if (!"application/octet-stream".equals(finalMime)) {
                            req.setMimeType(finalMime);
                        }
                        req.addRequestHeader("User-Agent", userAgent);
                        String cookies = CookieManager.getInstance().getCookie(url);
                        if (cookies != null && !cookies.isEmpty()) {
                            req.addRequestHeader("Cookie", cookies);
                        }
                        req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                        String subDir = resolveDownloadSubFolder(finalMime, "");
                        req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, subDir + "/" + sanitizeFileName(guessedName));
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
        if ("image/webp".equals(base)) return ".webp";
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
        if (lower.endsWith(".webp")) return "image/webp";
        return cleanBaseMime(fallbackMime);
    }

    private static String sanitizePathSegment(String raw) {
        if (raw == null) return "";
        String cleaned = raw
                .replace("..", "")
                .replaceAll("[\\\\/:*?\"<>|\\r\\n]+", "_")
                .replaceAll("^\\.+", "")
                .trim();
        if (cleaned.length() > 64) {
            cleaned = cleaned.substring(0, 64);
        }
        return cleaned;
    }

    private static String sanitizeFileName(String raw) {
        String cleaned = sanitizePathSegment(raw);
        return cleaned.isEmpty() ? "VoxArt_Export.mp3" : cleaned;
    }

    private static String ensureNonBinFileName(String rawName, String mimeType) {
        String safe = sanitizePathSegment(rawName);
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

    private static String resolveDownloadSubFolder(String mimeType, String projectFolder) {
        String baseMime = cleanBaseMime(mimeType);
        String safeProject = sanitizePathSegment(projectFolder);
        String typeDir = "Fichiers";
        if (baseMime.startsWith("audio/")) {
            typeDir = "Audios";
        } else if (baseMime.startsWith("video/")) {
            typeDir = "Videos";
        } else if (baseMime.startsWith("text/") || "application/x-subrip".equals(baseMime) || "application/json".equals(baseMime)) {
            typeDir = "Scripts";
        } else if ("application/zip".equals(baseMime)) {
            typeDir = "Projets_ZIP";
        } else if (baseMime.startsWith("image/")) {
            typeDir = "Images";
        }
        if (!safeProject.isEmpty()) {
            return "VoxArt/" + safeProject + "/" + typeDir;
        }
        return "VoxArt/" + typeDir;
    }

    public static class BlobDownloadInterface {
        private final MainActivity activity;
        private final Context context;
        private static String pendingFileName = null;
        private static long pendingTimestamp = 0L;
        private final Map<String, File> activeChunks = new ConcurrentHashMap<>();
        private final Map<String, String> activeNames = new ConcurrentHashMap<>();
        private final Map<String, String> activeMimes = new ConcurrentHashMap<>();
        private final Map<String, String> activeTargets = new ConcurrentHashMap<>();
        private final Map<String, String> activeProjects = new ConcurrentHashMap<>();

        BlobDownloadInterface(MainActivity activity) {
            this.activity = activity;
            this.context = activity;
        }

        private boolean checkTrustedCaller() {
            return activity != null && activity.trustedOriginActive;
        }

        @JavascriptInterface
        public boolean setFullscreenMode(final boolean enabled) {
            if (!checkTrustedCaller()) return false;
            activity.runOnUiThread(() -> activity.applyNativeFullscreen(enabled));
            return true;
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
            if (!checkTrustedCaller()) return;
            pendingFileName = ensureNonBinFileName(fileName, mimeType);
            pendingTimestamp = System.currentTimeMillis();
        }

        static void saveDataUrlStatic(Context context, String dataUrl, String fileName, String mimeType, String target, String projectFolder) {
            if (context instanceof MainActivity) {
                new BlobDownloadInterface((MainActivity) context).saveBase64ToTarget(dataUrl, fileName, mimeType, target, projectFolder);
            }
        }

        private String writeStreamToStorage(
                File sourceTmpFile,
                byte[] directBytes,
                String fileName,
                String mimeType,
                String saveTarget,
                String projectFolder
        ) throws Exception {
            String cleanMime = mimeFromExtension(fileName, mimeType);
            String finalName = ensureNonBinFileName(fileName, cleanMime);
            String safeProject = sanitizePathSegment(projectFolder);
            boolean isGalleryImage = cleanMime.startsWith("image/") || ("gallery".equalsIgnoreCase(saveTarget) && cleanMime.startsWith("image/"));

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                Uri collection;
                String relativePath;

                if (isGalleryImage) {
                    relativePath = safeProject.isEmpty()
                            ? Environment.DIRECTORY_PICTURES + "/VoxArt"
                            : Environment.DIRECTORY_PICTURES + "/VoxArt/" + safeProject;
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, finalName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, cleanMime);
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, relativePath);
                    collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                } else {
                    String subFolder = resolveDownloadSubFolder(cleanMime, safeProject);
                    relativePath = Environment.DIRECTORY_DOWNLOADS + "/" + subFolder;
                    values.put(MediaStore.Downloads.DISPLAY_NAME, finalName);
                    values.put(MediaStore.Downloads.MIME_TYPE, cleanMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, relativePath);
                    collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                }

                Uri uri = context.getContentResolver().insert(collection, values);
                if (uri != null) {
                    try (OutputStream os = context.getContentResolver().openOutputStream(uri)) {
                        if (os != null) {
                            if (sourceTmpFile != null) {
                                try (FileInputStream fis = new FileInputStream(sourceTmpFile)) {
                                    byte[] buf = new byte[65536];
                                    int read;
                                    while ((read = fis.read(buf)) != -1) {
                                        os.write(buf, 0, read);
                                    }
                                }
                            } else if (directBytes != null) {
                                os.write(directBytes);
                            }
                        }
                    }
                }
                return isGalleryImage
                        ? "Galerie (" + relativePath + "/" + finalName + ")"
                        : relativePath + "/" + finalName;
            } else {
                File baseDir = isGalleryImage
                        ? Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES)
                        : Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                String subFolder = isGalleryImage
                        ? (safeProject.isEmpty() ? "VoxArt" : "VoxArt/" + safeProject)
                        : resolveDownloadSubFolder(cleanMime, safeProject);
                File dir = new File(baseDir, subFolder);
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                File outFile = new File(dir, finalName);
                // Confinement guard ensuring canonical path remains inside target directory
                if (!outFile.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator)) {
                    throw new SecurityException("Chemin de fichier invalide.");
                }
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    if (sourceTmpFile != null) {
                        try (FileInputStream fis = new FileInputStream(sourceTmpFile)) {
                            byte[] buf = new byte[65536];
                            int read;
                            while ((read = fis.read(buf)) != -1) {
                                fos.write(buf, 0, read);
                            }
                        }
                    } else if (directBytes != null) {
                        fos.write(directBytes);
                    }
                }
                MediaScannerConnection.scanFile(context, new String[]{ outFile.getAbsolutePath() }, new String[]{ cleanMime }, null);
                return isGalleryImage
                        ? "Galerie (Images/" + subFolder + "/" + finalName + ")"
                        : "Téléchargements/" + subFolder + "/" + finalName;
            }
        }

        @JavascriptInterface
        public void saveBase64(String base64Data, String fileName, String mimeType) {
            saveBase64ToTarget(base64Data, fileName, mimeType, "downloads", "");
        }

        @JavascriptInterface
        public void saveBase64ToTarget(String base64Data, String fileName, String mimeType, String saveTarget, String projectFolder) {
            if (!checkTrustedCaller()) return;
            try {
                String cleanBase64 = base64Data;
                int commaIdx = base64Data.indexOf(",");
                if (commaIdx >= 0) {
                    cleanBase64 = base64Data.substring(commaIdx + 1);
                }
                byte[] bytes = Base64.decode(cleanBase64, Base64.DEFAULT);
                String savedLocation = writeStreamToStorage(null, bytes, fileName, mimeType, saveTarget, projectFolder);
                ((Activity) context).runOnUiThread(() ->
                        Toast.makeText(context, "Enregistré dans " + savedLocation, Toast.LENGTH_LONG).show()
                );
            } catch (Exception e) {
                ((Activity) context).runOnUiThread(() ->
                        Toast.makeText(context, "Impossible d'enregistrer le fichier", Toast.LENGTH_SHORT).show()
                );
            }
        }

        @JavascriptInterface
        public boolean beginChunkedSave(String transferId, String fileName, String mimeType) {
            return beginChunkedSaveToTarget(transferId, fileName, mimeType, "downloads", "");
        }

        @JavascriptInterface
        public boolean beginChunkedSaveToTarget(String transferId, String fileName, String mimeType, String saveTarget, String projectFolder) {
            if (!checkTrustedCaller()) return false;
            try {
                String cleanMime = mimeFromExtension(fileName, mimeType);
                String finalName = ensureNonBinFileName(fileName, cleanMime);
                String safeTransferId = transferId.replaceAll("[^a-zA-Z0-9_-]", "_");
                File tmp = new File(context.getCacheDir(), "dl_" + safeTransferId + ".tmp");
                if (tmp.exists()) {
                    tmp.delete();
                }
                activeChunks.put(transferId, tmp);
                activeNames.put(transferId, finalName);
                activeMimes.put(transferId, cleanMime);
                activeTargets.put(transferId, saveTarget != null ? saveTarget : "downloads");
                activeProjects.put(transferId, sanitizePathSegment(projectFolder));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean appendChunkedSave(String transferId, String base64Chunk) {
            if (!checkTrustedCaller()) return false;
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
            if (!checkTrustedCaller()) return false;
            File tmp = activeChunks.remove(transferId);
            String finalName = activeNames.remove(transferId);
            String cleanMime = activeMimes.remove(transferId);
            String saveTarget = activeTargets.remove(transferId);
            String projectFolder = activeProjects.remove(transferId);
            if (tmp == null || !tmp.exists()) return false;
            try {
                String savedLocation = writeStreamToStorage(
                        tmp,
                        null,
                        finalName != null ? finalName : "VoxArt_Export.mp4",
                        cleanMime != null ? cleanMime : "application/octet-stream",
                        saveTarget,
                        projectFolder
                );
                tmp.delete();
                ((Activity) context).runOnUiThread(() ->
                        Toast.makeText(context, "Enregistré dans " + savedLocation, Toast.LENGTH_LONG).show()
                );
                return true;
            } catch (Exception e) {
                tmp.delete();
                ((Activity) context).runOnUiThread(() ->
                        Toast.makeText(context, "Erreur d'enregistrement du fichier", Toast.LENGTH_SHORT).show()
                );
                return false;
            }
        }
    }

    private void checkAndRequestPermissions() {
        List<String> needed = new ArrayList<>();
        needed.add(Manifest.permission.RECORD_AUDIO);
        needed.add(Manifest.permission.MODIFY_AUDIO_SETTINGS);
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P) {
            needed.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
        }

        List<String> toRequest = new ArrayList<>();
        for (String perm : needed) {
            if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
                toRequest.add(perm);
            }
        }

        if (!toRequest.isEmpty()) {
            ActivityCompat.requestPermissions(this, toRequest.toArray(new String[0]), PERMISSION_REQUEST_CODE);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_RESULT_CODE) {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    final int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                } else {
                    String dataString = data.getDataString();
                    if (dataString != null) {
                        results = new Uri[]{Uri.parse(dataString)};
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

    @SuppressWarnings("deprecation")
    private void applyNativeFullscreen(boolean enabled) {
        isImmersiveFullscreen = enabled;
        Window window = getWindow();
        if (window == null) return;
        WindowCompat.setDecorFitsSystemWindows(window, !enabled);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode = enabled
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            window.setAttributes(lp);
        }
        if (enabled) {
            window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        }
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (enabled) {
                controller.hide(WindowInsetsCompat.Type.statusBars());
            } else {
                controller.show(WindowInsetsCompat.Type.systemBars());
            }
        }
        View decorView = window.getDecorView();
        if (enabled) {
            decorView.setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            );
        } else {
            decorView.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && isImmersiveFullscreen) {
            applyNativeFullscreen(true);
        }
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }
}
