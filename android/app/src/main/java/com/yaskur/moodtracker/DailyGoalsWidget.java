package com.yaskur.moodtracker;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.util.List;

/** Home-screen checklist for today's daily goals. Taps toggle optimistically and sync when the app opens. */
public final class DailyGoalsWidget extends AppWidgetProvider {
    static final String ACTION_TOGGLE = "com.yaskur.moodtracker.WIDGET_TOGGLE_GOAL";
    static final String EXTRA_GOAL_ID = "goal_id";
    static final String EXTRA_DATE = "date";

    private static final int OVERHEAD_DP = 34; // vertical padding (12dp) + header row (~22dp)
    private static final int ROW_HEIGHT_DP = 24;
    private static final int OVERFLOW_FOOTER_DP = 16;

    private static final int[] ROWS = {
            R.id.goal_row_0, R.id.goal_row_1, R.id.goal_row_2,
            R.id.goal_row_3, R.id.goal_row_4, R.id.goal_row_5
    };
    private static final int[] EMOJIS = {
            R.id.goal_emoji_0, R.id.goal_emoji_1, R.id.goal_emoji_2,
            R.id.goal_emoji_3, R.id.goal_emoji_4, R.id.goal_emoji_5
    };
    private static final int[] NAMES = {
            R.id.goal_name_0, R.id.goal_name_1, R.id.goal_name_2,
            R.id.goal_name_3, R.id.goal_name_4, R.id.goal_name_5
    };
    private static final int[] CHECKS = {
            R.id.goal_check_0, R.id.goal_check_1, R.id.goal_check_2,
            R.id.goal_check_3, R.id.goal_check_4, R.id.goal_check_5
    };

    static boolean refresh(Context context, AppWidgetManager manager) {
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, DailyGoalsWidget.class));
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
        if (ACTION_TOGGLE.equals(action)) {
            WidgetStore.toggleGoal(context, intent.getStringExtra(EXTRA_DATE), intent.getStringExtra(EXTRA_GOAL_ID));
        } else if (Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            WidgetStore.refreshAll(context);
        }
    }

    /** Calculates how many goal rows fit cleanly inside the available widget height, reserving header/padding/overflow space. */
    static int maxRowsForHeight(int minHeightDp, int totalGoals) {
        int height = minHeightDp > 0 ? minHeightDp : 110;
        int available = Math.max(0, height - OVERHEAD_DP);
        int withoutOverflow = Math.min(ROWS.length, Math.max(1, available / ROW_HEIGHT_DP));
        if (totalGoals <= withoutOverflow) return withoutOverflow;
        return Math.min(ROWS.length, Math.max(1, Math.max(0, available - OVERFLOW_FOOTER_DP) / ROW_HEIGHT_DP));
    }

    static RemoteViews buildViews(Context context, Bundle options) {
        int minHeight = options == null ? 110 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110);
        String today = WidgetStore.today();
        List<WidgetStore.GoalItem> goals = WidgetStore.goalsForDay(context, today);
        int maxRows = maxRowsForHeight(minHeight, goals.size());
        WidgetStore.Palette palette = WidgetStore.palette(context);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.daily_goals_widget);
        views.setInt(R.id.card_bg, "setColorFilter", palette.card);
        views.setTextColor(R.id.goals_title, palette.text);
        views.setInt(R.id.goals_progress_bg, "setColorFilter", palette.chip);
        views.setTextColor(R.id.goals_progress, palette.text);
        views.setTextColor(R.id.goals_empty, palette.muted);
        views.setTextColor(R.id.goals_more, palette.muted);

        PendingIntent openGoals = WidgetStore.openIntent(context, "starmood://open/goals", 200);
        views.setOnClickPendingIntent(R.id.goals_header, openGoals);

        if (goals.isEmpty()) {
            views.setViewVisibility(R.id.goals_progress_wrap, View.GONE);
            views.setViewVisibility(R.id.goals_empty, View.VISIBLE);
            views.setOnClickPendingIntent(R.id.goals_empty, openGoals);
            views.setViewVisibility(R.id.goals_more, View.GONE);
            for (int row : ROWS) views.setViewVisibility(row, View.GONE);
            return views;
        }

        int doneCount = 0;
        for (WidgetStore.GoalItem g : goals) if (g.done) doneCount++;
        String progress = (doneCount == goals.size() ? "✓ " : "") + doneCount + "/" + goals.size();
        views.setViewVisibility(R.id.goals_progress_wrap, View.VISIBLE);
        views.setTextViewText(R.id.goals_progress, progress);
        views.setViewVisibility(R.id.goals_empty, View.GONE);

        Bitmap checkedBmp = WidgetStore.checkBadgeBitmap(palette.accent, palette.onAccent);
        int shown = Math.min(maxRows, goals.size());
        for (int i = 0; i < ROWS.length; i++) {
            if (i < shown) {
                WidgetStore.GoalItem goal = goals.get(i);
                views.setViewVisibility(ROWS[i], View.VISIBLE);
                views.setTextViewText(EMOJIS[i], goal.emoji.isEmpty() ? "🌱" : goal.emoji);
                views.setTextViewText(NAMES[i], goal.name);
                views.setTextColor(NAMES[i], goal.done ? palette.muted : palette.text);
                if (goal.done) {
                    views.setImageViewBitmap(CHECKS[i], checkedBmp);
                } else {
                    views.setImageViewResource(CHECKS[i], R.drawable.ic_widget_check_off);
                    views.setInt(CHECKS[i], "setColorFilter", palette.faint);
                }
                Intent toggle = new Intent(ACTION_TOGGLE)
                        .setClass(context, DailyGoalsWidget.class)
                        .setData(Uri.parse("starmood://goal/" + Uri.encode(goal.id) + "/" + today))
                        .putExtra(EXTRA_GOAL_ID, goal.id)
                        .putExtra(EXTRA_DATE, today);
                PendingIntent pi = PendingIntent.getBroadcast(context, 210 + i, toggle,
                        PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                views.setOnClickPendingIntent(ROWS[i], pi);
            } else {
                views.setViewVisibility(ROWS[i], View.GONE);
            }
        }

        int hidden = goals.size() - shown;
        if (hidden > 0) {
            views.setViewVisibility(R.id.goals_more, View.VISIBLE);
            views.setTextViewText(R.id.goals_more, context.getString(R.string.widget_goals_more, hidden));
            views.setOnClickPendingIntent(R.id.goals_more, openGoals);
        } else {
            views.setViewVisibility(R.id.goals_more, View.GONE);
        }
        return views;
    }

    private static void draw(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, buildViews(context, options));
    }
}
