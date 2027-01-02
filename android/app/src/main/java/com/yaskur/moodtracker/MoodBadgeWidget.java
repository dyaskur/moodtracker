package com.yaskur.moodtracker;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;

/** Compact 1×1 or 2×1 tile showing today's mood icon or a prompt to check in. */
public final class MoodBadgeWidget extends AppWidgetProvider {
    static boolean refresh(Context context, AppWidgetManager manager) {
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, MoodBadgeWidget.class));
        if (ids.length == 0) return false;
        for (int id : ids) draw(context, manager, id, manager.getAppWidgetOptions(id));
        return true;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) draw(context, manager, id, manager.getAppWidgetOptions(id));
        WidgetStore.scheduleMidnightRefresh(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        draw(context, manager, id, options);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            WidgetStore.refreshAll(context);
        }
    }

    static RemoteViews buildViews(Context context, Bundle options) {
        int minWidth = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        boolean wide = minWidth >= 110;
        String today = WidgetStore.today();
        boolean logged = WidgetStore.isTodayLogged(context, today);
        int shown = WidgetStore.shownMood(context, today);
        WidgetStore.ThemeSpec theme = WidgetStore.themeSpec(context);
        WidgetStore.Palette palette = theme.active;

        RemoteViews views = new RemoteViews(context.getPackageName(),
                wide ? R.layout.mood_badge_wide_widget : R.layout.mood_badge_widget);
        WidgetStore.applyColorFilter(views, R.id.card_bg, theme, theme.light.card, theme.dark.card);
        WidgetStore.applyTextColor(views, R.id.badge_label, theme, theme.light.text, theme.dark.text);
        if (wide) WidgetStore.applyTextColor(views, R.id.badge_title, theme, theme.light.muted, theme.dark.muted);

        if (logged && shown > 0) {
            views.setImageViewResource(R.id.badge_icon, WidgetStore.beanRes(context, shown));
            views.setTextViewText(R.id.badge_label, context.getString(WidgetStore.MOOD_LABELS[shown]));
        } else if (logged) {
            views.setImageViewBitmap(R.id.badge_icon, WidgetStore.checkBadgeBitmap(palette.accent, palette.onAccent));
            views.setTextViewText(R.id.badge_label, context.getString(R.string.widget_logged_short));
        } else {
            views.setImageViewBitmap(R.id.badge_icon, WidgetStore.promptStarBitmap(palette.chip, palette.accent));
            views.setTextViewText(R.id.badge_label, context.getString(R.string.widget_checkin_short));
        }
        views.setOnClickPendingIntent(R.id.badge_root, WidgetStore.openIntent(context, "starmood://open/mood", 100));
        return views;
    }

    private static void draw(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, buildViews(context, options));
    }
}
