package com.yaskur.moodtracker;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.util.List;

/** 7-day mood strip at 4×1, expanding into a 28-day (4-week) grid when resized taller. */
public final class MoodStripWidget extends AppWidgetProvider {
    private static final int[] DAY_COLS = {
            R.id.day_col_0, R.id.day_col_1, R.id.day_col_2, R.id.day_col_3,
            R.id.day_col_4, R.id.day_col_5, R.id.day_col_6
    };
    private static final int[] DAY_LABELS = {
            R.id.day_lbl_0, R.id.day_lbl_1, R.id.day_lbl_2, R.id.day_lbl_3,
            R.id.day_lbl_4, R.id.day_lbl_5, R.id.day_lbl_6
    };
    private static final int[] DAY_IMGS = {
            R.id.day_img_0, R.id.day_img_1, R.id.day_img_2, R.id.day_img_3,
            R.id.day_img_4, R.id.day_img_5, R.id.day_img_6
    };
    private static final int[] WD_HEADERS = {
            R.id.wd_0, R.id.wd_1, R.id.wd_2, R.id.wd_3, R.id.wd_4, R.id.wd_5, R.id.wd_6
    };
    private static final int[] CELLS = {
            R.id.cell_0, R.id.cell_1, R.id.cell_2, R.id.cell_3, R.id.cell_4, R.id.cell_5, R.id.cell_6,
            R.id.cell_7, R.id.cell_8, R.id.cell_9, R.id.cell_10, R.id.cell_11, R.id.cell_12, R.id.cell_13,
            R.id.cell_14, R.id.cell_15, R.id.cell_16, R.id.cell_17, R.id.cell_18, R.id.cell_19, R.id.cell_20,
            R.id.cell_21, R.id.cell_22, R.id.cell_23, R.id.cell_24, R.id.cell_25, R.id.cell_26, R.id.cell_27
    };

    static boolean refresh(Context context, AppWidgetManager manager) {
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, MoodStripWidget.class));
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
        int minHeight = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        String today = WidgetStore.today();
        WidgetStore.ThemeSpec theme = WidgetStore.themeSpec(context);
        if (minHeight >= 105) return buildMonthViews(context, today, theme);
        return buildWeekViews(context, today, theme);
    }

    private static RemoteViews buildWeekViews(Context context, String today, WidgetStore.ThemeSpec theme) {
        List<WidgetStore.DayItem> days = WidgetStore.historyForDays(context, today, 7);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.mood_strip_week_widget);
        WidgetStore.applyColorFilter(views, R.id.card_bg, theme, theme.light.card, theme.dark.card);
        WidgetStore.applyColorFilter(views, R.id.today_pill_bg, theme, theme.light.chip, theme.dark.chip);
        Bitmap loggedBmp = WidgetStore.checkBadgeBitmap(theme.active.accent, theme.active.onAccent);
        for (int i = 0; i < DAY_COLS.length && i < days.size(); i++) {
            WidgetStore.DayItem day = days.get(i);
            String desc = descriptionFor(context, day);
            views.setTextViewText(DAY_LABELS[i], day.weekday);
            if (day.isToday) WidgetStore.applyTextColor(views, DAY_LABELS[i], theme, theme.light.text, theme.dark.text);
            else WidgetStore.applyTextColor(views, DAY_LABELS[i], theme, theme.light.muted, theme.dark.muted);
            bindDayIcon(context, views, DAY_IMGS[i], day, theme, loggedBmp);
            views.setContentDescription(DAY_IMGS[i], desc);
            views.setContentDescription(DAY_COLS[i], desc);
            views.setOnClickPendingIntent(DAY_COLS[i],
                    WidgetStore.openIntent(context, "starmood://open/day/" + day.date, 300 + i));
        }
        return views;
    }

    private static RemoteViews buildMonthViews(Context context, String today, WidgetStore.ThemeSpec theme) {
        List<WidgetStore.DayItem> days = WidgetStore.historyForDays(context, today, 28);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.mood_strip_month_widget);
        WidgetStore.applyColorFilter(views, R.id.card_bg, theme, theme.light.card, theme.dark.card);
        WidgetStore.applyColorFilter(views, R.id.today_pill_bg, theme, theme.light.chip, theme.dark.chip);
        WidgetStore.applyTextColor(views, R.id.strip_title, theme, theme.light.text, theme.dark.text);
        WidgetStore.applyTextColor(views, R.id.strip_count, theme, theme.light.muted, theme.dark.muted);
        int logged = 0;
        for (WidgetStore.DayItem d : days) if (d.logged) logged++;
        views.setTextViewText(R.id.strip_count, logged + "/28");
        for (int i = 0; i < WD_HEADERS.length && i < days.size(); i++) {
            views.setTextViewText(WD_HEADERS[i], days.get(i).weekday);
            if (i == WD_HEADERS.length - 1) WidgetStore.applyTextColor(views, WD_HEADERS[i], theme, theme.light.text, theme.dark.text);
            else WidgetStore.applyTextColor(views, WD_HEADERS[i], theme, theme.light.muted, theme.dark.muted);
        }
        Bitmap loggedBmp = WidgetStore.checkBadgeBitmap(theme.active.accent, theme.active.onAccent);
        for (int i = 0; i < CELLS.length && i < days.size(); i++) {
            WidgetStore.DayItem day = days.get(i);
            bindDayIcon(context, views, CELLS[i], day, theme, loggedBmp);
            views.setContentDescription(CELLS[i], descriptionFor(context, day));
            views.setOnClickPendingIntent(CELLS[i],
                    WidgetStore.openIntent(context, "starmood://open/day/" + day.date, 320 + i));
        }
        return views;
    }

    private static void bindDayIcon(Context context, RemoteViews views, int viewId, WidgetStore.DayItem day,
            WidgetStore.ThemeSpec theme, Bitmap loggedBmp) {
        if (day.logged && day.mood > 0) {
            views.setImageViewResource(viewId, WidgetStore.beanRes(context, day.mood));
            views.setInt(viewId, "setColorFilter", Color.TRANSPARENT);
        } else if (day.logged) {
            views.setImageViewBitmap(viewId, loggedBmp);
            views.setInt(viewId, "setColorFilter", Color.TRANSPARENT);
        } else {
            views.setImageViewResource(viewId, R.drawable.ic_widget_empty_dot);
            WidgetStore.applyColorFilter(views, viewId, theme, theme.light.faint, theme.dark.faint);
        }
    }

    static String descriptionFor(Context context, WidgetStore.DayItem day) {
        String status;
        if (day.logged && day.mood > 0) status = context.getString(WidgetStore.MOOD_LABELS[day.mood]);
        else if (day.logged) status = context.getString(R.string.widget_logged_short);
        else status = context.getString(R.string.widget_checkin_short);
        return day.date + ", " + status;
    }

    private static void draw(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, buildViews(context, options));
    }
}
