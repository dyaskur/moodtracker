package com.yaskur.moodtracker.wear;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import com.google.android.gms.wearable.DataClient;
import com.google.android.gms.wearable.DataEventBuffer;
import com.google.android.gms.wearable.DataItem;
import com.google.android.gms.wearable.PutDataRequest;
import com.google.android.gms.wearable.Wearable;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class WatchActivity extends Activity implements DataClient.OnDataChangedListener {
    private static final int[] BEANS = {0, R.drawable.bean1, R.drawable.bean2, R.drawable.bean3, R.drawable.bean4, R.drawable.bean5};
    private static final int[] LABELS = {0, R.string.widget_1, R.string.widget_2, R.string.widget_3, R.string.widget_4, R.string.widget_5};
    private static final int[] TODAY = {R.string.widget_logged, R.string.widget_today_1, R.string.widget_today_2,
            R.string.widget_today_3, R.string.widget_today_4, R.string.widget_today_5};
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable midnight = this::refresh;
    private DataClient client;
    private ScrollView scroll;
    private LinearLayout content;
    private String channel = "";
    private String day = "";
    private int generation;
    private int selected;
    private boolean saving;
    private boolean started;
    private long lastAction;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        client = Wearable.getDataClient(this);
        lastAction = getPreferences(MODE_PRIVATE).getLong("lastAction", 0);
        scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.BLACK);
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER_HORIZONTAL);
        content.setPadding(dp(8), dp(32), dp(8), dp(44));
        scroll.addView(content);
        setContentView(scroll);
        label(getString(R.string.loading));
    }

    @Override protected void onStart() {
        super.onStart();
        started = true;
        client.addListener(this);
        refresh();
    }

    @Override protected void onStop() {
        started = false;
        client.removeListener(this);
        handler.removeCallbacks(midnight);
        generation++;
        selected = 0;
        super.onStop();
    }

    @Override public void onDataChanged(DataEventBuffer ignored) { refresh(); }

    private void refresh() {
        int request = ++generation;
        handler.removeCallbacks(midnight);
        java.time.ZonedDateTime now = java.time.ZonedDateTime.now();
        handler.postDelayed(midnight, java.time.Duration.between(now,
                now.toLocalDate().plusDays(1).atStartOfDay(now.getZone())).toMillis() + 100);
        client.getDataItems().addOnSuccessListener(items -> {
            try {
                if (request != generation) return;
                JSONObject state = new JSONObject();
                List<JSONObject> actions = new ArrayList<>();
                for (DataItem item : items) {
                    byte[] data = item.getData();
                    if (data == null) continue;
                    String path = item.getUri().getPath();
                    if (path == null || !path.startsWith("/journal/")) continue;
                    JSONObject json = new JSONObject(new String(data, StandardCharsets.UTF_8));
                    if (path.equals("/journal/state")) state = json;
                    else if (path.startsWith("/journal/action/")) actions.add(json);
                }
                render(state, actions);
            } catch (JSONException e) {
                retry();
            } finally {
                items.release();
            }
        }).addOnFailureListener(e -> { if (request == generation) retry(); });
    }

    private void render(JSONObject state, List<JSONObject> actions) throws JSONException {
        String today = LocalDate.now().toString();
        String next = state.optString("channel");
        if (!next.equals(channel) || !today.equals(day)) selected = 0;
        channel = next;
        day = today;
        if (selected != 0) return;
        content.removeAllViews();
        if (channel.isEmpty()) {
            label(getString(R.string.connect));
            button(getString(R.string.retry), v -> refresh());
            return;
        }
        boolean current = day.equals(state.optString("date"));
        boolean logged = current && state.optBoolean("logged");
        int mood = current ? state.optInt("mood") : 0;
        JSONArray goals = current ? state.optJSONArray("goals") : null;
        boolean pending = false;
        actions.sort(Comparator.comparingLong(a -> a.optLong("at")));
        for (JSONObject a : actions) {
            if (!channel.equals(a.optString("channel"))) continue;
            pending = true;
            lastAction = Math.max(lastAction, a.optLong("at"));
            if (!day.equals(a.optString("date"))) continue;
            if (a.has("mood")) {
                logged = true;
                mood = 0; // A pending check-in never reveals the selected mood.
            } else if (goals != null) {
                for (int i = 0; i < goals.length(); i++) {
                    JSONObject goal = goals.getJSONObject(i);
                    if (goal.getString("id").equals(a.optString("goal"))) goal.put("done", a.getBoolean("done"));
                }
            }
        }
        label(getString(logged && mood >= 0 && mood <= 5 ? TODAY[mood] : R.string.widget_0));
        row(5, 3, mood);
        row(2, 1, mood);
        if (pending) label(getString(R.string.pending)).setTextColor(0xffffd45c);
        if (goals != null && goals.length() > 0) {
            label(getString(R.string.goals));
            for (int i = 0; i < goals.length(); i++) {
                JSONObject goal = goals.getJSONObject(i);
                boolean done = goal.getBoolean("done");
                String id = goal.getString("id");
                button((done ? "✓ " : "○ ") + goal.optString("emoji") + " " + goal.getString("name"),
                        v -> queue(0, id, !done)).setTextColor(done ? 0xffffd45c : Color.WHITE);
            }
        }
    }

    private void queue(int mood, String goal, boolean done) {
        if (saving || channel.isEmpty()) return;
        if (!day.equals(LocalDate.now().toString())) { refresh(); return; }
        saving = true;
        // Kept, so that a clock set back can't make a newer change look older than one the phone already has.
        lastAction = Math.max(System.currentTimeMillis(), lastAction + 1);
        getPreferences(MODE_PRIVATE).edit().putLong("lastAction", lastAction).apply();
        try {
            JSONObject action = new JSONObject().put("date", day).put("channel", channel).put("at", lastAction);
            if (goal == null) action.put("mood", mood);
            else action.put("goal", goal).put("done", done);
            PutDataRequest request = PutDataRequest.create("/journal/action/" + UUID.randomUUID())
                    .setData(action.toString().getBytes(StandardCharsets.UTF_8)).setUrgent();
            client.putDataItem(request).addOnCompleteListener(result -> {
                saving = false;
                selected = 0;
                if (!result.isSuccessful()) Toast.makeText(this, R.string.failed, Toast.LENGTH_SHORT).show();
                if (started) refresh();
            });
        } catch (JSONException e) {
            saving = false;
            retry();
        }
    }

    private void row(int first, int last, int mood) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER);
        content.addView(row);
        for (int i = first; i >= last; i--) {
            int value = i;
            ImageButton bean = new ImageButton(this);
            bean.setImageResource(BEANS[i]);
            bean.setScaleType(android.widget.ImageView.ScaleType.FIT_CENTER);
            bean.setContentDescription(getString(LABELS[i]));
            bean.setPadding(dp(5), dp(5), dp(5), dp(5));
            bean.setBackgroundColor(Color.TRANSPARENT);
            bean.setAlpha(mood == 0 || mood == i ? 1f : 0.48f);
            bean.setOnClickListener(v -> {
                selected = value;
                content.removeAllViews();
                label(getString(LABELS[value]));
                button(getString(R.string.save), b -> queue(value, null, false)).setTextColor(0xffffd45c);
                button(getString(R.string.cancel), b -> { selected = 0; refresh(); });
                scroll.scrollTo(0, 0);
            });
            int size = Math.min(dp(56), (getResources().getDisplayMetrics().widthPixels - dp(16)) / 3);
            row.addView(bean, size, size);
        }
    }

    private void retry() {
        selected = 0;
        content.removeAllViews();
        button(getString(R.string.retry), v -> refresh());
    }

    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }

    private TextView label(String text) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(15);
        view.setTextColor(Color.WHITE);
        view.setGravity(Gravity.CENTER);
        view.setPadding(dp(12), dp(5), dp(12), dp(5));
        content.addView(view, getResources().getDisplayMetrics().widthPixels - dp(42), -2);
        return view;
    }

    private TextView button(String text, View.OnClickListener listener) {
        TextView view = label(text);
        view.setMinHeight(dp(48));
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(24));
        bg.setColor(0xff2c2f63);
        view.setBackground(bg);
        ((LinearLayout.LayoutParams) view.getLayoutParams()).topMargin = dp(5);
        view.setOnClickListener(listener);
        view.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View host, android.view.accessibility.AccessibilityNodeInfo info) {
                super.onInitializeAccessibilityNodeInfo(host, info);
                info.setClassName("android.widget.Button");
            }
        });
        return view;
    }
}
