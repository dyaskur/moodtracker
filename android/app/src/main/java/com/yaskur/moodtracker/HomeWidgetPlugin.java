package com.yaskur.moodtracker;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the app offer its widget, because some launchers make it hard to find in their list. */
@CapacitorPlugin(name = "HomeWidget")
public final class HomeWidgetPlugin extends Plugin {
    /** asked: the launcher took the request. It doesn't say whether the person then accepted. */
    @PluginMethod
    public void add(PluginCall call) {
        boolean asked = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
            asked = manager != null && manager.isRequestPinAppWidgetSupported()
                    && manager.requestPinAppWidget(new ComponentName(getContext(), MoodWidget.class), null, null);
        }
        call.resolve(new JSObject().put("asked", asked));
    }

    @PluginMethod
    public void show(PluginCall call) {
        MoodWidget.show(getContext(), call.getString("date", ""), call.getInt("mood", 0));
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
