package com.yaskur.moodtracker;

import android.content.Context;
import android.util.AtomicFile;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** Keeps the login of cloud sync out of Android's backups and phone transfers. The journal does go along, so the web view's own storage can't hold it. */
@CapacitorPlugin(name = "SessionStore")
public final class SessionStorePlugin extends Plugin {
    static File file(Context context) { return new File(context.getNoBackupFilesDir(), "session"); }

    static String read(Context context) throws IOException {
        try { return new String(new AtomicFile(file(context)).readFully(), StandardCharsets.UTF_8); }
        catch (FileNotFoundException e) { return null; }
    }

    static void write(Context context, String token) throws IOException {
        AtomicFile file = new AtomicFile(file(context));
        FileOutputStream out = file.startWrite();
        try {
            out.write(token.getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
        } catch (IOException e) { file.failWrite(out); throw e; }
    }

    @PluginMethod public void get(PluginCall call) {
        try { call.resolve(new JSObject().put("token", read(getContext()))); }
        catch (IOException e) { call.reject("unavailable"); }
    }

    @PluginMethod public void set(PluginCall call) {
        String token = call.getString("token", "");
        if (token.isEmpty()) { call.reject("empty"); return; }
        try { write(getContext(), token); call.resolve(); }
        catch (IOException e) { call.reject("unavailable"); }
    }

    @PluginMethod public void clear(PluginCall call) {
        new AtomicFile(file(getContext())).delete();
        if (file(getContext()).exists()) call.reject("unavailable"); else call.resolve();
    }
}
