package com.yaskur.moodtracker;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Shared state, midnight refresh, and optimistic daily-goal queue for all home-screen widgets. */
final class WidgetStore {
    static final String ACTION_REFRESH = "com.yaskur.moodtracker.WIDGET_REFRESH";
    static final int[] BEAN_RES = {
            R.drawable.bean1, R.drawable.bean2, R.drawable.bean3, R.drawable.bean4, R.drawable.bean5
    };
    static final int[] TODAY_LABELS = {
            R.string.widget_logged, R.string.widget_today_1, R.string.widget_today_2,
            R.string.widget_today_3, R.string.widget_today_4, R.string.widget_today_5
    };
    static final int[] MOOD_LABELS = {
            R.string.widget_logged, R.string.widget_1, R.string.widget_2,
            R.string.widget_3, R.string.widget_4, R.string.widget_5
    };

    private static final Object LOCK = new Object();
    private static volatile Runnable pendingListener;

    static void setPendingListener(Runnable listener) {
        pendingListener = listener;
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Calendar.getInstance().getTime());
    }

    static final class GoalItem {
        final String id;
        final String name;
        final String emoji;
        final boolean done;
        final boolean once;

        GoalItem(String id, String name, String emoji, boolean done, boolean once) {
            this.id = id;
            this.name = name;
            this.emoji = emoji;
            this.done = done;
            this.once = once;
        }
    }

    static final class DayItem {
        final String date;
        final String weekday;
        final int dayOfMonth;
        final boolean logged;
        final int mood;
        final boolean isToday;

        DayItem(String date, String weekday, int dayOfMonth, boolean logged, int mood, boolean isToday) {
            this.date = date;
            this.weekday = weekday;
            this.dayOfMonth = dayOfMonth;
            this.logged = logged;
            this.mood = mood;
            this.isToday = isToday;
        }
    }

    static void saveLegacy(Context context, String date, int mood) {
        prefs(context).edit()
                .putString("date", date == null ? "" : date)
                .putInt("mood", clampMood(mood))
                .apply();
        refreshAll(context);
    }

    static void saveSnapshot(Context context, JSONObject snapshot) {
        String snapDate = snapshot.optString("date", "");
        boolean logged = snapshot.optBoolean("logged", false);
        int mood = clampMood(snapshot.optInt("mood", 0));
        boolean showMood = snapshot.optBoolean("showMood", true);
        JSONArray goals = snapshot.optJSONArray("goals");
        if (goals == null) goals = new JSONArray();
        JSONArray history = snapshot.optJSONArray("history");
        if (history == null) history = new JSONArray();

        synchronized (LOCK) {
            SharedPreferences p = prefs(context);
            // Preserve any unacknowledged optimistic toggles for the same date until the app imports them.
            Map<String, Boolean> pendingForDay = pendingMapForDate(p, snapDate);
            if (!pendingForDay.isEmpty()) {
                JSONArray merged = new JSONArray();
                for (int i = 0; i < goals.length(); i++) {
                    JSONObject item = goals.optJSONObject(i);
                    if (item == null) continue;
                    try {
                        JSONObject copy = new JSONObject(item.toString());
                        String id = copy.optString("id", "");
                        if (pendingForDay.containsKey(id)) copy.put("done", Boolean.TRUE.equals(pendingForDay.get(id)));
                        merged.put(copy);
                    } catch (JSONException ignored) {
                        merged.put(item);
                    }
                }
                goals = merged;
            }

            p.edit()
                    .putString("snapshot_date", snapDate)
                    .putString("date", logged ? snapDate : "")
                    .putInt("mood", logged ? mood : 0)
                    .putBoolean("show_mood", showMood)
                    .putString("goals", goals.toString())
                    .putString("history", history.toString())
                    .apply();
        }
        refreshAll(context);
    }

    static boolean isTodayLogged(Context context, String today) {
        return today.equals(prefs(context).getString("date", ""));
    }

    static int shownMood(Context context, String today) {
        if (!isTodayLogged(context, today)) return 0;
        return clampMood(prefs(context).getInt("mood", 0));
    }

    static boolean showMood(Context context) {
        return prefs(context).getBoolean("show_mood", true);
    }

    static List<GoalItem> goalsForDay(Context context, String today) {
        SharedPreferences p = prefs(context);
        String snapDate = p.getString("snapshot_date", "");
        boolean sameDay = today.equals(snapDate);
        Map<String, Boolean> pending = pendingMapForDate(p, today);
        List<GoalItem> list = new ArrayList<>();
        try {
            JSONArray array = new JSONArray(p.getString("goals", "[]"));
            for (int i = 0; i < array.length(); i++) {
                JSONObject obj = array.optJSONObject(i);
                if (obj == null) continue;
                boolean once = obj.optBoolean("once", false);
                if (!sameDay && once) continue;
                String id = obj.optString("id", "");
                if (id.isEmpty()) continue;
                boolean done = sameDay && obj.optBoolean("done", false);
                if (pending.containsKey(id)) done = Boolean.TRUE.equals(pending.get(id));
                list.add(new GoalItem(id, obj.optString("name", ""), obj.optString("emoji", ""), done, once));
            }
        } catch (JSONException ignored) {
            return list;
        }
        return list;
    }

    /** Toggles a daily goal optimistically on the widget and queues it with a monotonic sequence number. */
    static boolean toggleGoal(Context context, String date, String goalId) {
        String today = today();
        if (!today.equals(date) || goalId == null || goalId.isEmpty()) {
            refreshAll(context);
            return false;
        }
        synchronized (LOCK) {
            List<GoalItem> current = goalsForDay(context, today);
            GoalItem target = null;
            for (GoalItem item : current) {
                if (goalId.equals(item.id)) {
                    target = item;
                    break;
                }
            }
            if (target == null) {
                refreshAll(context);
                return false;
            }
            boolean nextDone = !target.done;
            String key = date + "|" + goalId;
            SharedPreferences p = prefs(context);
            long seq = p.getLong("action_seq", 0L) + 1L;

            JSONArray queue = readArray(p, "pending_goals");
            JSONArray updatedQueue = new JSONArray();
            for (int i = 0; i < queue.length(); i++) {
                JSONObject obj = queue.optJSONObject(i);
                if (obj != null && !key.equals(obj.optString("key", ""))) updatedQueue.put(obj);
            }
            try {
                updatedQueue.put(new JSONObject()
                        .put("key", key)
                        .put("id", goalId)
                        .put("date", date)
                        .put("done", nextDone)
                        .put("seq", seq)
                        .put("at", System.currentTimeMillis()));
            } catch (JSONException ignored) {
                return false;
            }

            SharedPreferences.Editor editor = p.edit()
                    .putLong("action_seq", seq)
                    .putString("pending_goals", updatedQueue.toString());
            if (today.equals(p.getString("snapshot_date", ""))) {
                JSONArray stored = readArray(p, "goals");
                for (int i = 0; i < stored.length(); i++) {
                    JSONObject obj = stored.optJSONObject(i);
                    if (obj != null && goalId.equals(obj.optString("id", ""))) {
                        try {
                            obj.put("done", nextDone);
                        } catch (JSONException ignored) {
                        }
                    }
                }
                editor.putString("goals", stored.toString());
            }
            editor.apply();
        }

        refreshAll(context);
        Runnable listener = pendingListener;
        if (listener != null) listener.run();
        return true;
    }

    static JSONArray pending(Context context) {
        synchronized (LOCK) {
            return readArray(prefs(context), "pending_goals");
        }
    }

    /** Removes a queued action only when its key and sequence match, so newer toggles are never dropped. */
    static void ack(Context context, String key, long seq) {
        if (key == null || key.isEmpty()) return;
        synchronized (LOCK) {
            SharedPreferences p = prefs(context);
            JSONArray queue = readArray(p, "pending_goals");
            JSONArray kept = new JSONArray();
            for (int i = 0; i < queue.length(); i++) {
                JSONObject obj = queue.optJSONObject(i);
                if (obj == null) continue;
                boolean sameKey = key.equals(obj.optString("key", ""));
                boolean sameSeq = seq <= 0L || obj.optLong("seq", -1L) == seq;
                if (!(sameKey && sameSeq)) kept.put(obj);
            }
            p.edit().putString("pending_goals", kept.toString()).apply();
        }
    }

    static List<DayItem> historyForDays(Context context, String today, int count) {
        SharedPreferences p = prefs(context);
        boolean visible = showMood(context);
        Map<String, JSONObject> byDate = new HashMap<>();
        JSONArray array = readArray(p, "history");
        for (int i = 0; i < array.length(); i++) {
            JSONObject obj = array.optJSONObject(i);
            if (obj != null) {
                String d = obj.optString("date", "");
                if (!d.isEmpty()) byDate.put(d, obj);
            }
        }

        // Also reflect today's mood if set via legacy show() without full history.
        if (today.equals(p.getString("date", "")) && !byDate.containsKey(today)) {
            try {
                byDate.put(today, new JSONObject()
                        .put("date", today)
                        .put("logged", true)
                        .put("mood", clampMood(p.getInt("mood", 0))));
            } catch (JSONException ignored) {
            }
        }

        List<DayItem> result = new ArrayList<>(count);
        SimpleDateFormat keyFmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        SimpleDateFormat dowFmt = new SimpleDateFormat("EEEEE", Locale.getDefault());
        Calendar cal = parseDay(today);
        cal.add(Calendar.DATE, -(count - 1));
        for (int i = 0; i < count; i++) {
            String key = keyFmt.format(cal.getTime());
            JSONObject rec = byDate.get(key);
            boolean logged = rec != null && rec.optBoolean("logged", false);
            int mood = logged && visible ? clampMood(rec.optInt("mood", 0)) : 0;
            String wd = dowFmt.format(cal.getTime());
            result.add(new DayItem(key, wd, cal.get(Calendar.DAY_OF_MONTH), logged, mood, key.equals(today)));
            cal.add(Calendar.DATE, 1);
        }
        return result;
    }

    static PendingIntent openIntent(Context context, String uri, int requestCode) {
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(uri), context, MainActivity.class);
        return PendingIntent.getActivity(context, requestCode, open,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static int beanRes(int mood) {
        int clamped = Math.max(1, Math.min(5, mood));
        return BEAN_RES[clamped - 1];
    }

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        boolean any = false;
        any |= MoodWidget.refresh(context, manager);
        any |= MoodBadgeWidget.refresh(context, manager);
        any |= DailyGoalsWidget.refresh(context, manager);
        any |= MoodStripWidget.refresh(context, manager);
        any |= QuickActionsWidget.refresh(context, manager);
        if (any) scheduleMidnightRefresh(context);
    }

    /** Doesn't wake the phone: widgets are only looked at while the screen is on. */
    static void scheduleMidnightRefresh(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Calendar midnight = Calendar.getInstance();
        midnight.add(Calendar.DATE, 1);
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 1);
        midnight.set(Calendar.MILLISECOND, 0);
        Intent intent = new Intent(ACTION_REFRESH).setClass(context, MoodWidget.class);
        alarms.set(AlarmManager.RTC, midnight.getTimeInMillis(), PendingIntent.getBroadcast(context, 0,
                intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }

    private static int clampMood(int mood) {
        return Math.max(0, Math.min(5, mood));
    }

    private static JSONArray readArray(SharedPreferences p, String key) {
        try {
            return new JSONArray(p.getString(key, "[]"));
        } catch (JSONException ignored) {
            return new JSONArray();
        }
    }

    private static Map<String, Boolean> pendingMapForDate(SharedPreferences p, String date) {
        Map<String, Boolean> map = new HashMap<>();
        if (date == null || date.isEmpty()) return map;
        JSONArray queue = readArray(p, "pending_goals");
        for (int i = 0; i < queue.length(); i++) {
            JSONObject obj = queue.optJSONObject(i);
            if (obj != null && date.equals(obj.optString("date", ""))) {
                String id = obj.optString("id", "");
                if (!id.isEmpty()) map.put(id, obj.optBoolean("done", false));
            }
        }
        return map;
    }

    private static Calendar parseDay(String key) {
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, 12);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (key != null && key.length() == 10) {
            try {
                int y = Integer.parseInt(key.substring(0, 4));
                int m = Integer.parseInt(key.substring(5, 7)) - 1;
                int d = Integer.parseInt(key.substring(8, 10));
                cal.set(y, m, d);
            } catch (NumberFormatException ignored) {
            }
        }
        return cal;
    }

    static ComponentName componentFor(Context context, String kind) {
        if ("badge".equals(kind)) return new ComponentName(context, MoodBadgeWidget.class);
        if ("goals".equals(kind)) return new ComponentName(context, DailyGoalsWidget.class);
        if ("strip".equals(kind)) return new ComponentName(context, MoodStripWidget.class);
        if ("quick".equals(kind)) return new ComponentName(context, QuickActionsWidget.class);
        return new ComponentName(context, MoodWidget.class);
    }
}
