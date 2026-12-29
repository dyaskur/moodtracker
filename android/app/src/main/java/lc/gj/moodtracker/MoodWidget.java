package lc.gj.moodtracker;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

public final class MoodWidget extends AppWidgetProvider {
    private static final int[] BEANS = {R.id.bean1, R.id.bean2, R.id.bean3, R.id.bean4, R.id.bean5};

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.mood_widget);
        for (int i = 0; i < BEANS.length; i++) {
            int mood = i + 1;
            Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("moodtracker://checkin/" + mood),
                    context, MainActivity.class);
            views.setOnClickPendingIntent(BEANS[i], PendingIntent.getActivity(context, mood,
                    open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        }
        manager.updateAppWidget(ids, views);
    }
}
