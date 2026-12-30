package com.yaskur.moodtracker;

import android.Manifest;
import android.app.ActivityManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONObject;

@CapacitorPlugin(name = "Reminders", permissions = {
    @Permission(alias = "alerts", strings = {Manifest.permission.POST_NOTIFICATIONS})
})
public final class RemindersPlugin extends Plugin {
    @PluginMethod public void status(PluginCall call) {
        NotificationManager notifications = getContext().getSystemService(NotificationManager.class);
        JSArray blocked = new JSArray();
        if (Build.VERSION.SDK_INT >= 26) {
            for (NotificationChannel channel : notifications.getNotificationChannels()) {
                if (channel.getId().startsWith("alerts.") && channel.getImportance() == 0)
                    blocked.put(channel.getId().substring(7));
            }
        }
        call.resolve(new JSObject().put("enabled", notifications.areNotificationsEnabled())
                .put("exact", ReminderReceiver.exact(getContext()))
                .put("restricted", Build.VERSION.SDK_INT >= 28 && getContext().getSystemService(ActivityManager.class).isBackgroundRestricted())
                .put("blocked", blocked));
    }

    @PluginMethod public void allow(PluginCall call) {
        // Android asks only until it is refused for good. After that, or when only the switch is off, the settings can change it.
        PermissionState state = getPermissionState("alerts");
        if (Build.VERSION.SDK_INT >= 33 && state != PermissionState.DENIED && state != PermissionState.GRANTED) requestPermissionForAlias("alerts", call, "afterAllow");
        else open(call);
    }

    @PermissionCallback private void afterAllow(PluginCall call) { status(call); }

    @PluginMethod public void open(PluginCall call) {
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app);
        if (Build.VERSION.SDK_INT >= 31 && "alarms".equals(call.getString("screen"))) {
            intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, app);
        } else if (Build.VERSION.SDK_INT >= 26) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        }
        try {
            getActivity().startActivity(intent);
            status(call);
        } catch (RuntimeException e) { call.reject("Settings unavailable", e); }
    }

    @PluginMethod public void configure(PluginCall call) {
        try {
            ReminderReceiver.configure(getContext(), new JSONObject(call.getString("plan", "")));
            call.resolve();
        } catch (Exception e) { call.reject("Could not schedule reminders", e); }
    }

    @PluginMethod public void pending(PluginCall call) {
        try { call.resolve(new JSObject().put("actions", ReminderReceiver.pending(getContext()))); }
        catch (Exception e) { call.reject("Could not read actions", e); }
    }

    @PluginMethod public void ack(PluginCall call) {
        try {
            ReminderReceiver.ack(getContext(), call.getString("key", ""));
            call.resolve();
        } catch (Exception e) { call.reject("Could not save acknowledgement", e); }
    }
}
