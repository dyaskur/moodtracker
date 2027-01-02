package com.yaskur.moodtracker;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.net.Uri;
import android.os.Build;
import android.widget.RemoteViews;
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

/** Shared state, theme/palette resolution, midnight refresh, and optimistic daily-goal queue for all widgets. */
final class WidgetStore {
    static final String ACTION_REFRESH = "com.yaskur.moodtracker.WIDGET_REFRESH";
    static final int[] TODAY_LABELS = {
            R.string.widget_logged, R.string.widget_today_1, R.string.widget_today_2,
            R.string.widget_today_3, R.string.widget_today_4, R.string.widget_today_5
    };
    static final int[] MOOD_LABELS = {
            R.string.widget_logged, R.string.widget_1, R.string.widget_2,
            R.string.widget_3, R.string.widget_4, R.string.widget_5
    };

    private static final int[] STARS_BEANS = {
            R.drawable.bean_stars_1, R.drawable.bean_stars_2, R.drawable.bean_stars_3, R.drawable.bean_stars_4, R.drawable.bean_stars_5
    };
    private static final int[] CLASSIC_BEANS = {
            R.drawable.bean_classic_1, R.drawable.bean_classic_2, R.drawable.bean_classic_3, R.drawable.bean_classic_4, R.drawable.bean_classic_5
    };
    private static final int[] SKY_BEANS = {
            R.drawable.bean_sky_1, R.drawable.bean_sky_2, R.drawable.bean_sky_3, R.drawable.bean_sky_4, R.drawable.bean_sky_5
    };
    private static final int[] GARDEN_BEANS = {
            R.drawable.bean_garden_1, R.drawable.bean_garden_2, R.drawable.bean_garden_3, R.drawable.bean_garden_4, R.drawable.bean_garden_5
    };
    private static final int[] PLANT_BEANS = {
            R.drawable.bean_plant_1, R.drawable.bean_plant_2, R.drawable.bean_plant_3, R.drawable.bean_plant_4, R.drawable.bean_plant_5
    };
    private static final int[] LANTERN_BEANS = {
            R.drawable.bean_lantern_1, R.drawable.bean_lantern_2, R.drawable.bean_lantern_3, R.drawable.bean_lantern_4, R.drawable.bean_lantern_5
    };
    private static final int[] TEA_BEANS = {
            R.drawable.bean_tea_1, R.drawable.bean_tea_2, R.drawable.bean_tea_3, R.drawable.bean_tea_4, R.drawable.bean_tea_5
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

    static final class Palette {
        final int card;
        final int chip;
        final int text;
        final int muted;
        final int accent;
        final int onAccent;
        final int faint;

        Palette(int card, int chip, int text, int muted, int accent, int onAccent, int faint) {
            this.card = card;
            this.chip = chip;
            this.text = text;
            this.muted = muted;
            this.accent = accent;
            this.onAccent = onAccent;
            this.faint = faint;
        }
    }

    private static final Palette DEFAULT_LIGHT = new Palette(
            0xFFF4F4FB, 0xFFE6E7FA, 0xFF2C2F63, 0xFF5D628A, 0xFF474B9B, 0xFFFFFFFF, 0xFFD8D9EA
    );
    private static final Palette DEFAULT_DARK = new Palette(
            0xFF212445, 0xFF3A3F70, 0xFFEDEEEA, 0xFFA3A69F, 0xFFFFD45C, 0xFF24264A, 0xFF474C75
    );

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
        String beans = snapshot.optString("beans", "stars");
        JSONObject palette = snapshot.optJSONObject("palette");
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

            SharedPreferences.Editor editor = p.edit()
                    .putString("snapshot_date", snapDate)
                    .putString("date", logged ? snapDate : "")
                    .putInt("mood", logged ? mood : 0)
                    .putBoolean("show_mood", showMood)
                    .putString("beans", beans == null || beans.isEmpty() ? "stars" : beans)
                    .putString("goals", goals.toString())
                    .putString("history", history.toString());
            if (palette != null) editor.putString("palette", palette.toString());
            editor.apply();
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

    static String beansTheme(Context context) {
        return prefs(context).getString("beans", "stars");
    }

    static final class ThemeSpec {
        final boolean system;
        final Palette light;
        final Palette dark;
        final Palette active;

        ThemeSpec(boolean system, Palette light, Palette dark, Palette active) {
            this.system = system;
            this.light = light;
            this.dark = dark;
            this.active = active;
        }
    }

    static Palette palette(Context context) {
        return themeSpec(context).active;
    }

    static ThemeSpec themeSpec(Context context) {
        SharedPreferences p = prefs(context);
        boolean systemDark = (context.getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        String raw = p.getString("palette", "");
        if (raw == null || raw.isEmpty()) {
            return new ThemeSpec(true, DEFAULT_LIGHT, DEFAULT_DARK, systemDark ? DEFAULT_DARK : DEFAULT_LIGHT);
        }
        try {
            JSONObject obj = new JSONObject(raw);
            String mode = obj.optString("mode", "system");
            boolean system = !"light".equals(mode) && !"dark".equals(mode);
            boolean dark = "dark".equals(mode) || (system && systemDark);
            Palette light = parsePalette(obj.optJSONObject("light"), DEFAULT_LIGHT);
            Palette darkPal = parsePalette(obj.optJSONObject("dark"), DEFAULT_DARK);
            return new ThemeSpec(system, light, darkPal, dark ? darkPal : light);
        } catch (JSONException ignored) {
            return new ThemeSpec(true, DEFAULT_LIGHT, DEFAULT_DARK, systemDark ? DEFAULT_DARK : DEFAULT_LIGHT);
        }
    }

    static void applyTextColor(RemoteViews views, int viewId, ThemeSpec theme, int lightColor, int darkColor) {
        if (theme.system && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setColorInt(viewId, "setTextColor", lightColor, darkColor);
        } else {
            views.setTextColor(viewId, theme.active == theme.dark ? darkColor : lightColor);
        }
    }

    static void applyColorFilter(RemoteViews views, int viewId, ThemeSpec theme, int lightColor, int darkColor) {
        if (theme.system && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setColorInt(viewId, "setColorFilter", lightColor, darkColor);
        } else {
            views.setInt(viewId, "setColorFilter", theme.active == theme.dark ? darkColor : lightColor);
        }
    }

    private static Palette parsePalette(JSONObject set, Palette fallback) {
        if (set == null) return fallback;
        return new Palette(
                parseHex(set.optString("card", ""), fallback.card),
                parseHex(set.optString("chip", ""), fallback.chip),
                parseHex(set.optString("text", ""), fallback.text),
                parseHex(set.optString("muted", ""), fallback.muted),
                parseHex(set.optString("accent", ""), fallback.accent),
                parseHex(set.optString("onAccent", ""), fallback.onAccent),
                parseHex(set.optString("faint", ""), fallback.faint)
        );
    }

    private static int parseHex(String hex, int fallback) {
        if (hex == null || hex.isEmpty()) return fallback;
        try {
            return Color.parseColor(hex);
        } catch (IllegalArgumentException ignored) {
            return fallback;
        }
    }

    static int beanRes(Context context, int mood) {
        return beanResForTheme(beansTheme(context), mood);
    }

    static int beanResForTheme(String theme, int mood) {
        int index = Math.max(1, Math.min(5, mood)) - 1;
        if (theme == null) return STARS_BEANS[index];
        switch (theme) {
            case "classic": return CLASSIC_BEANS[index];
            case "sky": return SKY_BEANS[index];
            case "garden": return GARDEN_BEANS[index];
            case "plant": return PLANT_BEANS[index];
            case "lantern": return LANTERN_BEANS[index];
            case "tea": return TEA_BEANS[index];
            case "stars":
            default: return STARS_BEANS[index];
        }
    }

    /** Crisp 48px circular checkmark badge using the app's accent and on-accent colours. */
    static Bitmap checkBadgeBitmap(int bgColor, int fgColor) {
        Bitmap bmp = Bitmap.createBitmap(48, 48, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setColor(bgColor);
        canvas.drawCircle(24f, 24f, 21f, fill);

        Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setColor(fgColor);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeWidth(4.5f);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
        Path check = new Path();
        check.moveTo(15f, 24.5f);
        check.lineTo(21.2f, 30.8f);
        check.lineTo(33.5f, 18.2f);
        canvas.drawPath(check, stroke);
        return bmp;
    }

    /** Crisp 96px star prompt outline for the unlogged mood badge, tinted with the app colour. */
    static Bitmap promptStarBitmap(int fillColor, int strokeColor) {
        Bitmap bmp = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        float s = 0.96f;
        Path star = new Path();
        star.moveTo(50 * s, 12 * s);
        star.lineTo(61.5f * s, 36.5f * s);
        star.lineTo(88 * s, 40 * s);
        star.lineTo(68.5f * s, 58.5f * s);
        star.lineTo(73.5f * s, 85 * s);
        star.lineTo(50 * s, 72 * s);
        star.lineTo(26.5f * s, 85 * s);
        star.lineTo(31.5f * s, 58.5f * s);
        star.lineTo(12 * s, 40 * s);
        star.lineTo(38.5f * s, 36.5f * s);
        star.close();

        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setColor(fillColor);
        canvas.drawPath(star, fill);

        Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setColor(strokeColor);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeWidth(5.5f);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
        canvas.drawPath(star, stroke);
        return bmp;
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
