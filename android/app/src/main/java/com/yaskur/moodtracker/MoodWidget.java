package com.yaskur.moodtracker;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public final class MoodWidget extends AppWidgetProvider {
    private static final int[] BEANS = {R.id.bean1, R.id.bean2, R.id.bean3, R.id.bean4, R.id.bean5};

    /** Kept for backward compatibility; updates shared store and refreshes all widgets. */
    static void show(Context context, String date, int mood) {
        WidgetStore.saveLegacy(context, date, mood);
    }

    static boolean refresh(Context context, AppWidgetManager manager) {
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, MoodWidget.class));
        if (ids.length == 0) return false;
        draw(context, manager, ids);
        return true;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        draw(context, manager, ids);
        WidgetStore.scheduleMidnightRefresh(context);
    }

    /** Also receives the midnight refresh alarm and changes of the phone's clock or time zone. */
    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (action == null
                || WidgetStore.ACTION_REFRESH.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            WidgetStore.refreshAll(context);
        }
    }

    private static void draw(Context context, AppWidgetManager manager, int[] ids) {
        String today = WidgetStore.today();
        boolean logged = WidgetStore.isTodayLogged(context, today);
        int shown = WidgetStore.shownMood(context, today);
        WidgetStore.ThemeSpec theme = WidgetStore.themeSpec(context);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.mood_widget);
        WidgetStore.applyColorFilter(views, R.id.card_bg, theme, theme.light.card, theme.dark.card);
        WidgetStore.applyTextColor(views, R.id.title, theme, theme.light.text, theme.dark.text);
        views.setTextViewText(R.id.title, context.getString(logged ? WidgetStore.TODAY_LABELS[shown] : R.string.widget_0));
        for (int i = 0; i < BEANS.length; i++) {
            int mood = i + 1;
            views.setImageViewResource(BEANS[i], WidgetStore.beanRes(context, mood));
            views.setInt(BEANS[i], "setImageAlpha", shown == 0 || shown == mood ? 255 : 70);
            views.setOnClickPendingIntent(BEANS[i], WidgetStore.openIntent(context, "starmood://checkin/" + mood, mood));
        }
        manager.updateAppWidget(ids, views);
    }
}
