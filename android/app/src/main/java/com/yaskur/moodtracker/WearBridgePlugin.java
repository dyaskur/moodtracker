package com.yaskur.moodtracker;

import android.net.Uri;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.wearable.DataClient;
import com.google.android.gms.wearable.DataItem;
import com.google.android.gms.wearable.PutDataRequest;
import com.google.android.gms.wearable.Wearable;
import java.nio.charset.StandardCharsets;

/** Play services holds pending actions until the unlocked journal acknowledges each unique URI. */
@CapacitorPlugin(name = "WearBridge")
public final class WearBridgePlugin extends Plugin {
    private static final String PREFIX = "/journal/action/";
    private DataClient client() { return Wearable.getDataClient(getContext()); }

    @PluginMethod
    public void publish(PluginCall call) {
        byte[] data = call.getString("state", "").getBytes(StandardCharsets.UTF_8);
        if (data.length > 100000) {
            call.reject("Watch update too large");
            return;
        }
        client().putDataItem(PutDataRequest.create("/journal/state").setData(data).setUrgent())
                .addOnSuccessListener(item -> call.resolve())
                .addOnFailureListener(error -> call.reject("Watch unavailable", error));
    }

    @PluginMethod
    public void pending(PluginCall call) {
        client().getDataItems(Uri.parse("wear://*" + PREFIX), DataClient.FILTER_PREFIX)
                .addOnSuccessListener(items -> {
                    JSArray actions = new JSArray();
                    try {
                        for (DataItem item : items) {
                            byte[] data = item.getData();
                            if (data != null) actions.put(new JSObject().put("uri", item.getUri().toString())
                                    .put("payload", new String(data, StandardCharsets.UTF_8)));
                        }
                        call.resolve(new JSObject().put("actions", actions));
                    } finally {
                        items.release();
                    }
                }).addOnFailureListener(error -> call.reject("Watch unavailable", error));
    }

    @PluginMethod
    public void acknowledge(PluginCall call) {
        Uri uri = Uri.parse(call.getString("uri", ""));
        if (!"wear".equals(uri.getScheme()) || uri.getPath() == null || !uri.getPath().startsWith(PREFIX)) {
            call.reject("Invalid watch action");
            return;
        }
        client().deleteDataItems(uri).addOnSuccessListener(count -> call.resolve())
                .addOnFailureListener(error -> call.reject("Could not acknowledge watch action", error));
    }
}
