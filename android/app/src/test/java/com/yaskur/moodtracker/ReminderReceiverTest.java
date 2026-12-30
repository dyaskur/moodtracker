package com.yaskur.moodtracker;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import java.io.File;
import java.nio.file.Files;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = {26, 34})
public class ReminderReceiverTest {
    private Context context;
    private File file;
    private JSONObject plan;
    private JSONObject rule;
    private NotificationManager manager;
    private static final String ID = "med-x-1";

    @Before public void setup() throws Exception {
        context = RuntimeEnvironment.getApplication();
        manager = context.getSystemService(NotificationManager.class);
        file = new File(context.getNoBackupFilesDir(), "reminders.json");
        rule = new JSONObject().put("id", ID).put("kind", "meds").put("med", "x")
                .put("slot", 1).put("count", 2).put("time", "09:00").put("body", "Dose 2 of 2");
        plan = new JSONObject().put("date", LocalDate.now().toString()).put("snooze", 10)
                .put("labels", new JSONObject("{meds:'Medication',taken:'Taken',skip:'Skip',snooze:'Snooze'}"))
                .put("rules", new JSONArray().put(rule));
    }

    private JSONObject state() throws Exception { return new JSONObject(new String(Files.readAllBytes(file.toPath()))); }

    private Notification fire() throws Exception {
        ReminderReceiver.configure(context, plan);
        JSONObject state = state();
        state.getJSONObject("due").put(ID, System.currentTimeMillis());
        Files.write(file.toPath(), state.toString().getBytes());
        new ReminderReceiver().onReceive(context, new Intent("com.yaskur.moodtracker.FIRE"));
        return shadowOf(manager).getNotification(ID, 7);
    }

    @Test public void firstDecisionWinsAndSurvivesRestart() throws Exception {
        Notification alert = fire();
        assertEquals(3, alert.actions.length);
        ReminderReceiver receiver = new ReminderReceiver();
        receiver.onReceive(context, shadowOf(alert.actions[0].actionIntent).getSavedIntent());
        receiver.onReceive(context, shadowOf(alert.actions[2].actionIntent).getSavedIntent());
        receiver.onReceive(context, new Intent(Intent.ACTION_BOOT_COMPLETED));
        JSONArray queue = ReminderReceiver.pending(context);
        assertEquals(1, queue.length());
        assertEquals("taken", queue.getJSONObject(0).getString("decision"));
        assertEquals(1, queue.getJSONObject(0).getInt("slot"));
        ReminderReceiver.ack(context, queue.getJSONObject(0).getString("key"));
        assertEquals(0, ReminderReceiver.pending(context).length());
    }

    @Test public void skipIsDistinct() throws Exception {
        Notification alert = fire();
        new ReminderReceiver().onReceive(context, shadowOf(alert.actions[2].actionIntent).getSavedIntent());
        assertEquals("skip", ReminderReceiver.pending(context).getJSONObject(0).getString("decision"));
    }

    @Test public void snoozeIsCancelledByManualEntry() throws Exception {
        Notification alert = fire();
        new ReminderReceiver().onReceive(context, shadowOf(alert.actions[1].actionIntent).getSavedIntent());
        assertTrue(state().getJSONObject("snoozed").has(ID));
        assertEquals(0, ReminderReceiver.pending(context).length());
        rule.put("done", true);
        ReminderReceiver.configure(context, plan);
        assertFalse(state().getJSONObject("snoozed").has(ID));
        assertNull(shadowOf(manager).getNotification(ID, 7));
    }

    @Test public void newTextKeepsASnoozeAndReplacesAVisibleAlert() throws Exception {
        Notification alert = fire();
        rule.put("body", "Private");
        ReminderReceiver.configure(context, plan);
        assertEquals("Private", shadowOf(manager).getNotification(ID, 7).extras.getString(Notification.EXTRA_TEXT));
        new ReminderReceiver().onReceive(context, shadowOf(alert.actions[1].actionIntent).getSavedIntent());
        long until = state().getJSONObject("snoozed").getLong(ID);
        rule.put("body", "Dose 2 of 2");
        ReminderReceiver.configure(context, plan);
        assertEquals(until, state().getJSONObject("snoozed").getLong(ID));
        assertNull(shadowOf(manager).getNotification(ID, 7)); // still snoozed, so not back early
    }

    @Test public void firstAnswerStaysWhenTheDoseAlertsAgain() throws Exception {
        new ReminderReceiver().onReceive(context, shadowOf(fire().actions[0].actionIntent).getSavedIntent());
        rule.put("time", "10:00");
        new ReminderReceiver().onReceive(context, shadowOf(fire().actions[2].actionIntent).getSavedIntent());
        assertEquals(1, ReminderReceiver.pending(context).length());
        assertEquals("taken", ReminderReceiver.pending(context).getJSONObject(0).getString("decision"));
    }

    @Test public void clockChangeShowsAnOverdueDoseButNotAnEarlyOne() throws Exception {
        for (String time : new String[]{"23:59", "00:00"}) {
            rule.put("time", time);
            ReminderReceiver.configure(context, plan);
            JSONObject state = state();
            state.getJSONObject("due").put(ID, System.currentTimeMillis());
            state.getJSONObject("dueDay").put(ID, LocalDate.now().toString());
            Files.write(file.toPath(), state.toString().getBytes());
            new ReminderReceiver().onReceive(context, new Intent(Intent.ACTION_TIMEZONE_CHANGED));
            assertEquals(time.equals("00:00"), shadowOf(manager).getNotification(ID, 7) != null);
            assertTrue(state().getJSONObject("due").getLong(ID) > System.currentTimeMillis());
        }
    }

