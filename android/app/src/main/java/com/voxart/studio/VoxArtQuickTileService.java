package com.voxart.studio;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * Tuile rapide Android (volet des réglages rapides) permettant d'ouvrir VoxArt Studio
 * directement dans la Bibliothèque ou le Studio depuis n'importe quel écran du téléphone.
 */
public class VoxArtQuickTileService extends TileService {

    @Override
    public void onStartListening() {
        super.onStartListening();
        Tile tile = getQsTile();
        if (tile != null) {
            tile.setState(Tile.STATE_INACTIVE);
            tile.setLabel(getString(R.string.quick_tile_label));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                tile.setSubtitle("Studio & Bibliothèque");
            }
            tile.updateTile();
        }
    }

    @Override
    public void onClick() {
        super.onClick();
        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        launchIntent.putExtra(VoxArtQuickWidgetProvider.EXTRA_TARGET_HASH, "#/tts");

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                PendingIntent pi = PendingIntent.getActivity(
                        this,
                        9101,
                        launchIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                startActivityAndCollapse(pi);
            } else {
                startActivityAndCollapse(launchIntent);
            }
        } catch (Exception ignored) {
            try {
                startActivity(launchIntent);
            } catch (Exception ignored2) {
            }
        }
    }
}
