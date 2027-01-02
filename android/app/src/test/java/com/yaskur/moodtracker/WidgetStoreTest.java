package com.yaskur.moodtracker;

import static org.junit.Assert.*;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.graphics.Color;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.os.Bundle;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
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
    public void snapshotAndGoalToggleUseMonotonicSeqAndRevisionScopedAck() throws Exception {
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
        JSONArray firstPending = WidgetStore.pending(context);
        assertEquals(1, firstPending.length());
        String key = firstPending.getJSONObject(0).getString("key");
        long seq1 = firstPending.getJSONObject(0).getLong("seq");
        assertTrue(seq1 > 0);
        assertTrue(firstPending.getJSONObject(0).getBoolean("done"));

        // Re-saving stale snapshot before ack must keep the optimistic toggle intact.
        WidgetStore.saveSnapshot(context, snapshot);
        assertTrue(WidgetStore.goalsForDay(context, today).get(0).done);

        // A second toggle replaces the queued entry with a strictly larger sequence number.
        assertTrue(WidgetStore.toggleGoal(context, today, "g1"));
        JSONArray secondPending = WidgetStore.pending(context);
        long seq2 = secondPending.getJSONObject(0).getLong("seq");
        assertTrue(seq2 > seq1);
        assertFalse(secondPending.getJSONObject(0).getBoolean("done"));

        // Acknowledging the older sequence must NOT remove the newer toggle.
        WidgetStore.ack(context, key, seq1);
        assertEquals(1, WidgetStore.pending(context).length());
        assertEquals(seq2, WidgetStore.pending(context).getJSONObject(0).getLong("seq"));

        // Acknowledging the matching sequence removes it cleanly.
        WidgetStore.ack(context, key, seq2);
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
        assertEquals(today + ", " + context.getString(R.string.widget_logged_short),
                MoodStripWidget.descriptionFor(context, week.get(6)));
        assertEquals(28, WidgetStore.historyForDays(context, today, 28).size());

        Bundle compact = new Bundle();
        compact.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 60);
        compact.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 60);
        assertEquals(R.layout.mood_badge_widget, MoodBadgeWidget.buildViews(context, compact).getLayoutId());

        Bundle wide = new Bundle();
        wide.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 140);
        wide.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 60);
        assertEquals(R.layout.mood_badge_wide_widget, MoodBadgeWidget.buildViews(context, wide).getLayoutId());

        Bundle tall = new Bundle();
        tall.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250);
        tall.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 140);
        assertEquals(R.layout.mood_strip_week_widget, MoodStripWidget.buildViews(context, compact).getLayoutId());
        assertEquals(R.layout.mood_strip_month_widget, MoodStripWidget.buildViews(context, tall).getLayoutId());

        Bundle shortRow = new Bundle();
        shortRow.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250);
        shortRow.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 48);
        assertEquals(R.layout.quick_actions_compact_widget, QuickActionsWidget.buildViews(context, shortRow).getLayoutId());

        Bundle square = new Bundle();
        square.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 140);
        square.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 120);
        assertEquals(R.layout.quick_actions_widget, QuickActionsWidget.buildViews(context, tall).getLayoutId());
        assertEquals(R.layout.quick_actions_grid_widget, QuickActionsWidget.buildViews(context, square).getLayoutId());

        assertEquals(2, DailyGoalsWidget.maxRowsForHeight(96, 2));
        assertEquals(1, DailyGoalsWidget.maxRowsForHeight(96, 4));
        assertEquals(3, DailyGoalsWidget.maxRowsForHeight(110, 3));
        assertEquals(2, DailyGoalsWidget.maxRowsForHeight(110, 5));
        assertEquals(4, DailyGoalsWidget.maxRowsForHeight(150, 6));
        assertNotNull(DailyGoalsWidget.buildViews(context, tall));
    }

    @Test
    public void moodThemeAndAppColorPaletteSyncToWidgets() throws Exception {
        String today = WidgetStore.today();
        JSONObject light = new JSONObject()
                .put("card", "#f2f3ed").put("chip", "#e5f2d6").put("text", "#333632")
                .put("muted", "#6a6e67").put("accent", "#37844c").put("onAccent", "#ffffff").put("faint", "#d9dbd4");
        JSONObject dark = new JSONObject()
                .put("card", "#282828").put("chip", "#3c5744").put("text", "#edeeea")
                .put("muted", "#a3a69f").put("accent", "#37844c").put("onAccent", "#ffffff").put("faint", "#4a4b48");
        JSONObject snapshot = new JSONObject()
                .put("date", today)
                .put("logged", true)
                .put("mood", 5)
                .put("showMood", true)
                .put("beans", "garden")
                .put("palette", new JSONObject().put("mode", "dark").put("light", light).put("dark", dark))
                .put("goals", new JSONArray())
                .put("history", new JSONArray());

        WidgetStore.saveSnapshot(context, snapshot);
        assertEquals("garden", WidgetStore.beansTheme(context));
        assertEquals(R.drawable.bean_garden_5, WidgetStore.beanRes(context, 5));
        assertEquals(R.drawable.bean_classic_1, WidgetStore.beanResForTheme("classic", 1));
        assertEquals(R.drawable.bean_tea_3, WidgetStore.beanResForTheme("tea", 3));
        assertEquals(R.drawable.bean_stars_4, WidgetStore.beanResForTheme("unknown", 4));

        WidgetStore.Palette resolvedDark = WidgetStore.palette(context);
        assertEquals(0xFF282828, resolvedDark.card);
        assertEquals(0xFF3C5744, resolvedDark.chip);
        assertEquals(0xFF37844C, resolvedDark.accent);

        snapshot.getJSONObject("palette").put("mode", "light");
        WidgetStore.saveSnapshot(context, snapshot);
        WidgetStore.Palette resolvedLight = WidgetStore.palette(context);
        assertEquals(0xFFF2F3ED, resolvedLight.card);
        assertEquals(0xFFE5F2D6, resolvedLight.chip);

        snapshot.getJSONObject("palette").put("mode", "system");
        WidgetStore.saveSnapshot(context, snapshot);
        assertTrue(WidgetStore.themeSpec(context).system);
    }

    @Test
    public void reapplyClearsColorFilterAndMeasuresProgressChipBackground() throws Exception {
        String today = WidgetStore.today();
        JSONObject unlogged = new JSONObject()
                .put("date", today)
                .put("logged", false)
                .put("mood", 0)
                .put("showMood", true)
                .put("beans", "stars")
                .put("goals", new JSONArray()
                        .put(new JSONObject().put("id", "g1").put("name", "Water").put("emoji", "💧").put("done", false).put("once", false)))
                .put("history", new JSONArray());
        WidgetStore.saveSnapshot(context, unlogged);

        FrameLayout parent = new FrameLayout(context);
        Bundle weekOpts = new Bundle();
        weekOpts.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 60);
        View stripView = MoodStripWidget.buildViews(context, weekOpts).apply(context, parent);
        ImageView todayImg = stripView.findViewById(R.id.day_img_6);
        assertNotNull(todayImg.getColorFilter());

        Bundle goalsOpts = new Bundle();
        goalsOpts.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 140);
        View goalsView = DailyGoalsWidget.buildViews(context, goalsOpts).apply(context, parent);
        ImageView checkImg = goalsView.findViewById(R.id.goal_check_0);
        assertNotNull(checkImg.getColorFilter());

        // Measure DailyGoalsWidget and confirm the progress chip background fills its wrap_content FrameLayout.
        goalsView.measure(
                View.MeasureSpec.makeMeasureSpec(400, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(220, View.MeasureSpec.EXACTLY));
        View progressBg = goalsView.findViewById(R.id.goals_progress_bg);
        assertTrue(progressBg.getMeasuredWidth() > 0);
        assertTrue(progressBg.getMeasuredHeight() > 0);

        // Now mark both the goal complete and today logged, and reapply onto the SAME view instances.
        JSONObject logged = new JSONObject()
                .put("date", today)
                .put("logged", true)
                .put("mood", 5)
                .put("showMood", true)
                .put("beans", "stars")
                .put("goals", new JSONArray()
                        .put(new JSONObject().put("id", "g1").put("name", "Water").put("emoji", "💧").put("done", true).put("once", false)))
                .put("history", new JSONArray()
                        .put(new JSONObject().put("date", today).put("logged", true).put("mood", 5)));
        WidgetStore.saveSnapshot(context, logged);

        MoodStripWidget.buildViews(context, weekOpts).reapply(context, stripView);
        assertEquals(new PorterDuffColorFilter(Color.TRANSPARENT, PorterDuff.Mode.SRC_ATOP), todayImg.getColorFilter());

        DailyGoalsWidget.buildViews(context, goalsOpts).reapply(context, goalsView);
        assertEquals(new PorterDuffColorFilter(Color.TRANSPARENT, PorterDuff.Mode.SRC_ATOP), checkImg.getColorFilter());
    }
}
