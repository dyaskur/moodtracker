package com.yaskur.moodtracker;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;

/** Quick-action shortcuts to jump straight into mood, meds, sleep, or today's note. */
public final class QuickActionsWidget extends AppWidgetProvider {
    private static final int[] CHIP_BGS = {
            R.id.action_mood_bg, R.id.action_meds_bg, R.id.action_sleep_bg, R.id.action_note_bg
    };
    private static final int[] CHIP_ICONS = {
            R.id.action_mood_icon, R.id.action_meds_icon, R.id.action_sleep_icon, R.id.action_note_icon
    };
    private static final int[] CHIP_LABELS = {
            R.id.action_mood_lbl, R.id.action_meds_lbl, R.id.action_sleep_lbl, R.id.action_note_lbl
    };

    static boolean refresh(Context context, AppWidgetManager manager) {
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, QuickActionsWidget.class));
        if (ids.length == 0) return false;
        for (int id : ids) draw(context, manager, id, manager.getAppWidgetOptions(id));
        return true;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) draw(context, manager, id, manager.getAppWidgetOptions(id));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        draw(context, manager, id, options);
    }

    static RemoteViews buildViews(Context context, Bundle options) {
        int minWidth = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int minHeight = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        int layout;
        boolean compact = false;
        if (minWidth > 0 && minWidth < 180 && minHeight >= 95) {
            layout = R.layout.quick_actions_grid_widget;
        } else if ((minHeight > 0 && minHeight < 64) || (minWidth > 0 && minWidth < 180)) {
            layout = R.layout.quick_actions_compact_widget;
            compact = true;
        } else {
            layout = R.layout.quick_actions_widget;
        }
        WidgetStore.ThemeSpec theme = WidgetStore.themeSpec(context);
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        WidgetStore.applyColorFilter(views, R.id.card_bg, theme, theme.light.card, theme.dark.card);
        for (int bg : CHIP_BGS) WidgetStore.applyColorFilter(views, bg, theme, theme.light.chip, theme.dark.chip);
        for (int icon : CHIP_ICONS) WidgetStore.applyColorFilter(views, icon, theme, theme.light.accent, theme.dark.accent);
        if (!compact) {
            for (int label : CHIP_LABELS) WidgetStore.applyTextColor(views, label, theme, theme.light.text, theme.dark.text);
        }
        views.setOnClickPendingIntent(R.id.action_mood, WidgetStore.openIntent(context, "starmood://open/mood", 401));
        views.setOnClickPendingIntent(R.id.action_meds, WidgetStore.openIntent(context, "starmood://open/meds", 402));
        views.setOnClickPendingIntent(R.id.action_sleep, WidgetStore.openIntent(context, "starmood://open/sleep", 403));
        views.setOnClickPendingIntent(R.id.action_note, WidgetStore.openIntent(context, "starmood://open/note", 404));
        return views;
    }

    private static void draw(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, buildViews(context, options));
    }
}
