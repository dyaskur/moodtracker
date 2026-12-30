package com.yaskur.moodtracker;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import android.util.AtomicFile;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** One phone alarm for the next batch. All changes, including WebView calls, serialize on this class. */
public final class ReminderReceiver extends BroadcastReceiver {
    private static final String FIRE = "com.yaskur.moodtracker.FIRE";
    private static final int NOTIFICATION = 7;
    private static final String[] MAPS = {"due", "active", "snoozed", "fired", "pending"};

    private static AtomicFile file(Context c) {
        return new AtomicFile(new File(c.getNoBackupFilesDir(), "reminders.json"));
    }

    private static JSONObject read(Context c) throws IOException, JSONException {
        AtomicFile file = file(c);
        if (file.getBaseFile().exists()) return new JSONObject(new String(file.readFully(), StandardCharsets.UTF_8));
        JSONObject state = new JSONObject();
        for (String key : MAPS) state.put(key, new JSONObject());
        return state;
    }

    private static void write(Context c, JSONObject state) throws IOException {
        AtomicFile file = file(c);
        FileOutputStream out = file.startWrite();
        try {
            out.write(state.toString().getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
        } catch (IOException e) {
            file.failWrite(out);
            throw e;
        }
    }

    static synchronized JSONArray pending(Context c) throws Exception {
        JSONObject actions = read(c).getJSONObject("pending");
        JSONArray result = new JSONArray();
        for (Iterator<String> keys = actions.keys(); keys.hasNext();) result.put(actions.get(keys.next()));
        return result;
    }

    static synchronized void ack(Context c, String key) throws Exception {
        JSONObject state = read(c);
        state.getJSONObject("pending").remove(key);
        write(c, state);
    }

    static boolean exact(Context c) {
        return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    private static LocalDate day(long ms) {
        return Instant.ofEpochMilli(ms).atZone(ZoneId.systemDefault()).toLocalDate();
    }

    static long next(JSONObject rule, String snapshotDay, String fired, long now) throws JSONException {
        LocalDate date = day(now);
        String from = rule.optString("from");
        if (from.length() == 10 && from.compareTo(date.toString()) > 0) date = LocalDate.parse(from);
        LocalTime time = LocalTime.parse(rule.getString("time"));
        // Up to a week for a weekly reminder, plus one day for a time-zone transition.
        for (int i = 0; i < 9; i++, date = date.plusDays(1)) {
            String key = date.toString();
            if (rule.has("until") && key.compareTo(rule.getString("until")) >= 0) break;
            if (key.equals(fired) || (key.equals(snapshotDay) && rule.optBoolean("done"))) continue;
            if (rule.has("weekday") && rule.getInt("weekday") != date.getDayOfWeek().getValue() % 7) continue;
            long at = date.atTime(time).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
            if (at > now) return at;
        }
        return 0;
    }

    private static JSONObject indexed(JSONObject plan) throws JSONException {
        JSONObject rules = new JSONObject();
        if (plan != null) {
            JSONArray array = plan.getJSONArray("rules");
            for (int i = 0; i < array.length(); i++) {
                JSONObject rule = array.getJSONObject(i);
                rules.put(rule.getString("id"), rule);
            }
        }
        return rules;
    }

    private static void cancel(Context c, JSONObject state, String id) throws JSONException {
        state.getJSONObject("active").remove(id);
        state.getJSONObject("snoozed").remove(id);
        c.getSystemService(NotificationManager.class).cancel(id, NOTIFICATION);
    }

    private static boolean showing(Context c, String id) {
        for (StatusBarNotification alert : c.getSystemService(NotificationManager.class).getActiveNotifications())
            if (id.equals(alert.getTag())) return true;
        return false;
    }

    static synchronized void configure(Context c, JSONObject plan) throws Exception {
        JSONObject state = read(c);
        JSONObject previousPlan = state.optJSONObject("plan");
        JSONObject prior = indexed(previousPlan);
        JSONObject rules = indexed(plan);
        String today = day(System.currentTimeMillis()).toString();
        for (Iterator<String> keys = prior.keys(); keys.hasNext();) {
            String id = keys.next();
            JSONObject old = prior.getJSONObject(id);
            JSONObject rule = rules.optJSONObject(id);
            if (rule == null || ("weekly".equals(old.optString("kind")) && previousPlan.optBoolean("details") && !plan.optBoolean("details"))
                    || !rule.getString("time").equals(old.getString("time"))
                    || rule.optInt("count") != old.optInt("count") || rule.optInt("weekday") != old.optInt("weekday")) {
                cancel(c, state, id);
                state.getJSONObject("due").remove(id);
                state.getJSONObject("fired").remove(id);
            } else if (!rule.getString("body").equals(old.getString("body")) && showing(c, id)) {
                // Only the text changed, such as private details. A snooze keeps its time, and a visible alert gets the new text.
                if (!today.equals(state.getJSONObject("active").optString(id)) || !post(c, plan, rule, today)) cancel(c, state, id);
            }
        }
        state.put("plan", plan);
        update(c, state, false);
    }

    private static PendingIntent alarm(Context c) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, ReminderReceiver.class).setAction(FIRE),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static void update(Context c, JSONObject state, boolean resetClock) throws Exception {
        JSONObject plan = state.getJSONObject("plan");
        JSONObject rules = indexed(plan);
        JSONObject due = state.getJSONObject("due");
        JSONObject fired = state.getJSONObject("fired");
        JSONObject snoozed = state.getJSONObject("snoozed");
        JSONObject active = state.getJSONObject("active");
        JSONObject dueDay = state.optJSONObject("dueDay"); // the local day each alert is meant for, whatever the zone is by then
        if (dueDay == null) state.put("dueDay", dueDay = new JSONObject());
        long now = System.currentTimeMillis();
        String today = day(now).toString();
        long midnight = day(now).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        long first = Long.MAX_VALUE;
        for (Iterator<String> keys = rules.keys(); keys.hasNext();) {
            String id = keys.next();
            JSONObject rule = rules.getJSONObject(id);
            boolean done = today.equals(plan.getString("date")) && rule.optBoolean("done");
            if (active.has(id) && (done || !today.equals(active.getString(id)))) cancel(c, state, id);
            long at = due.optLong(id);
            boolean wake = snoozed.has(id) && snoozed.getLong(id) <= now;
            // After a clock or zone change the stored instant is no longer the local time that was chosen, so today's is worked out again.
            long local = resetClock ? next(rule, plan.getString("date"), fired.optString(id), midnight - 1) : at;
            String meant = resetClock ? dueDay.optString(id, day(at).toString()) : day(at).toString();
            boolean ready = at > 0 && today.equals(meant) && local > 0 && local <= now;
            if (!done && (wake || (ready && !today.equals(fired.optString(id))))) {
                snoozed.remove(id);
                fired.put(id, today);
                if (post(c, plan, rule, today)) active.put(id, today);
            }
            long next = next(rule, plan.getString("date"), fired.optString(id), now);
            due.put(id, next);
            dueDay.put(id, day(next).toString());
            if (next > 0) first = Math.min(first, next);
            if (snoozed.has(id)) first = Math.min(first, snoozed.getLong(id));
        }
        write(c, state);
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        PendingIntent intent = alarm(c);
        if (first == Long.MAX_VALUE) { alarms.cancel(intent); return; }
        if (exact(c)) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, first, intent);
                return;
            } catch (SecurityException ignored) { /* Access changed between check and scheduling. */ }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, first, intent);
    }

    private static PendingIntent action(Context c, String id, String date, String verb) {
        Uri uri = new Uri.Builder().scheme("mood-alert").authority(verb).appendPath(id).appendPath(date).build();
        return PendingIntent.getBroadcast(c, 0, new Intent(c, ReminderReceiver.class).setData(uri),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static boolean post(Context c, JSONObject plan, JSONObject rule, String date) throws JSONException {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return false;
        String kind = rule.getString("kind");
        String id = rule.getString("id");
        String channel = "alerts." + kind;
        JSONObject labels = plan.getJSONObject("labels");
        String title = labels.getString(kind);
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(channel, title, NotificationManager.IMPORTANCE_DEFAULT));
            if (manager.getNotificationChannel(channel).getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        }
        String body = rule.getString("body");
        if (kind.equals("weekly") && plan.optBoolean("details")) {
            JSONArray days = plan.getJSONArray("days");
            String start = LocalDate.parse(date).minusDays(6).toString();
            int count = 0;
            for (int i = 0; i < days.length(); i++)
                if (start.compareTo(days.getString(i)) <= 0 && date.compareTo(days.getString(i)) >= 0) count++;
            body = labels.getString("summary").replace("#", Integer.toString(count));
        }
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("starmood://reminder/" + kind + "/" + date), c, MainActivity.class);
        long end = LocalDate.parse(date).plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        NotificationCompat.Builder builder = new NotificationCompat.Builder(c, channel)
                .setSmallIcon(R.drawable.ic_reminder).setContentTitle(title).setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setAutoCancel(true).setOnlyAlertOnce(true)
                .setTimeoutAfter(Math.max(1, end - System.currentTimeMillis()))
                .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        if (kind.equals("meds")) {
            builder.setSubText(rule.getString("time"))
                    .addAction(0, labels.getString("taken"), action(c, id, date, "taken"))
                    .addAction(0, labels.getString("snooze") + " " + plan.getInt("snooze") + " min", action(c, id, date, "snooze"))
                    .addAction(0, labels.getString("skip"), action(c, id, date, "skip"));
        }
        try {
            manager.notify(id, NOTIFICATION, builder.build());
            return true;
        } catch (SecurityException denied) { return false; }
    }

    private static synchronized void receive(Context c, Intent intent) throws Exception {
        JSONObject state = read(c);
        if (!state.has("plan")) return;
        JSONObject plan = state.getJSONObject("plan");
        Uri uri = intent.getData();
        if (uri != null && "mood-alert".equals(uri.getScheme())) {
            String id = uri.getPathSegments().get(0);
            String date = uri.getLastPathSegment();
            String verb = uri.getAuthority();
            JSONObject rule = indexed(plan).optJSONObject(id);
            if (rule == null || !"meds".equals(rule.optString("kind"))
                    || !date.equals(state.getJSONObject("active").optString(id))
                    || state.getJSONObject("snoozed").has(id)) return;
            if ("snooze".equals(verb)) {
                state.getJSONObject("snoozed").put(id, System.currentTimeMillis() + plan.getInt("snooze") * 60000L);
                c.getSystemService(NotificationManager.class).cancel(id, NOTIFICATION);
            } else if ("taken".equals(verb) || "skip".equals(verb)) {
                String key = date + "/" + id;
                // The first answer counts until the app has read it. One for another number of doses would be refused there.
                JSONObject pending = state.getJSONObject("pending");
                JSONObject earlier = pending.optJSONObject(key);
                if (earlier == null || earlier.getInt("count") != rule.getInt("count")) pending.put(key, new JSONObject().put("key", key).put("date", date)
                        .put("med", rule.getString("med")).put("slot", rule.getInt("slot"))
                        .put("count", rule.getInt("count")).put("decision", verb));
                cancel(c, state, id);
            }
        }
        update(c, state, Intent.ACTION_TIME_CHANGED.equals(intent.getAction()) || Intent.ACTION_TIMEZONE_CHANGED.equals(intent.getAction()));
    }

    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (intent.getData() == null && !FIRE.equals(action) && !Intent.ACTION_BOOT_COMPLETED.equals(action)
                && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) && !Intent.ACTION_TIME_CHANGED.equals(action)
                && !Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                && !AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action)) return;
        try { receive(context, intent); }
        catch (Exception e) { Log.e("StarMood", "Reminder update failed", e); }
    }
}
