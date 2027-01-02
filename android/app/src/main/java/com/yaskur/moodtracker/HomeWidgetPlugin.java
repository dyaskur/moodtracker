package com.yaskur.moodtracker;

import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the app offer its widgets, sync their data, and drain optimistic goal toggles. */
@CapacitorPlugin(name = "HomeWidget")
public final class HomeWidgetPlugin extends Plugin {
    @Override
    public void load() {
        WidgetStore.setPendingListener(() -> notifyListeners("pendingChanged", new JSObject()));
    }

    @Override
    protected void handleOnDestroy() {
        WidgetStore.setPendingListener(null);
        super.handleOnDestroy();
    }

    /** asked: the launcher took the request. It doesn't say whether the person then accepted. */
    @PluginMethod
    public void add(PluginCall call) {
        boolean asked = false;
        String kind = call.getString("kind", "checkin");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
            asked = manager != null && manager.isRequestPinAppWidgetSupported()
                    && manager.requestPinAppWidget(WidgetStore.componentFor(getContext(), kind), null, null);
        }
        call.resolve(new JSObject().put("asked", asked));
    }

    @PluginMethod
    public void show(PluginCall call) {
        MoodWidget.show(getContext(), call.getString("date", ""), call.getInt("mood", 0));
        call.resolve();
    }

    @PluginMethod
    public void sync(PluginCall call) {
        WidgetStore.saveSnapshot(getContext(), call.getData());
        call.resolve();
    }

    @PluginMethod
    public void pending(PluginCall call) {
        call.resolve(new JSObject().put("actions", WidgetStore.pending(getContext())));
    }

    @PluginMethod
    public void ack(PluginCall call) {
        WidgetStore.ack(getContext(), call.getString("key", ""), call.getData().optLong("seq", 0L));
        call.resolve();
    }

    /** The phone's own page for this app, where Xiaomi keeps its "Home screen shortcuts" permission. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getContext().getPackageName(), null)));
        call.resolve();
    }
}
