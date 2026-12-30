package com.voxart.studio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;

/**
 * Service de lecture en arrière-plan utilisant MediaSession + Notification.MediaStyle natifs
 * afin d'afficher les contrôles Play/Pause/Précédent/Suivant sur l'écran verrouillé et le volet.
 */
public class VoxArtMediaService extends Service {

    public static final String CHANNEL_ID = "voxart_media_playback";
    public static final int NOTIFICATION_ID = 4201;

    public static final String ACTION_UPDATE = "com.voxart.studio.media.UPDATE";
    public static final String ACTION_PLAY_PAUSE = "com.voxart.studio.media.PLAY_PAUSE";
    public static final String ACTION_PREV = "com.voxart.studio.media.PREV";
    public static final String ACTION_NEXT = "com.voxart.studio.media.NEXT";
    public static final String ACTION_STOP = "com.voxart.studio.media.STOP";

    public static final String EXTRA_TITLE = "extra_title";
    public static final String EXTRA_SUBTITLE = "extra_subtitle";
    public static final String EXTRA_PLAYING = "extra_playing";

    private MediaSession mediaSession;
    private String currentTitle = "VoxArt Studio";
    private String currentSubtitle = "Lecture audio";
    private boolean isPlaying = false;

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel();
        mediaSession = new MediaSession(this, "VoxArtMediaSession");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                MainActivity.dispatchMediaControlFromService("play");
            }

            @Override
            public void onPause() {
                MainActivity.dispatchMediaControlFromService("pause");
            }

            @Override
            public void onSkipToNext() {
                MainActivity.dispatchMediaControlFromService("next");
            }

            @Override
            public void onSkipToPrevious() {
                MainActivity.dispatchMediaControlFromService("prev");
            }

            @Override
            public void onStop() {
                MainActivity.dispatchMediaControlFromService("stop");
                stopSelfSafe();
            }
        });
        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }
        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            MainActivity.dispatchMediaControlFromService("stop");
            stopSelfSafe();
            return START_NOT_STICKY;
        } else if (ACTION_PLAY_PAUSE.equals(action)) {
            MainActivity.dispatchMediaControlFromService("toggle");
            isPlaying = !isPlaying;
            updateSessionAndNotification();
            return START_STICKY;
        } else if (ACTION_PREV.equals(action)) {
            MainActivity.dispatchMediaControlFromService("prev");
            return START_STICKY;
        } else if (ACTION_NEXT.equals(action)) {
            MainActivity.dispatchMediaControlFromService("next");
            return START_STICKY;
        } else if (ACTION_UPDATE.equals(action)) {
            String t = intent.getStringExtra(EXTRA_TITLE);
            String s = intent.getStringExtra(EXTRA_SUBTITLE);
            currentTitle = (t != null && !t.trim().isEmpty()) ? t.trim() : "VoxArt Studio";
            currentSubtitle = (s != null && !s.trim().isEmpty()) ? s.trim() : "Lecture audio";
            isPlaying = intent.getBooleanExtra(EXTRA_PLAYING, false);
            updateSessionAndNotification();
            return START_STICKY;
        }
        return START_NOT_STICKY;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL_ID,
                        getString(R.string.media_channel_name),
                        NotificationManager.IMPORTANCE_LOW
                );
                ch.setDescription("Contrôles de lecture audio VoxArt sur l'écran verrouillé");
                ch.setShowBadge(false);
                ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                nm.createNotificationChannel(ch);
            }
        }
    }

    private void updateSessionAndNotification() {
        if (mediaSession == null) return;

        long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_NEXT
                | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                | PlaybackState.ACTION_STOP;
        int state = isPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
        mediaSession.setPlaybackState(
                new PlaybackState.Builder()
                        .setActions(actions)
                        .setState(state, PlaybackState.PLAYBACK_POSITION_UNKNOWN, isPlaying ? 1.0f : 0f)
                        .build()
        );
        mediaSession.setMetadata(
                new MediaMetadata.Builder()
                        .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
                        .putString(MediaMetadata.METADATA_KEY_ARTIST, currentSubtitle)
                        .putString(MediaMetadata.METADATA_KEY_ALBUM, "VoxArt Studio")
                        .build()
        );

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
                this,
                4200,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent prevPi = serviceActionPendingIntent(ACTION_PREV, 4201);
        PendingIntent togglePi = serviceActionPendingIntent(ACTION_PLAY_PAUSE, 4202);
        PendingIntent nextPi = serviceActionPendingIntent(ACTION_NEXT, 4203);
        PendingIntent stopPi = serviceActionPendingIntent(ACTION_STOP, 4204);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        int toggleIcon = isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play;
        String toggleLabel = isPlaying ? "Pause" : "Lire";

        Notification notification = builder
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(currentTitle)
                .setContentText(currentSubtitle)
                .setContentIntent(contentPi)
                .setDeleteIntent(stopPi)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(isPlaying)
                .setOnlyAlertOnce(true)
                .addAction(new Notification.Action.Builder(
                        android.R.drawable.ic_media_previous,
                        "Précédent",
                        prevPi
                ).build())
                .addAction(new Notification.Action.Builder(
                        toggleIcon,
                        toggleLabel,
                        togglePi
                ).build())
                .addAction(new Notification.Action.Builder(
                        android.R.drawable.ic_media_next,
                        "Suivant",
                        nextPi
                ).build())
                .addAction(new Notification.Action.Builder(
                        android.R.drawable.ic_menu_close_clear_cancel,
                        "Fermer",
                        stopPi
                ).build())
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(mediaSession.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2))
                .build();

        try {
            if (isPlaying) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(
                            NOTIFICATION_ID,
                            notification,
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    );
                } else {
                    startForeground(NOTIFICATION_ID, notification);
                }
            } else {
                stopForeground(false);
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.notify(NOTIFICATION_ID, notification);
                }
            }
        } catch (Exception ignored) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(NOTIFICATION_ID, notification);
            }
        }
    }

    private PendingIntent serviceActionPendingIntent(String action, int requestCode) {
        Intent i = new Intent(this, VoxArtMediaService.class);
        i.setAction(action);
        return PendingIntent.getService(
                this,
                requestCode,
                i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void stopSelfSafe() {
        try {
            stopForeground(true);
        } catch (Exception ignored) {
        }
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(NOTIFICATION_ID);
            }
        } catch (Exception ignored) {
        }
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.release();
            } catch (Exception ignored) {
            }
            mediaSession = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