    @Test public void zoneChangeGoesByTheDayAnAlertWasMeantFor() throws Exception {
        rule.put("time", "00:00"); // already past, in every zone
        for (int days : new int[]{1, 0}) {
            ReminderReceiver.configure(context, plan);
            JSONObject state = state();
            // The stored instant is on the other day here: tomorrow's alert looks like today's, and the other way round.
            state.getJSONObject("due").put(ID, System.currentTimeMillis() + (1 - days) * 86400000L);
            state.getJSONObject("dueDay").put(ID, LocalDate.now().plusDays(days).toString());
            Files.write(file.toPath(), state.toString().getBytes());
            new ReminderReceiver().onReceive(context, new Intent(Intent.ACTION_TIMEZONE_CHANGED));
            assertEquals(days == 0, shadowOf(manager).getNotification(ID, 7) != null);
        }
    }

    @Test public void removingRuleInvalidatesActionsAndAlarm() throws Exception {
        Notification alert = fire();
        plan.put("rules", new JSONArray());
        ReminderReceiver.configure(context, plan);
        new ReminderReceiver().onReceive(context, shadowOf(alert.actions[0].actionIntent).getSavedIntent());
        assertEquals(0, ReminderReceiver.pending(context).length());
        assertNull(shadowOf(context.getSystemService(AlarmManager.class)).peekNextScheduledAlarm());
    }

    @Test public void localTimeWeeklyAndOneTimeBoundaries() throws Exception {
        ZonedDateTime now = LocalDate.of(2026, 12, 30).atTime(8, 0).atZone(ZoneId.systemDefault());
        long ms = now.toInstant().toEpochMilli();
        String date = now.toLocalDate().toString();
        rule.put("done", true);
        assertEquals(now.plusDays(1).plusHours(1).toInstant().toEpochMilli(), ReminderReceiver.next(rule, date, "", ms));
        rule.put("until", "2026-12-31");
        assertEquals(0, ReminderReceiver.next(rule, date, "", ms));
        rule.remove("until");
        rule.put("weekday", 0);
        assertEquals(now.plusDays(4).plusHours(1).toInstant().toEpochMilli(), ReminderReceiver.next(rule, date, "", ms));
    }

    @Test public void rebootAndZoneChangeKeepLocalTime() throws Exception {
        TimeZone old = TimeZone.getDefault();
        try {
            ReminderReceiver.configure(context, plan);
            for (String action : new String[]{Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_TIMEZONE_CHANGED}) {
                if (action.equals(Intent.ACTION_TIMEZONE_CHANGED)) TimeZone.setDefault(TimeZone.getTimeZone("Asia/Bangkok"));
                new ReminderReceiver().onReceive(context, new Intent(action));
                long at = state().getJSONObject("due").getLong(ID);
                assertTrue(at > System.currentTimeMillis());
                assertEquals(9, java.time.Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault()).getHour());
            }
        } finally { TimeZone.setDefault(old); }
    }

    @Test public void allKindsAtSameTimeAndPrivateWeeklySummary() throws Exception {
        JSONObject labels = plan.getJSONObject("labels");
        labels.put("summary", "Logged # days");
        plan.put("details", true).put("days", new JSONArray().put(LocalDate.now().toString())
                .put(LocalDate.now().minusDays(6).toString()).put(LocalDate.now().minusDays(7).toString()));
        for (String kind : new String[]{"weekly", "journal", "goals", "mood"}) {
            labels.put(kind, kind);
            plan.getJSONArray("rules").put(new JSONObject().put("kind", kind).put("id", kind)
                    .put("body", "Open report").put("time", "09:00"));
        }
        ReminderReceiver.configure(context, plan);
        JSONObject state = state();
        for (String id : new String[]{ID, "weekly", "journal", "goals", "mood"})
            state.getJSONObject("due").put(id, System.currentTimeMillis());
        Files.write(file.toPath(), state.toString().getBytes());
        new ReminderReceiver().onReceive(context, new Intent("com.yaskur.moodtracker.FIRE"));
        assertEquals(5, shadowOf(manager).getAllNotifications().size());
        Notification weekly = shadowOf(manager).getNotification("weekly", 7);
        assertEquals("Logged 2 days", weekly.extras.getString(Notification.EXTRA_TEXT));
        assertTrue(weekly.actions == null || weekly.actions.length == 0);
        plan.put("details", false);
        ReminderReceiver.configure(context, plan);
        assertNull(shadowOf(manager).getNotification("weekly", 7));
    }

    @Test public void snoozeFiresAgainWithoutRecordingADose() throws Exception {
        Notification alert = fire();
        ReminderReceiver receiver = new ReminderReceiver();
        receiver.onReceive(context, shadowOf(alert.actions[1].actionIntent).getSavedIntent());
        JSONObject state = state();
        state.getJSONObject("snoozed").put(ID, System.currentTimeMillis());
        Files.write(file.toPath(), state.toString().getBytes());
        receiver.onReceive(context, new Intent("com.yaskur.moodtracker.FIRE"));
        assertNotNull(shadowOf(manager).getNotification(ID, 7));
        assertEquals(0, ReminderReceiver.pending(context).length());
    }
}
