package com.yaskur.moodtracker.wear;

import android.app.PendingIntent;
import android.content.Intent;
import androidx.wear.watchface.complications.data.ComplicationData;
import androidx.wear.watchface.complications.data.ComplicationType;
import androidx.wear.watchface.complications.data.PlainComplicationText;
import androidx.wear.watchface.complications.data.ShortTextComplicationData;
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceService;
import androidx.wear.watchface.complications.datasource.ComplicationRequest;

/** A static shortcut keeps journal data off the watch face. */
public final class CheckinShortcut extends ComplicationDataSourceService {
    @Override public ComplicationData getPreviewData(ComplicationType type) {
        if (type != ComplicationType.SHORT_TEXT) return null;
        return new ShortTextComplicationData.Builder(
                new PlainComplicationText.Builder(getString(R.string.shortcut)).build(),
                new PlainComplicationText.Builder(getString(R.string.checkin)).build())
                .setTapAction(PendingIntent.getActivity(this, 0, new Intent(this, WatchActivity.class),
                        PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build();
    }

    @Override public void onComplicationRequest(ComplicationRequest request, ComplicationRequestListener listener) {
        try {
            listener.onComplicationData(getPreviewData(request.getComplicationType()));
        } catch (android.os.RemoteException ignored) {
            // The watch face disconnected during the request.
        }
    }
}
