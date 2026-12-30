package com.voxart.studio;

import android.Manifest;
import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.graphics.drawable.AnimatedImageDrawable;
import android.graphics.drawable.Drawable;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.animation.LinearInterpolator;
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
import android.widget.Button;
import android.widget.ImageView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public class MainActivity extends AppCompatActivity {

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private static final int FILE_CHOOSER_RESULT_CODE = 1001;
    private static final int PERMISSION_REQUEST_CODE = 2001;
    private static final int CONFIRM_CREDENTIALS_REQUEST_CODE = 3001;
    private static final String EXPORT_CHANNEL_ID = "voxart_exports";
    private static final String PREFS_NAME = "voxart_native_prefs";
    private static final String PREF_APP_LOCK = "app_lock_enabled";
    private static final long APP_LOCK_RELOCK_MS = 30_000L;

    private static WeakReference<MainActivity> sActiveInstance = new WeakReference<>(null);

    private static final String APP_URL = "https://voxstudio-ai-text-to-audio-pwa.ai.studio";
    private static final String ALLOWED_PRIMARY_HOST = "voxstudio-ai-text-to-audio-pwa.ai.studio";
    private static final String ALLOWED_HOST_SUFFIX = ".europe-west2.run.app";

    private volatile boolean trustedOriginActive = true;
    private volatile boolean isImmersiveFullscreen = false;
    private volatile boolean isMediaPlaybackActive = false;
    private volatile boolean pageLoadedOnce = false;
    private volatile Uri lastSavedUri = null;
    private volatile String lastSavedMime = null;
    private volatile String lastSavedName = null;
    private volatile String pendingShareMetaJson = null;
    private volatile String pendingShareId = null;
    private final Map<String, File> pendingShareFiles = new ConcurrentHashMap<>();
    private View kemanSplashOverlay;
    private View appLockOverlay;
    private boolean appLockUnlocked = false;
    private long lastPausedAtMs = 0L;
    private AnimatedImageDrawable kemanAnimatedDrawable;
    private AnimatorSet kemanFallbackAnimator;
    private final Handler splashHandler = new Handler(Looper.getMainLooper());
    private long splashShownAtMs = 0L;
    private boolean splashDismissed = false;
    private final Runnable splashTimeoutRunnable = this::hideKemanSplash;

    static void dispatchMediaControlFromService(final String action) {
        MainActivity act = sActiveInstance != null ? sActiveInstance.get() : null;
        if (act == null) return;
        final String safeAction = action != null ? action.replaceAll("[^a-z]", "") : "toggle";
        if ("stop".equals(safeAction)) {
            act.isMediaPlaybackActive = false;
        }
        act.runOnUiThread(() -> {
            if (act.webView != null && act.trustedOriginActive) {
                act.webView.evaluateJavascript(
                        "(function(){try{if(window.__voxartMediaControl)window.__voxartMediaControl('" + safeAction + "');}catch(e){}})();",
                        null
                );
            }
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        sActiveInstance = new WeakReference<>(this);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(savedInstanceState != null ? 0xFF181825 : 0xFF000000);
        window.setNavigationBarColor(savedInstanceState != null ? 0xFF11111B : 0xFF000000);

        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.webview);
        appLockOverlay = findViewById(R.id.app_lock_overlay);
        Button unlockBtn = findViewById(R.id.app_lock_unlock_btn);
        if (unlockBtn != null) {
            unlockBtn.setOnClickListener(v -> triggerBiometricOrCredentialPrompt("Déverrouiller VoxArt Studio"));
        }
        setupKemanSplash(savedInstanceState != null);
        ensureExportNotificationChannel();
        cleanupOldIncomingShares();
        setupWebView();
        setupBackGestureHandler();
        checkAndRequestPermissions();

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            String targetHash = consumeSafeTargetHash(getIntent());
            String initialUrl = targetHash != null ? (APP_URL + "/" + targetHash) : APP_URL;
            webView.loadUrl(initialUrl);
            handleIncomingIntent(getIntent());
        }

        if (isAppLockEnabledInternal() && canUseDeviceLockInternal()) {
            appLockUnlocked = false;
            showAppLockOverlay(true);
            splashHandler.postDelayed(() -> triggerBiometricOrCredentialPrompt("Déverrouiller VoxArt Studio"), 450L);
        } else {
            appLockUnlocked = true;
            showAppLockOverlay(false);
        }
    }

    private void setupKemanSplash(boolean skipImmediately) {
        kemanSplashOverlay = findViewById(R.id.keman_splash_overlay);
        if (kemanSplashOverlay == null) return;
        if (skipImmediately) {
            splashDismissed = true;
            kemanSplashOverlay.setVisibility(View.GONE);
            return;
        }
        splashShownAtMs = SystemClock.elapsedRealtime();
        ImageView logo = findViewById(R.id.keman_splash_logo);
        if (logo != null) {
            boolean animatedLoaded = false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                try {
                    ImageDecoder.Source src = ImageDecoder.createSource(getResources(), R.raw.keman_seal_animated);
                    Drawable drawable = ImageDecoder.decodeDrawable(src);
                    logo.setImageDrawable(drawable);
                    if (drawable instanceof AnimatedImageDrawable) {
                        kemanAnimatedDrawable = (AnimatedImageDrawable) drawable;
                        kemanAnimatedDrawable.setRepeatCount(AnimatedImageDrawable.REPEAT_INFINITE);
                        kemanAnimatedDrawable.start();
                        animatedLoaded = true;
                    }
                } catch (Exception ignored) {
                }
            }
            if (!animatedLoaded) {
                ObjectAnimator rot = ObjectAnimator.ofFloat(logo, "rotation", 0f, 360f);
                rot.setDuration(8000L);
                rot.setRepeatCount(ObjectAnimator.INFINITE);
                rot.setInterpolator(new LinearInterpolator());

                ObjectAnimator sx = ObjectAnimator.ofFloat(logo, "scaleX", 0.94f, 1.06f);
                sx.setDuration(1400L);
                sx.setRepeatCount(ObjectAnimator.INFINITE);
                sx.setRepeatMode(ObjectAnimator.REVERSE);

                ObjectAnimator sy = ObjectAnimator.ofFloat(logo, "scaleY", 0.94f, 1.06f);
                sy.setDuration(1400L);
                sy.setRepeatCount(ObjectAnimator.INFINITE);
                sy.setRepeatMode(ObjectAnimator.REVERSE);

                kemanFallbackAnimator = new AnimatorSet();
                kemanFallbackAnimator.playTogether(rot, sx, sy);
                kemanFallbackAnimator.start();
            }
        }
        // Max fallback so the splash never blocks the user even on very slow mobile data
        splashHandler.postDelayed(splashTimeoutRunnable, 10000L);
    }

    private void scheduleHideKemanSplash() {
        if (splashDismissed || kemanSplashOverlay == null) return;
        long elapsed = SystemClock.elapsedRealtime() - splashShownAtMs;
        long minWait = Math.max(0L, 3200L - elapsed);
        splashHandler.removeCallbacks(splashTimeoutRunnable);
        splashHandler.postDelayed(this::hideKemanSplash, minWait);
    }

    private void hideKemanSplash() {
        if (splashDismissed || kemanSplashOverlay == null) return;
        splashDismissed = true;
        splashHandler.removeCallbacks(splashTimeoutRunnable);
        Window window = getWindow();
        if (window != null) {
            window.setStatusBarColor(0xFF181825);
            window.setNavigationBarColor(0xFF11111B);
        }
        kemanSplashOverlay.animate()
                .alpha(0f)
                .setDuration(650L)
                .withEndAction(() -> {
                    kemanSplashOverlay.setVisibility(View.GONE);
                    stopKemanSplashAnimations();
                })
                .start();
    }

    private void stopKemanSplashAnimations() {
        try {
            if (kemanAnimatedDrawable != null) {
                kemanAnimatedDrawable.stop();
                kemanAnimatedDrawable = null;
            }
            if (kemanFallbackAnimator != null) {
                kemanFallbackAnimator.cancel();
                kemanFallbackAnimator = null;
            }
        } catch (Exception ignored) {
        }
    }

    private void setupBackGestureHandler() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && trustedOriginActive) {
                    webView.evaluateJavascript(
                            "(function(){try{return Boolean(window.__voxartHandleBack && window.__voxartHandleBack());}catch(e){return false;}})();",
                            result -> {
                                if ("true".equals(result)) {
                                    return;
                                }
                                if (webView.canGoBack()) {
                                    webView.goBack();
                                } else {
                                    setEnabled(false);
                                    getOnBackPressedDispatcher().onBackPressed();
                                    setEnabled(true);
                                }
                            }
                    );
                } else if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                }
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        sActiveInstance = new WeakReference<>(this);
        if (isAppLockEnabledInternal() && canUseDeviceLockInternal()) {
            long awayMs = lastPausedAtMs > 0L ? (SystemClock.elapsedRealtime() - lastPausedAtMs) : 0L;
            if (!appLockUnlocked || awayMs > APP_LOCK_RELOCK_MS) {
                appLockUnlocked = false;
                showAppLockOverlay(true);
                triggerBiometricOrCredentialPrompt("Déverrouiller VoxArt Studio");
            }
        }
        if (webView != null) {
            webView.resumeTimers();
            if (pageLoadedOnce && trustedOriginActive) {
                webView.post(() -> {
                    if (trustedOriginActive && webView != null) {
                        webView.evaluateJavascript(
                                "window.dispatchEvent(new Event('voxart-android-resume'));",
                                null
                        );
                    }
                });
            }
        }
    }

    @Override
    protected void onPause() {
        lastPausedAtMs = SystemClock.elapsedRealtime();
        super.onPause();
        // Keep WebView timers running when background audio playback is active
        if (webView != null && isMediaPlaybackActive) {
            webView.resumeTimers();
        }
    }

    @Override
    protected void onDestroy() {
        splashHandler.removeCallbacksAndMessages(null);
        stopKemanSplashAnimations();
        if (sActiveInstance != null && sActiveInstance.get() == this) {
            sActiveInstance.clear();
        }
        super.onDestroy();
    }

    private SharedPreferences getNativePrefs() {
        return getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
    }

    private boolean isAppLockEnabledInternal() {
        return getNativePrefs().getBoolean(PREF_APP_LOCK, false);
    }

    private boolean canUseDeviceLockInternal() {
        try {
            KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            if (km != null && km.isDeviceSecure()) {
                return true;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                BiometricManager bm = getSystemService(BiometricManager.class);
                if (bm != null) {
                    int res = bm.canAuthenticate(
                            BiometricManager.Authenticators.BIOMETRIC_STRONG
                                    | BiometricManager.Authenticators.DEVICE_CREDENTIAL
                    );
                    return res == BiometricManager.BIOMETRIC_SUCCESS;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private void showAppLockOverlay(boolean show) {
        runOnUiThread(() -> {
            if (appLockOverlay != null) {
                appLockOverlay.setVisibility(show ? View.VISIBLE : View.GONE);
            }
        });
    }

    private void triggerBiometricOrCredentialPrompt(String reason) {
        final String safeReason = (reason != null && !reason.trim().isEmpty())
                ? reason.trim()
                : "Déverrouiller VoxArt Studio";
        runOnUiThread(() -> {
            if (!canUseDeviceLockInternal()) {
                appLockUnlocked = true;
                showAppLockOverlay(false);
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                try {
                    BiometricPrompt.Builder builder = new BiometricPrompt.Builder(this)
                            .setTitle("VoxArt Studio")
                            .setSubtitle(safeReason)
                            .setAllowedAuthenticators(
                                    BiometricManager.Authenticators.BIOMETRIC_STRONG
                                            | BiometricManager.Authenticators.DEVICE_CREDENTIAL
                            );
                    CancellationSignal signal = new CancellationSignal();
                    builder.build().authenticate(
                            signal,
                            ContextCompat.getMainExecutor(this),
                            new BiometricPrompt.AuthenticationCallback() {
                                @Override
                                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                                    appLockUnlocked = true;
                                    showAppLockOverlay(false);
                                    performHaptic("success");
                                }

                                @Override
                                public void onAuthenticationError(int errorCode, CharSequence errString) {
                                    // Keep lock overlay visible so user can retry with Unlock button
                                }
                            }
                    );
                    return;
                } catch (Exception ignored) {
                }
            }
            // Fallback for Android 7–10
            try {
                KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                if (km != null && km.isDeviceSecure()) {
                    @SuppressWarnings("deprecation")
                    Intent intent = km.createConfirmDeviceCredentialIntent("VoxArt Studio", safeReason);
                    if (intent != null) {
                        startActivityForResult(intent, CONFIRM_CREDENTIALS_REQUEST_CODE);
                        return;
                    }
                }
            } catch (Exception ignored) {
            }
            appLockUnlocked = true;
            showAppLockOverlay(false);
        });
    }

    private void ensureExportNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(EXPORT_CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(
                        EXPORT_CHANNEL_ID,
                        getString(R.string.export_channel_name),
                        NotificationManager.IMPORTANCE_DEFAULT
                );
                ch.setDescription("Notifications lors de l'export d'un fichier VoxArt avec bouton Ouvrir");
                nm.createNotificationChannel(ch);
            }
        }
    }

    private void recordAndNotifySavedFile(Uri uri, String fileName, String mimeType, String savedLabel) {
        if (uri == null) return;
        lastSavedUri = uri;
        lastSavedMime = mimeType;
        lastSavedName = fileName;
        performHaptic("success");

        try {
            Intent viewIntent = new Intent(Intent.ACTION_VIEW);
            viewIntent.setDataAndType(uri, mimeType != null && !mimeType.isEmpty() ? mimeType : "*/*");
            viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

            PendingIntent openPi = PendingIntent.getActivity(
                    this,
                    (int) (System.currentTimeMillis() & 0xFFFF),
                    Intent.createChooser(viewIntent, "Ouvrir avec"),
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(this, EXPORT_CHANNEL_ID)
                    : new Notification.Builder(this);

            Notification notif = builder
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(fileName != null ? fileName : "Fichier VoxArt")
                    .setContentText("Enregistré dans " + savedLabel)
                    .setContentIntent(openPi)
                    .setAutoCancel(true)
                    .addAction(new Notification.Action.Builder(
                            android.R.drawable.ic_menu_view,
                            getString(R.string.action_open),
                            openPi
                    ).build())
                    .build();

            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                        || ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                        == PackageManager.PERMISSION_GRANTED) {
                    nm.notify((int) (System.currentTimeMillis() & 0x7FFF) + 5000, notif);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private boolean openSavedUri(Uri uri, String mimeType) {
        if (uri == null) return false;
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, mimeType != null && !mimeType.isEmpty() ? mimeType : "*/*");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(Intent.createChooser(intent, "Ouvrir avec"));
            return true;
        } catch (Exception e) {
            Toast.makeText(this, "Aucune application disponible pour ouvrir ce fichier", Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private void performHaptic(String type) {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            String mode = type != null ? type.toLowerCase() : "light";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if ("success".equals(mode)) {
                    v.vibrate(VibrationEffect.createWaveform(new long[]{0, 22, 45, 30}, new int[]{0, 120, 0, 180}, -1));
                } else if ("error".equals(mode)) {
                    v.vibrate(VibrationEffect.createWaveform(new long[]{0, 40, 40, 40}, new int[]{0, 200, 0, 200}, -1));
                } else if ("medium".equals(mode) || "warning".equals(mode)) {
                    v.vibrate(VibrationEffect.createOneShot(32, 160));
                } else {
                    v.vibrate(VibrationEffect.createOneShot(16, 95));
                }
            } else {
                long ms = "medium".equals(mode) || "warning".equals(mode) ? 30L : ("error".equals(mode) ? 60L : 16L);
                v.vibrate(ms);
            }
        } catch (Exception ignored) {
        }
    }

    private String consumeSafeTargetHash(Intent intent) {
        if (intent == null) return null;
        String raw = intent.getStringExtra(VoxArtQuickWidgetProvider.EXTRA_TARGET_HASH);
        if (raw == null || raw.isEmpty()) return null;
        intent.removeExtra(VoxArtQuickWidgetProvider.EXTRA_TARGET_HASH);
        String trimmed = raw.trim();
        if (trimmed.matches("^#/[a-z0-9\\-/]*$")) {
            return trimmed;
        }
        return null;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String targetHash = consumeSafeTargetHash(intent);
        if (targetHash != null && webView != null) {
            if (pageLoadedOnce && trustedOriginActive) {
                webView.evaluateJavascript("window.location.hash='" + targetHash + "';", null);
            } else {
                webView.loadUrl(APP_URL + "/" + targetHash);
            }
        }
        handleIncomingIntent(intent);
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
            return lowerHost.equals(ALLOWED_PRIMARY_HOST)
                    || lowerHost.endsWith(ALLOWED_HOST_SUFFIX)
                    || "localhost".equals(lowerHost)
                    || "127.0.0.1".equals(lowerHost);
        } catch (Exception e) {
            return false;
        }
    }
    private boolean isAuthBridgeUrl(String url) {
        if (url == null || url.isEmpty()) return false;
        try {
            Uri uri = Uri.parse(url);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (!"https".equalsIgnoreCase(scheme) || host == null) {
                return false;
            }
            String lowerHost = host.toLowerCase();
            return "aistudio.google.com".equals(lowerHost)
                    || "makersuite.google.com".equals(lowerHost)
                    || "accounts.google.com".equals(lowerHost)
                    || "accounts.youtube.com".equals(lowerHost)
                    || "myaccount.google.com".equals(lowerHost)
                    || "oauth2.googleapis.com".equals(lowerHost)
                    || "apis.google.com".equals(lowerHost)
                    || "ssl.gstatic.com".equals(lowerHost)
                    || "www.gstatic.com".equals(lowerHost);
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

        webView.setBackgroundColor(0xFF181825);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.addJavascriptInterface(new BlobDownloadInterface(this), "AndroidBlobDownloader");
        webView.addJavascriptInterface(new IncomingShareInterface(this), "AndroidIncomingShare");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                trustedOriginActive = isTrustedAppUrl(url);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                CookieManager.getInstance().flush();
                boolean isCookieCheck = url != null && url.contains("/__cookie_check.html");
                trustedOriginActive = isTrustedAppUrl(url);
                if (trustedOriginActive && !isCookieCheck) {
                    pageLoadedOnce = true;
                    scheduleHideKemanSplash();
                    if (pendingShareMetaJson != null) {
                        notifyWebViewIncomingShare();
                    }
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (isTrustedAppUrl(url)) {
                    trustedOriginActive = true;
                    return false;
                }
                // Keep AI Studio / Google auth bridge navigation inside the WebView while locking out native JS bridges
                if (isAuthBridgeUrl(url)) {
                    trustedOriginActive = false;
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
                    String target = safeMime.startsWith("image/")
                            ? "gallery"
                            : safeMime.startsWith("audio/")
                                ? "music"
                                : safeMime.startsWith("video/")
                                    ? "movies"
                                    : "downloads";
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
                        String baseEnvDir;
                        String destSubDir;
                        String safeGuessed = sanitizeFileName(guessedName);
                        if (finalMime.startsWith("image/")) {
                            baseEnvDir = Environment.DIRECTORY_PICTURES;
                            destSubDir = "VoxArt/" + safeGuessed;
                        } else if (finalMime.startsWith("audio/")) {
                            baseEnvDir = Environment.DIRECTORY_MUSIC;
                            destSubDir = "VoxArt/" + safeGuessed;
                        } else if (finalMime.startsWith("video/")) {
                            baseEnvDir = Environment.DIRECTORY_MOVIES;
                            destSubDir = "VoxArt/" + safeGuessed;
                        } else {
                            baseEnvDir = Environment.DIRECTORY_DOWNLOADS;
                            destSubDir = resolveDownloadSubFolder(finalMime, "") + "/" + safeGuessed;
                        }
                        req.setDestinationInExternalPublicDir(baseEnvDir, destSubDir);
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

        private static String stripExtension(String fileName) {
            if (fileName == null) return "VoxArt";
            int dot = fileName.lastIndexOf('.');
            if (dot > 0) {
                return fileName.substring(0, dot).trim();
            }
            return fileName.trim();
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
            String mediaTitle = stripExtension(finalName);

            boolean isGalleryImage = cleanMime.startsWith("image/") || ("gallery".equalsIgnoreCase(saveTarget) && cleanMime.startsWith("image/"));
            boolean isMusicAudio = cleanMime.startsWith("audio/") || ("music".equalsIgnoreCase(saveTarget) && cleanMime.startsWith("audio/"));
            boolean isMoviesVideo = cleanMime.startsWith("video/") || ("movies".equalsIgnoreCase(saveTarget) && cleanMime.startsWith("video/"));

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                Uri collection;
                String relativePath;
                String labelPrefix;

                if (isGalleryImage) {
                    relativePath = safeProject.isEmpty()
                            ? Environment.DIRECTORY_PICTURES + "/VoxArt"
                            : Environment.DIRECTORY_PICTURES + "/VoxArt/" + safeProject;
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, finalName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, cleanMime);
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, relativePath);
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                    labelPrefix = "Galerie";
                } else if (isMusicAudio) {
                    relativePath = safeProject.isEmpty()
                            ? Environment.DIRECTORY_MUSIC + "/VoxArt"
                            : Environment.DIRECTORY_MUSIC + "/VoxArt/" + safeProject;
                    values.put(MediaStore.Audio.Media.DISPLAY_NAME, finalName);
                    values.put(MediaStore.Audio.Media.TITLE, mediaTitle.isEmpty() ? finalName : mediaTitle);
                    values.put(MediaStore.Audio.Media.ARTIST, "VoxArt Studio");
                    values.put(MediaStore.Audio.Media.ALBUM, safeProject.isEmpty() ? "VoxArt Studio" : safeProject);
                    values.put(MediaStore.Audio.Media.IS_MUSIC, 1);
                    values.put(MediaStore.Audio.Media.MIME_TYPE, cleanMime);
                    values.put(MediaStore.Audio.Media.RELATIVE_PATH, relativePath);
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
                    labelPrefix = "Musique";
                } else if (isMoviesVideo) {
                    relativePath = safeProject.isEmpty()
                            ? Environment.DIRECTORY_MOVIES + "/VoxArt"
                            : Environment.DIRECTORY_MOVIES + "/VoxArt/" + safeProject;
                    values.put(MediaStore.Video.Media.DISPLAY_NAME, finalName);
                    values.put(MediaStore.Video.Media.TITLE, mediaTitle.isEmpty() ? finalName : mediaTitle);
                    values.put(MediaStore.Video.Media.MIME_TYPE, cleanMime);
                    values.put(MediaStore.Video.Media.RELATIVE_PATH, relativePath);
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
                    labelPrefix = "Vidéos";
                } else {
                    String subFolder = resolveDownloadSubFolder(cleanMime, safeProject);
                    relativePath = Environment.DIRECTORY_DOWNLOADS + "/" + subFolder;
                    values.put(MediaStore.Downloads.DISPLAY_NAME, finalName);
                    values.put(MediaStore.Downloads.MIME_TYPE, cleanMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, relativePath);
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                    labelPrefix = "";
                }

                Uri uri = context.getContentResolver().insert(collection, values);
                if (uri != null) {
                    try {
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
                        ContentValues done = new ContentValues();
                        done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                        context.getContentResolver().update(uri, done, null, null);
                    } catch (Exception writeErr) {
                        try {
                            context.getContentResolver().delete(uri, null, null);
                        } catch (Exception ignored) {
                        }
                        throw writeErr;
                    }
                }
                String savedLabel = !labelPrefix.isEmpty()
                        ? labelPrefix + " (" + relativePath + "/" + finalName + ")"
                        : relativePath + "/" + finalName;
                if (uri != null && activity != null) {
                    activity.recordAndNotifySavedFile(uri, finalName, cleanMime, savedLabel);
                }
                return savedLabel;
            } else {
                File baseDir;
                String subFolder;
                String labelPrefix;
                if (isGalleryImage) {
                    baseDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES);
                    subFolder = safeProject.isEmpty() ? "VoxArt" : "VoxArt/" + safeProject;
                    labelPrefix = "Galerie (Pictures/";
                } else if (isMusicAudio) {
                    baseDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC);
                    subFolder = safeProject.isEmpty() ? "VoxArt" : "VoxArt/" + safeProject;
                    labelPrefix = "Musique (Music/";
                } else if (isMoviesVideo) {
                    baseDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES);
                    subFolder = safeProject.isEmpty() ? "VoxArt" : "VoxArt/" + safeProject;
                    labelPrefix = "Vidéos (Movies/";
                } else {
                    baseDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    subFolder = resolveDownloadSubFolder(cleanMime, safeProject);
                    labelPrefix = "";
                }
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
                String savedLabel = !labelPrefix.isEmpty()
                        ? labelPrefix + subFolder + "/" + finalName + ")"
                        : "Téléchargements/" + subFolder + "/" + finalName;
                if (activity != null) {
                    try {
                        Uri fileUri = FileProvider.getUriForFile(
                                context,
                                context.getPackageName() + ".fileprovider",
                                outFile
                        );
                        activity.recordAndNotifySavedFile(fileUri, finalName, cleanMime, savedLabel);
                    } catch (Exception ignored) {
                    }
                }
                return savedLabel;
            }
        }

        @JavascriptInterface
        public String getNativeCapabilitiesVersion() {
            return "1.6.1";
        }

        private boolean hasAllFilesAccessInternal() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                return Environment.isExternalStorageManager();
            }
            return ContextCompat.checkSelfPermission(activity, Manifest.permission.READ_EXTERNAL_STORAGE)
                    == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public boolean hasAllFilesAccess() {
            if (!checkTrustedCaller()) return false;
            return hasAllFilesAccessInternal();
        }

        @JavascriptInterface
        public void requestAllFilesAccess() {
            if (!checkTrustedCaller()) return;
            activity.runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    try {
                        Intent intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
                        intent.setData(Uri.parse("package:" + activity.getPackageName()));
                        activity.startActivity(intent);
                        return;
                    } catch (Exception ignored) {
                    }
                    try {
                        Intent fallback = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                        activity.startActivity(fallback);
                    } catch (Exception e) {
                        Toast.makeText(activity, "Ouvrez Paramètres > Applications > VoxArt Studio > Autoriser l'accès à tous les fichiers.", Toast.LENGTH_LONG).show();
                    }
                } else {
                    List<String> perms = new ArrayList<>();
                    perms.add(Manifest.permission.READ_EXTERNAL_STORAGE);
                    if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P) {
                        perms.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
                    }
                    ActivityCompat.requestPermissions(activity, perms.toArray(new String[0]), PERMISSION_REQUEST_CODE);
                }
            });
        }

        private static String normalizeSearchText(String input) {
            if (input == null) return "";
            String nfd = Normalizer.normalize(input, Normalizer.Form.NFD);
            return nfd.replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT);
        }

        private static String fileExtLower(String name) {
            if (name == null) return "";
            int dot = name.lastIndexOf('.');
            if (dot < 0 || dot >= name.length() - 1) return "";
            return name.substring(dot + 1).toLowerCase(Locale.ROOT);
        }

        private static boolean isReadableTextExt(String ext) {
            return "txt".equals(ext) || "md".equals(ext) || "srt".equals(ext)
                    || "vtt".equals(ext) || "json".equals(ext) || "csv".equals(ext)
                    || "lrc".equals(ext) || "log".equals(ext);
        }

        private static String classifyKindFromExt(String ext) {
            if (isReadableTextExt(ext)) return "text";
            if ("mp3".equals(ext) || "wav".equals(ext) || "m4a".equals(ext)
                    || "ogg".equals(ext) || "aac".equals(ext) || "flac".equals(ext)) return "audio";
            if ("mp4".equals(ext) || "mov".equals(ext) || "webm".equals(ext)
                    || "mkv".equals(ext) || "3gp".equals(ext)) return "video";
            if ("jpg".equals(ext) || "jpeg".equals(ext) || "png".equals(ext)
                    || "webp".equals(ext)) return "image";
            if ("pdf".equals(ext)) return "document";
            return "";
        }

        private static String readBoundedUtf8(InputStream is, int maxBytes) throws Exception {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int total = 0;
            int read;
            while (total < maxBytes && (read = is.read(buf, 0, Math.min(buf.length, maxBytes - total))) != -1) {
                out.write(buf, 0, read);
                total += read;
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }

        private static String extractSnippet(String rawText, List<String> tokens) {
            if (rawText == null || rawText.trim().isEmpty()) return "";
            String clean = rawText.replace('\r', ' ').replace('\n', ' ').replaceAll("\\s+", " ").trim();
            String norm = normalizeSearchText(clean);
            int matchPos = -1;
            for (String t : tokens) {
                int idx = norm.indexOf(t);
                if (idx >= 0) {
                    matchPos = idx;
                    break;
                }
            }
            if (matchPos < 0) {
                return clean.length() > 220 ? clean.substring(0, 220) + "…" : clean;
            }
            int start = Math.max(0, matchPos - 70);
            int end = Math.min(clean.length(), start + 230);
            String slice = clean.substring(start, end);
            return (start > 0 ? "…" : "") + slice + (end < clean.length() ? "…" : "");
        }

        @JavascriptInterface
        public String searchDeviceFiles(String queryStr) {
            if (!checkTrustedCaller()) {
                return "{\"allFilesGranted\":false,\"scannedFiles\":0,\"results\":[]}";
            }
            final boolean allFilesGranted = hasAllFilesAccessInternal();
            final String trimmedQuery = queryStr != null ? queryStr.trim() : "";
            final String normQuery = normalizeSearchText(trimmedQuery);
            final List<String> tokens = new ArrayList<>();
            if (!normQuery.isEmpty()) {
                for (String part : normQuery.split("[^a-z0-9]+")) {
                    if (part.length() >= 2) {
                        tokens.add(part);
                    }
                }
                if (tokens.isEmpty() && normQuery.length() >= 1) {
                    tokens.add(normQuery);
                }
            }

            final Set<String> skipDirs = new HashSet<>(Arrays.asList(
                    "android", ".thumbnails", ".trash", ".trashed", ".git",
                    "node_modules", "__pycache__", ".cache", "cache"
            ));

            final List<JSONObject> matches = new ArrayList<>();
            final Set<String> seenKeys = new HashSet<>();
            final int[] scannedCount = new int[]{0};

            File extRoot = null;
            String rootCanonical = "";
            try {
                extRoot = Environment.getExternalStorageDirectory();
                if (extRoot != null) {
                    rootCanonical = extRoot.getCanonicalPath();
                }
            } catch (Exception ignored) {
            }

            final long deadlineMs = SystemClock.elapsedRealtime() + 2500L;
            final int maxFilesToScan = 1800;

            if (extRoot != null && extRoot.exists() && extRoot.canRead()) {
                List<File> stack = new ArrayList<>();
                stack.add(extRoot);
                while (!stack.isEmpty()
                        && scannedCount[0] < maxFilesToScan
                        && SystemClock.elapsedRealtime() < deadlineMs) {
                    File dir = stack.remove(stack.size() - 1);
                    File[] children = dir.listFiles();
                    if (children == null) continue;
                    for (File f : children) {
                        if (scannedCount[0] >= maxFilesToScan || SystemClock.elapsedRealtime() >= deadlineMs) {
                            break;
                        }
                        String name = f.getName();
                        if (name == null || name.isEmpty()) continue;
                        if (f.isDirectory()) {
                            String lowerDir = name.toLowerCase(Locale.ROOT);
                            if (lowerDir.startsWith(".") || skipDirs.contains(lowerDir)) {
                                continue;
                            }
                            stack.add(f);
                            continue;
                        }

                        scannedCount[0]++;
                        String ext = fileExtLower(name);
                        String kind = classifyKindFromExt(ext);
                        if (kind.isEmpty()) continue;

                        String absPath = f.getAbsolutePath();
                        String relPath = absPath;
                        if (!rootCanonical.isEmpty() && absPath.startsWith(rootCanonical)) {
                            relPath = absPath.substring(rootCanonical.length());
                            if (relPath.startsWith(File.separator)) {
                                relPath = relPath.substring(1);
                            }
                        }
                        String normName = normalizeSearchText(name);
                        String normRel = normalizeSearchText(relPath);

                        double score = 0.0;
                        if (tokens.isEmpty()) {
                            score = 1.0 + Math.min(1.0, f.lastModified() / 1e13);
                        } else {
                            for (String t : tokens) {
                                if (normName.contains(t)) score += 3.0;
                                else if (normRel.contains(t)) score += 1.4;
                            }
                        }

                        String snippet = "";
                        boolean isText = isReadableTextExt(ext);
                        if (isText && f.length() > 0 && f.length() <= 262144L) {
                            try (FileInputStream fis = new FileInputStream(f)) {
                                String body = readBoundedUtf8(fis, 65536);
                                String normBody = normalizeSearchText(body);
                                int bodyHits = 0;
                                for (String t : tokens) {
                                    if (normBody.contains(t)) {
                                        bodyHits++;
                                    }
                                }
                                if (bodyHits > 0) {
                                    score += bodyHits * 2.5;
                                    snippet = extractSnippet(body, tokens);
                                } else if (score > 0 || tokens.isEmpty()) {
                                    snippet = extractSnippet(body, Collections.emptyList());
                                }
                            } catch (Exception ignored) {
                            }
                        }

                        if (score > 0.0) {
                            try {
                                String folderName = "";
                                int slash = relPath.lastIndexOf('/');
                                if (slash > 0) {
                                    folderName = relPath.substring(0, slash);
                                }
                                JSONObject obj = new JSONObject();
                                obj.put("name", name);
                                obj.put("path", absPath);
                                obj.put("uri", "");
                                obj.put("relativePath", relPath);
                                obj.put("folder", folderName);
                                obj.put("ext", ext);
                                obj.put("kind", kind);
                                obj.put("mimeType", mimeFromExtension(name, "application/octet-stream"));
                                obj.put("size", f.length());
                                obj.put("lastModified", f.lastModified());
                                obj.put("snippet", snippet);
                                obj.put("score", Math.round(score * 100.0) / 100.0);
                                obj.put("matchSource", "filesystem");
                                seenKeys.add(normRel);
                                matches.add(obj);
                            } catch (Exception ignored) {
                            }
                        }
                    }
                }
            }

            // MediaStore fallback / enrichment when allFiles not granted or few results found
            if (!allFilesGranted || matches.size() < 8) {
                Uri[] mediaCollections = new Uri[]{
                        MediaStore.Files.getContentUri("external"),
                        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                        MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
                        MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                };
                String[] projection = new String[]{
                        MediaStore.MediaColumns._ID,
                        MediaStore.MediaColumns.DISPLAY_NAME,
                        MediaStore.MediaColumns.MIME_TYPE,
                        MediaStore.MediaColumns.SIZE,
                        MediaStore.MediaColumns.DATE_MODIFIED,
                        MediaStore.MediaColumns.RELATIVE_PATH
                };
                for (Uri collectionUri : mediaCollections) {
                    if (matches.size() >= 36) break;
                    try (Cursor cursor = activity.getContentResolver().query(
                            collectionUri,
                            projection,
                            null,
                            null,
                            MediaStore.MediaColumns.DATE_MODIFIED + " DESC"
                    )) {
                        if (cursor == null) continue;
                        int idIdx = cursor.getColumnIndex(MediaStore.MediaColumns._ID);
                        int nameIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME);
                        int mimeIdx = cursor.getColumnIndex(MediaStore.MediaColumns.MIME_TYPE);
                        int sizeIdx = cursor.getColumnIndex(MediaStore.MediaColumns.SIZE);
                        int modIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED);
                        int relIdx = cursor.getColumnIndex(MediaStore.MediaColumns.RELATIVE_PATH);
                        int checked = 0;
                        while (cursor.moveToNext() && checked < 450 && matches.size() < 36) {
                            checked++;
                            String name = nameIdx >= 0 ? cursor.getString(nameIdx) : null;
                            if (name == null || name.isEmpty()) continue;
                            String relFolder = relIdx >= 0 ? cursor.getString(relIdx) : "";
                            if (relFolder == null) relFolder = "";
                            String relPath = (relFolder + name).replace("//", "/");
                            String dedupKey = normalizeSearchText(relPath);
                            if (seenKeys.contains(dedupKey)) continue;

                            String ext = fileExtLower(name);
                            String kind = classifyKindFromExt(ext);
                            if (kind.isEmpty()) continue;

                            double score = 0.0;
                            String normName = normalizeSearchText(name);
                            String normRel = normalizeSearchText(relPath);
                            if (tokens.isEmpty()) {
                                score = 0.9;
                            } else {
                                for (String t : tokens) {
                                    if (normName.contains(t)) score += 2.6;
                                    else if (normRel.contains(t)) score += 1.2;
                                }
                            }
                            if (score <= 0.0) continue;

                            long id = idIdx >= 0 ? cursor.getLong(idIdx) : -1L;
                            String itemUri = id >= 0 ? Uri.withAppendedPath(collectionUri, String.valueOf(id)).toString() : "";
                            String mime = mimeIdx >= 0 ? cursor.getString(mimeIdx) : "";
                            if (mime == null || mime.isEmpty()) {
                                mime = mimeFromExtension(name, "application/octet-stream");
                            }
                            long size = sizeIdx >= 0 ? cursor.getLong(sizeIdx) : 0L;
                            long modSec = modIdx >= 0 ? cursor.getLong(modIdx) : 0L;

                            String snippet = "";
                            if (isReadableTextExt(ext) && size > 0 && size <= 262144L && !itemUri.isEmpty()) {
                                try (InputStream is = activity.getContentResolver().openInputStream(Uri.parse(itemUri))) {
                                    if (is != null) {
                                        String body = readBoundedUtf8(is, 32768);
                                        snippet = extractSnippet(body, tokens);
                                    }
                                } catch (Exception ignored) {
                                }
                            }

                            JSONObject obj = new JSONObject();
                            obj.put("name", name);
                            obj.put("path", "");
                            obj.put("uri", itemUri);
                            obj.put("relativePath", relPath);
                            obj.put("folder", relFolder.replaceAll("/$", ""));
                            obj.put("ext", ext);
                            obj.put("kind", kind);
                            obj.put("mimeType", mime);
                            obj.put("size", size);
                            obj.put("lastModified", modSec * 1000L);
                            obj.put("snippet", snippet);
                            obj.put("score", Math.round(score * 100.0) / 100.0);
                            obj.put("matchSource", "mediastore");
                            seenKeys.add(dedupKey);
                            matches.add(obj);
                        }
                    } catch (SecurityException ignored) {
                    } catch (Exception ignored) {
                    }
                }
            }

            Collections.sort(matches, new Comparator<JSONObject>() {
                @Override
                public int compare(JSONObject a, JSONObject b) {
                    double sa = a.optDouble("score", 0.0);
                    double sb = b.optDouble("score", 0.0);
                    int cmp = Double.compare(sb, sa);
                    if (cmp != 0) return cmp;
                    return Long.compare(b.optLong("lastModified", 0L), a.optLong("lastModified", 0L));
                }
            });

            JSONArray outArr = new JSONArray();
            int limitCount = Math.min(18, matches.size());
            for (int i = 0; i < limitCount; i++) {
                outArr.put(matches.get(i));
            }

            try {
                JSONObject res = new JSONObject();
                res.put("allFilesGranted", allFilesGranted);
                res.put("scannedFiles", scannedCount[0]);
                res.put("results", outArr);
                return res.toString();
            } catch (Exception e) {
                return "{\"allFilesGranted\":" + allFilesGranted + ",\"scannedFiles\":0,\"results\":[]}";
            }
        }

        @JavascriptInterface
        public String readDeviceTextFile(String filePathOrUri) {
            if (!checkTrustedCaller() || filePathOrUri == null || filePathOrUri.trim().isEmpty()) {
                return "";
            }
            String target = filePathOrUri.trim();
            try {
                if (target.startsWith("content://")) {
                    try (InputStream is = activity.getContentResolver().openInputStream(Uri.parse(target))) {
                        if (is == null) return "";
                        return readBoundedUtf8(is, 131072);
                    }
                }
                File extRoot = Environment.getExternalStorageDirectory();
                if (extRoot == null) return "";
                String rootCanonical = extRoot.getCanonicalPath();
                File f = new File(target);
                String targetCanonical = f.getCanonicalPath();
                if (!targetCanonical.startsWith(rootCanonical + File.separator)) {
                    return "";
                }
                if (!f.exists() || !f.isFile() || !f.canRead()) {
                    return "";
                }
                try (FileInputStream fis = new FileInputStream(f)) {
                    return readBoundedUtf8(fis, 131072);
                }
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean openDeviceFile(String filePathOrUri, String mimeType) {
            if (!checkTrustedCaller() || filePathOrUri == null || filePathOrUri.trim().isEmpty()) {
                return false;
            }
            final String target = filePathOrUri.trim();
            final String cleanMime = (mimeType != null && !mimeType.trim().isEmpty()) ? mimeType.trim() : "*/*";
            try {
                if (target.startsWith("content://")) {
                    final Uri contentUri = Uri.parse(target);
                    activity.runOnUiThread(() -> activity.openSavedUri(contentUri, cleanMime));
                    return true;
                }
                File extRoot = Environment.getExternalStorageDirectory();
                if (extRoot == null) return false;
                String rootCanonical = extRoot.getCanonicalPath();
                File f = new File(target);
                String targetCanonical = f.getCanonicalPath();
                if (!targetCanonical.startsWith(rootCanonical + File.separator) || !f.exists() || !f.isFile()) {
                    return false;
                }
                final Uri fileUri = FileProvider.getUriForFile(
                        context,
                        context.getPackageName() + ".fileprovider",
                        f
                );
                activity.runOnUiThread(() -> activity.openSavedUri(fileUri, cleanMime));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        private String sanitizeCustomRelativeFolder(String rawFolder, String mimeType) {
            String trimmed = rawFolder != null ? rawFolder.trim().replace('\\', '/') : "";
            if (trimmed.isEmpty()) {
                if (mimeType != null && mimeType.startsWith("audio/")) {
                    return "Music/VoxArt";
                }
                return "Documents/VoxArt";
            }
            String[] rawParts = trimmed.split("/");
            List<String> cleanParts = new ArrayList<>();
            for (int i = 0; i < rawParts.length; i++) {
                String seg = sanitizePathSegment(rawParts[i]);
                if (seg.isEmpty() || ".".equals(seg) || "..".equals(seg)) continue;
                if (i == 0) {
                    String normFirst = normalizeSearchText(seg);
                    if ("telechargements".equals(normFirst) || "telechargement".equals(normFirst) || "downloads".equals(normFirst)) {
                        seg = Environment.DIRECTORY_DOWNLOADS;
                    } else if ("musique".equals(normFirst) || "musiques".equals(normFirst) || "audio".equals(normFirst) || "audios".equals(normFirst)) {
                        seg = Environment.DIRECTORY_MUSIC;
                    } else if ("videos".equals(normFirst) || "video".equals(normFirst)) {
                        seg = Environment.DIRECTORY_MOVIES;
                    } else if ("images".equals(normFirst) || "image".equals(normFirst) || "galerie".equals(normFirst) || "photos".equals(normFirst)) {
                        seg = Environment.DIRECTORY_PICTURES;
                    } else if ("documents".equals(normFirst) || "document".equals(normFirst) || "docs".equals(normFirst)) {
                        seg = Environment.DIRECTORY_DOCUMENTS;
                    }
                }
                cleanParts.add(seg);
            }
            if (cleanParts.isEmpty()) {
                return mimeType != null && mimeType.startsWith("audio/") ? "Music/VoxArt" : "Documents/VoxArt";
            }
            return String.join("/", cleanParts);
        }

        private String saveBytesToCustomFolderInternal(byte[] bytes, String fileName, String mimeType, String folderRelativePath) {
            if (bytes == null) {
                return "{\"ok\":false,\"error\":\"Données vides.\"}";
            }
            try {
                String cleanMime = mimeFromExtension(fileName, mimeType);
                String safeName = sanitizePathSegment(ensureNonBinFileName(fileName, cleanMime));
                if (safeName.isEmpty()) {
                    safeName = "VoxArt_Document" + extensionFromMime(cleanMime);
                }
                String cleanFolder = sanitizeCustomRelativeFolder(folderRelativePath, cleanMime);

                // Direct filesystem write when All-Files Access is granted (or Android <= 9)
                if (hasAllFilesAccessInternal() || Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                    File extRoot = Environment.getExternalStorageDirectory();
                    if (extRoot != null) {
                        String rootCanonical = extRoot.getCanonicalPath();
                        File targetDir = new File(extRoot, cleanFolder);
                        if (!targetDir.exists()) {
                            targetDir.mkdirs();
                        }
                        File outFile = new File(targetDir, safeName);
                        String targetCanonical = outFile.getCanonicalPath();
                        if (!targetCanonical.startsWith(rootCanonical + File.separator)) {
                            return "{\"ok\":false,\"error\":\"Dossier cible non autorisé.\"}";
                        }
                        try (FileOutputStream fos = new FileOutputStream(outFile)) {
                            fos.write(bytes);
                        }
                        MediaScannerConnection.scanFile(
                                context,
                                new String[]{ outFile.getAbsolutePath() },
                                new String[]{ cleanMime },
                                null
                        );
                        String relPath = cleanFolder + "/" + safeName;
                        if (activity != null) {
                            try {
                                Uri fileUri = FileProvider.getUriForFile(
                                        context,
                                        context.getPackageName() + ".fileprovider",
                                        outFile
                                );
                                activity.recordAndNotifySavedFile(fileUri, safeName, cleanMime, relPath);
                            } catch (Exception ignored) {
                            }
                        }
                        JSONObject ok = new JSONObject();
                        ok.put("ok", true);
                        ok.put("path", outFile.getAbsolutePath());
                        ok.put("relativePath", relPath);
                        ok.put("savedLocation", relPath);
                        ok.put("mimeType", cleanMime);
                        return ok.toString();
                    }
                }

                // Scoped MediaStore fallback on Android 10+ when All-Files is not yet granted
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    String scopedRel = cleanFolder;
                    boolean isSupportedScopedRoot =
                            scopedRel.startsWith(Environment.DIRECTORY_DOWNLOADS)
                            || scopedRel.startsWith(Environment.DIRECTORY_DOCUMENTS)
                            || scopedRel.startsWith(Environment.DIRECTORY_MUSIC)
                            || scopedRel.startsWith(Environment.DIRECTORY_PICTURES)
                            || scopedRel.startsWith(Environment.DIRECTORY_MOVIES);
                    if (!isSupportedScopedRoot) {
                        scopedRel = (cleanMime.startsWith("audio/") ? Environment.DIRECTORY_MUSIC : Environment.DIRECTORY_DOCUMENTS)
                                + "/" + scopedRel;
                    }

                    Uri collection = cleanMime.startsWith("audio/")
                            ? MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                            : cleanMime.startsWith("video/")
                                ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                                : cleanMime.startsWith("image/")
                                    ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                                    : MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);

                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, cleanMime);
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, scopedRel);
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                    Uri uri = context.getContentResolver().insert(collection, values);
                    if (uri != null) {
                        try (OutputStream out = context.getContentResolver().openOutputStream(uri)) {
                            if (out == null) {
                                context.getContentResolver().delete(uri, null, null);
                                return "{\"ok\":false,\"error\":\"Flux d'écriture indisponible.\"}";
                            }
                            out.write(bytes);
                        }
                        values.clear();
                        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                        context.getContentResolver().update(uri, values, null, null);

                        String relPath = scopedRel + "/" + safeName;
                        if (activity != null) {
                            activity.recordAndNotifySavedFile(uri, safeName, cleanMime, relPath);
                        }
                        JSONObject ok = new JSONObject();
                        ok.put("ok", true);
                        ok.put("path", "");
                        ok.put("uri", uri.toString());
                        ok.put("relativePath", relPath);
                        ok.put("savedLocation", relPath);
                        ok.put("mimeType", cleanMime);
                        return ok.toString();
                    }
                }

                String savedLabel = writeStreamToStorage(null, bytes, safeName, cleanMime, "downloads", cleanFolder);
                JSONObject ok = new JSONObject();
                ok.put("ok", true);
                ok.put("path", "");
                ok.put("relativePath", savedLabel);
                ok.put("savedLocation", savedLabel);
                ok.put("mimeType", cleanMime);
                return ok.toString();
            } catch (Exception e) {
                try {
                    JSONObject err = new JSONObject();
                    err.put("ok", false);
                    err.put("error", e.getMessage() != null ? e.getMessage() : "Erreur d'écriture.");
                    return err.toString();
                } catch (Exception ignored) {
                    return "{\"ok\":false,\"error\":\"Erreur d'écriture.\"}";
                }
            }
        }

        @JavascriptInterface
        public String saveTextToCustomFolder(String textContent, String fileName, String folderRelativePath) {
            if (!checkTrustedCaller()) {
                return "{\"ok\":false,\"error\":\"Origine non autorisée.\"}";
            }
            byte[] bytes = (textContent != null ? textContent : "").getBytes(StandardCharsets.UTF_8);
            String targetName = (fileName != null && !fileName.trim().isEmpty()) ? fileName.trim() : "VoxArt_Note.txt";
            if (!targetName.contains(".")) {
                targetName = targetName + ".txt";
            }
            return saveBytesToCustomFolderInternal(bytes, targetName, "text/plain; charset=utf-8", folderRelativePath);
        }

        @JavascriptInterface
        public String saveBase64ToCustomFolder(String base64Data, String fileName, String mimeType, String folderRelativePath) {
            if (!checkTrustedCaller()) {
                return "{\"ok\":false,\"error\":\"Origine non autorisée.\"}";
            }
            if (base64Data == null || base64Data.trim().isEmpty()) {
                return "{\"ok\":false,\"error\":\"Contenu vide.\"}";
            }
            String cleanBase64 = base64Data;
            int commaIdx = base64Data.indexOf(",");
            if (commaIdx >= 0) {
                cleanBase64 = base64Data.substring(commaIdx + 1);
            }
            byte[] bytes = Base64.decode(cleanBase64, Base64.DEFAULT);
            return saveBytesToCustomFolderInternal(bytes, fileName, mimeType, folderRelativePath);
        }

        @JavascriptInterface
        public boolean openLastSavedFile() {
            if (!checkTrustedCaller()) return false;
            final Uri uri = activity.lastSavedUri;
            final String mime = activity.lastSavedMime;
            if (uri == null) return false;
            activity.runOnUiThread(() -> activity.openSavedUri(uri, mime));
            return true;
        }

        @JavascriptInterface
        public boolean haptic(String type) {
            if (!checkTrustedCaller()) return false;
            activity.performHaptic(type);
            return true;
        }

        @JavascriptInterface
        public boolean setKeepScreenOn(final boolean enabled) {
            if (!checkTrustedCaller()) return false;
            activity.runOnUiThread(() -> {
                Window w = activity.getWindow();
                if (w == null) return;
                if (enabled) {
                    w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    w.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
            return true;
        }

        @JavascriptInterface
        public void updateMediaPlayback(String title, String subtitle, boolean isPlaying) {
            if (!checkTrustedCaller()) return;
            activity.isMediaPlaybackActive = isPlaying;
            try {
                Intent i = new Intent(activity, VoxArtMediaService.class);
                i.setAction(VoxArtMediaService.ACTION_UPDATE);
                i.putExtra(VoxArtMediaService.EXTRA_TITLE, title != null ? title : "VoxArt Studio");
                i.putExtra(VoxArtMediaService.EXTRA_SUBTITLE, subtitle != null ? subtitle : "Lecture audio");
                i.putExtra(VoxArtMediaService.EXTRA_PLAYING, isPlaying);
                if (isPlaying && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    ContextCompat.startForegroundService(activity, i);
                } else {
                    activity.startService(i);
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void stopMediaPlayback() {
            if (!checkTrustedCaller()) return;
            activity.isMediaPlaybackActive = false;
            try {
                Intent i = new Intent(activity, VoxArtMediaService.class);
                i.setAction(VoxArtMediaService.ACTION_STOP);
                activity.startService(i);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public boolean canUseAppLock() {
            if (!checkTrustedCaller()) return false;
            return activity.canUseDeviceLockInternal();
        }

        @JavascriptInterface
        public boolean isAppLockEnabled() {
            if (!checkTrustedCaller()) return false;
            return activity.isAppLockEnabledInternal();
        }

        @JavascriptInterface
        public boolean setAppLockEnabled(boolean enabled) {
            if (!checkTrustedCaller()) return false;
            if (enabled && !activity.canUseDeviceLockInternal()) {
                return false;
            }
            activity.getNativePrefs().edit().putBoolean(PREF_APP_LOCK, enabled).apply();
            if (!enabled) {
                activity.appLockUnlocked = true;
                activity.showAppLockOverlay(false);
            }
            return true;
        }

        @JavascriptInterface
        public void authenticateNow() {
            if (!checkTrustedCaller()) return;
            activity.triggerBiometricOrCredentialPrompt("Confirmer votre identité");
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

    private void cleanupOldIncomingShares() {
        new Thread(() -> {
            try {
                File root = new File(getCacheDir(), "incoming_shares");
                if (!root.exists()) return;
                long cutoff = System.currentTimeMillis() - (60L * 60L * 1000L);
                File[] children = root.listFiles();
                if (children == null) return;
                for (File child : children) {
                    if (child.lastModified() < cutoff) {
                        deleteRecursively(child);
                    }
                }
            } catch (Exception ignored) {
            }
        }).start();
    }

    private static void deleteRecursively(File target) {
        if (target == null || !target.exists()) return;
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursively(child);
                }
            }
        }
        target.delete();
    }

    private void notifyWebViewIncomingShare() {
        if (webView == null || !pageLoadedOnce || !trustedOriginActive) return;
        webView.post(() -> {
            if (trustedOriginActive && pendingShareMetaJson != null) {
                webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('voxart-android-share'));",
                        null
                );
            }
        });
    }

    private void clearPendingShareInternal(String shareId) {
        if (shareId != null && !shareId.isEmpty() && !shareId.equals(pendingShareId)) {
            return;
        }
        String toDelete = pendingShareId;
        pendingShareMetaJson = null;
        pendingShareId = null;
        pendingShareFiles.clear();
        if (toDelete != null && !toDelete.isEmpty()) {
            String safeId = toDelete.replaceAll("[^a-zA-Z0-9_-]", "");
            if (!safeId.isEmpty()) {
                File dir = new File(new File(getCacheDir(), "incoming_shares"), safeId);
                new Thread(() -> deleteRecursively(dir)).start();
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void handleIncomingIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (action == null) return;

        final String source;
        if (Intent.ACTION_VIEW.equals(action)) {
            Uri data = intent.getData();
            if (data == null) return;
            String scheme = data.getScheme() != null ? data.getScheme().toLowerCase() : "";
            if ("http".equals(scheme) || "https".equals(scheme)) {
                return;
            }
            source = "open_with";
        } else if (Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            source = "share_target";
        } else {
            return;
        }

        final Set<Uri> uris = new LinkedHashSet<>();
        if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
            uris.add(intent.getData());
        } else if (Intent.ACTION_SEND.equals(action)) {
            Uri singleStream = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                    ? intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class)
                    : intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (singleStream != null) {
                uris.add(singleStream);
            }
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> streams = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                    ? intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class)
                    : intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (streams != null) {
                for (Uri u : streams) {
                    if (u != null) uris.add(u);
                }
            }
        }

        ClipData clipData = intent.getClipData();
        String clipText = null;
        if (clipData != null) {
            for (int i = 0; i < clipData.getItemCount(); i++) {
                ClipData.Item item = clipData.getItemAt(i);
                if (item == null) continue;
                if (item.getUri() != null) {
                    uris.add(item.getUri());
                } else if (clipText == null && item.getText() != null) {
                    clipText = item.getText().toString();
                }
            }
        }

        CharSequence extraTitle = intent.getCharSequenceExtra(Intent.EXTRA_TITLE);
        if (extraTitle == null) {
            extraTitle = intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT);
        }
        CharSequence extraText = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        final String title = extraTitle != null ? extraTitle.toString() : "";
        final String text = extraText != null ? extraText.toString() : (clipText != null ? clipText : "");
        final String intentMime = cleanBaseMime(intent.getType());

        if (uris.isEmpty() && title.trim().isEmpty() && text.trim().isEmpty()) {
            return;
        }

        new Thread(() -> {
            String shareId = UUID.randomUUID().toString().replace("-", "");
            File shareDir = new File(new File(getCacheDir(), "incoming_shares"), shareId);
            if (!shareDir.exists()) {
                shareDir.mkdirs();
            }

            Map<String, File> newFiles = new ConcurrentHashMap<>();
            JSONArray filesArray = new JSONArray();

            for (Uri uri : uris) {
                try {
                    String displayName = queryUriDisplayName(uri);
                    String resolvedMime = cleanBaseMime(getContentResolver().getType(uri));
                    if ("application/octet-stream".equals(resolvedMime) && !"application/octet-stream".equals(intentMime)) {
                        resolvedMime = intentMime;
                    }
                    if (displayName == null || displayName.trim().isEmpty()) {
                        String ext = extensionFromMime(resolvedMime);
                        displayName = "fichier_partage" + ext;
                    } else if (!displayName.contains(".")) {
                        String ext = extensionFromMime(resolvedMime);
                        if (!ext.isEmpty()) {
                            displayName = displayName + ext;
                        }
                    }
                    resolvedMime = mimeFromExtension(displayName, resolvedMime);
                    String safeName = sanitizePathSegment(displayName);
                    if (safeName.isEmpty()) {
                        safeName = "fichier_partage" + extensionFromMime(resolvedMime);
                    }

                    String fileId = UUID.randomUUID().toString().replace("-", "");
                    File destFile = new File(shareDir, fileId + "_" + safeName);
                    long written = 0L;
                    try (InputStream is = getContentResolver().openInputStream(uri);
                         FileOutputStream fos = new FileOutputStream(destFile)) {
                        if (is == null) continue;
                        byte[] buf = new byte[65536];
                        int read;
                        while ((read = is.read(buf)) != -1) {
                            fos.write(buf, 0, read);
                            written += read;
                        }
                    }

                    if (written <= 0L && !destFile.exists()) continue;

                    newFiles.put(fileId, destFile);
                    JSONObject fileMeta = new JSONObject();
                    fileMeta.put("id", fileId);
                    fileMeta.put("name", safeName);
                    fileMeta.put("mime", resolvedMime);
                    fileMeta.put("size", written);
                    filesArray.put(fileMeta);
                } catch (Exception e) {
                    // Ignore unreadable individual URIs and continue processing remaining items
                }
            }

            if (filesArray.length() == 0 && title.trim().isEmpty() && text.trim().isEmpty()) {
                deleteRecursively(shareDir);
                return;
            }

            try {
                JSONObject meta = new JSONObject();
                meta.put("id", shareId);
                meta.put("source", source);
                meta.put("title", title);
                meta.put("text", text);
                meta.put("files", filesArray);

                clearPendingShareInternal(null);
                pendingShareFiles.putAll(newFiles);
                pendingShareId = shareId;
                pendingShareMetaJson = meta.toString();

                runOnUiThread(this::notifyWebViewIncomingShare);
            } catch (Exception e) {
                deleteRecursively(shareDir);
            }
        }).start();
    }

    private String queryUriDisplayName(Uri uri) {
        if (uri == null) return null;
        if ("file".equalsIgnoreCase(uri.getScheme())) {
            return uri.getLastPathSegment();
        }
        try (Cursor cursor = getContentResolver().query(
                uri,
                new String[]{ OpenableColumns.DISPLAY_NAME },
                null,
                null,
                null
        )) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    return cursor.getString(idx);
                }
            }
        } catch (Exception ignored) {
        }
        return uri.getLastPathSegment();
    }

    public static class IncomingShareInterface {
        private final MainActivity activity;

        IncomingShareInterface(MainActivity activity) {
            this.activity = activity;
        }

        private boolean checkTrustedCaller() {
            return activity != null && activity.trustedOriginActive;
        }

        @JavascriptInterface
        public String getPendingShareMeta() {
            if (!checkTrustedCaller()) return "";
            String json = activity.pendingShareMetaJson;
            return json != null ? json : "";
        }

        @JavascriptInterface
        public String readShareFileChunk(String fileId, long offset, int length) {
            if (!checkTrustedCaller() || fileId == null || offset < 0 || length <= 0) {
                return "";
            }
            File target = activity.pendingShareFiles.get(fileId);
            if (target == null || !target.exists()) {
                return "";
            }
            long fileLen = target.length();
            if (offset >= fileLen) {
                return "";
            }
            int safeLen = Math.min(length, 1024 * 1024);
            int toRead = (int) Math.min(safeLen, fileLen - offset);
            try (RandomAccessFile raf = new RandomAccessFile(target, "r")) {
                raf.seek(offset);
                byte[] buf = new byte[toRead];
                int read = raf.read(buf, 0, toRead);
                if (read <= 0) return "";
                return Base64.encodeToString(buf, 0, read, Base64.NO_WRAP);
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void clearPendingShare(String shareId) {
            if (!checkTrustedCaller()) return;
            activity.clearPendingShareInternal(shareId);
        }
    }

    private void checkAndRequestPermissions() {
        List<String> needed = new ArrayList<>();
        needed.add(Manifest.permission.RECORD_AUDIO);
        needed.add(Manifest.permission.MODIFY_AUDIO_SETTINGS);
        needed.add(Manifest.permission.CAMERA);
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P) {
            needed.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
        }
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.S_V2) {
            needed.add(Manifest.permission.READ_EXTERNAL_STORAGE);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
            needed.add(Manifest.permission.READ_MEDIA_AUDIO);
            needed.add(Manifest.permission.READ_MEDIA_VIDEO);
            needed.add(Manifest.permission.READ_MEDIA_IMAGES);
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
        if (requestCode == CONFIRM_CREDENTIALS_REQUEST_CODE) {
            if (resultCode == Activity.RESULT_OK) {
                appLockUnlocked = true;
                showAppLockOverlay(false);
                performHaptic("success");
            }
            return;
        }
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
