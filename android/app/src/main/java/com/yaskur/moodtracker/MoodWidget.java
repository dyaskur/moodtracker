package com.yaskur.moodtracker;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

public final class MoodWidget extends AppWidgetProvider {
    private static final int[] BEANS = {R.id.bean1, R.id.bean2, R.id.bean3, R.id.bean4, R.id.bean5};
    private static final int[] TODAY = {R.string.widget_logged, R.string.widget_today_1, R.string.widget_today_2,
            R.string.widget_today_3, R.string.widget_today_4, R.string.widget_today_5};

    private static SharedPreferences saved(Context context) {
        return context.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    /** The day that has a mood ('' for none), and the mood, or 0 when the person keeps it off the widget. */
    static void show(Context context, String date, int mood) {
        saved(context).edit().putString("date", date).putInt("mood", mood).apply();
        refresh(context);
    }

    private static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, MoodWidget.class));
        if (ids.length > 0) draw(context, manager, ids);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        draw(context, manager, ids);
    }

    /** Also gets the alarm at midnight, and changes of the phone's clock or time zone. */
    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (action == null || Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) refresh(context);
    }

    private static void draw(Context context, AppWidgetManager manager, int[] ids) {
        SharedPreferences saved = saved(context);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        boolean logged = today.equals(saved.getString("date", ""));
        int shown = logged ? Math.max(0, Math.min(5, saved.getInt("mood", 0))) : 0;

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.mood_widget);
        views.setTextViewText(R.id.title, context.getString(logged ? TODAY[shown] : R.string.widget_0));
        for (int i = 0; i < BEANS.length; i++) {
            int mood = i + 1;
            views.setInt(BEANS[i], "setImageAlpha", shown == 0 || shown == mood ? 255 : 70);
            Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("starmood://checkin/" + mood),
                    context, MainActivity.class);
            views.setOnClickPendingIntent(BEANS[i], PendingIntent.getActivity(context, mood,
                    open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        }
        manager.updateAppWidget(ids, views);
        if (logged) askAgainTomorrow(context);
    }

    /** Doesn't wake the phone: the widget is only looked at while it is on. */
    private static void askAgainTomorrow(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Calendar midnight = Calendar.getInstance();
        midnight.add(Calendar.DATE, 1);
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 1);
        midnight.set(Calendar.MILLISECOND, 0);
        alarms.set(AlarmManager.RTC, midnight.getTimeInMillis(), PendingIntent.getBroadcast(context, 0,
                new Intent(context, MoodWidget.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }
}
