package com.yaskur.moodtracker;

import static org.junit.Assert.*;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.util.List;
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
public class WidgetStoreTest {
    private Context context;

    @Before
    public void setup() {
        context = RuntimeEnvironment.getApplication();
        WidgetStore.prefs(context).edit().clear().commit();
    }

    @Test
    public void snapshotAndGoalTogglePreservePendingAcrossSync() throws Exception {
        String today = WidgetStore.today();
        JSONObject snapshot = new JSONObject()
                .put("date", today)
                .put("logged", true)
                .put("mood", 4)
                .put("showMood", true)
                .put("goals", new JSONArray()
                        .put(new JSONObject().put("id", "g1").put("name", "Water").put("emoji", "💧").put("done", false).put("once", false))
                        .put(new JSONObject().put("id", "g2").put("name", "One-off").put("emoji", "🌱").put("done", true).put("once", true)))
                .put("history", new JSONArray()
                        .put(new JSONObject().put("date", today).put("logged", true).put("mood", 4)));

        WidgetStore.saveSnapshot(context, snapshot);
        assertTrue(WidgetStore.isTodayLogged(context, today));
        assertEquals(4, WidgetStore.shownMood(context, today));

        assertTrue(WidgetStore.toggleGoal(context, today, "g1"));
        List<WidgetStore.GoalItem> afterToggle = WidgetStore.goalsForDay(context, today);
        assertTrue(afterToggle.get(0).done);
        JSONArray pending = WidgetStore.pending(context);
        assertEquals(1, pending.length());
        assertEquals("g1", pending.getJSONObject(0).getString("id"));
        assertTrue(pending.getJSONObject(0).getBoolean("done"));

        // Re-saving stale snapshot before ack must keep the optimistic toggle intact.
        WidgetStore.saveSnapshot(context, snapshot);
        assertTrue(WidgetStore.goalsForDay(context, today).get(0).done);

        WidgetStore.ack(context, pending.getJSONObject(0).getString("key"));
        assertEquals(0, WidgetStore.pending(context).length());

        // On another day, one-off goals disappear and recurring goals reset to undone.
        List<WidgetStore.GoalItem> tomorrow = WidgetStore.goalsForDay(context, "2099-01-01");
        assertEquals(1, tomorrow.size());
        assertEquals("g1", tomorrow.get(0).id);
        assertFalse(tomorrow.get(0).done);
    }

    @Test
    public void historyRespectsPrivacyAndWidgetLayoutsAdaptToSize() throws Exception {
        String today = WidgetStore.today();
        JSONObject snapshot = new JSONObject()
                .put("date", today)
                .put("logged", true)
                .put("mood", 0)
                .put("showMood", false)
                .put("goals", new JSONArray())
                .put("history", new JSONArray()
                        .put(new JSONObject().put("date", today).put("logged", true).put("mood", 5)));
        WidgetStore.saveSnapshot(context, snapshot);

        List<WidgetStore.DayItem> week = WidgetStore.historyForDays(context, today, 7);
        assertEquals(7, week.size());
        assertTrue(week.get(6).logged);
        assertEquals(0, week.get(6).mood);
        assertEquals(28, WidgetStore.historyForDays(context, today, 28).size());

        Bundle compact = new Bundle();
        compact.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 60);
        compact.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 60);
        RemoteViews badgeCompact = MoodBadgeWidget.buildViews(context, compact);
        assertEquals(R.layout.mood_badge_widget, badgeCompact.getLayoutId());

        Bundle wide = new Bundle();
        wide.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 140);
        wide.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 60);
        RemoteViews badgeWide = MoodBadgeWidget.buildViews(context, wide);
        assertEquals(R.layout.mood_badge_wide_widget, badgeWide.getLayoutId());

        Bundle tall = new Bundle();
        tall.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250);
        tall.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 140);
        assertEquals(R.layout.mood_strip_week_widget, MoodStripWidget.buildViews(context, compact).getLayoutId());
        assertEquals(R.layout.mood_strip_month_widget, MoodStripWidget.buildViews(context, tall).getLayoutId());

        Bundle square = new Bundle();
        square.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 140);
        square.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 120);
        assertEquals(R.layout.quick_actions_widget, QuickActionsWidget.buildViews(context, tall).getLayoutId());
        assertEquals(R.layout.quick_actions_grid_widget, QuickActionsWidget.buildViews(context, square).getLayoutId());

        assertNotNull(DailyGoalsWidget.buildViews(context, tall));
    }
}
