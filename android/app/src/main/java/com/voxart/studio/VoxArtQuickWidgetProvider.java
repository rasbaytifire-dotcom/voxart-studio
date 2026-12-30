package com.voxart.studio;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;

public class VoxArtQuickWidgetProvider extends AppWidgetProvider {

    public static final String EXTRA_TARGET_HASH = "com.voxart.studio.EXTRA_TARGET_HASH";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_voxart_quick);

            bindShortcut(context, views, R.id.widget_btn_home, "#/", 100 + appWidgetId * 10);
            bindShortcut(context, views, R.id.widget_btn_library, "#/bibliotheque", 101 + appWidgetId * 10);
            bindShortcut(context, views, R.id.widget_btn_vocal, "#/vocal/studio", 102 + appWidgetId * 10);
            bindShortcut(context, views, R.id.widget_btn_dubbing, "#/video/doublage", 103 + appWidgetId * 10);
            bindShortcut(context, views, R.id.widget_btn_slam, "#/slam-poesie", 104 + appWidgetId * 10);
            bindShortcut(context, views, R.id.widget_btn_writings, "#/livre-ecrits", 105 + appWidgetId * 10);
            bindShortcut(context, views, R.id.widget_btn_keman, "#/ia/assistant", 106 + appWidgetId * 10);
            bindShortcut(context, views, R.id.widget_btn_rhythm, "#/musique/rythmes", 107 + appWidgetId * 10);

            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }

    private static void bindShortcut(
            Context context,
            RemoteViews views,
            int viewId,
            String targetHash,
            int requestCode
    ) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_MAIN);
        intent.addCategory(Intent.CATEGORY_LAUNCHER);
        intent.putExtra(EXTRA_TARGET_HASH, targetHash);
        intent.setFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(context, requestCode, intent, flags);
        views.setOnClickPendingIntent(viewId, pendingIntent);
    }
}
