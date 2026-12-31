package com.yaskur.moodtracker;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import android.content.Context;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;

@RunWith(RobolectricTestRunner.class)
public class SessionStorePluginTest {
    @Test public void theLoginStaysInTheFolderAndroidNeverBacksUp() throws Exception {
        Context context = RuntimeEnvironment.getApplication();
        assertNull(SessionStorePlugin.read(context));
        SessionStorePlugin.write(context, "first");
        SessionStorePlugin.write(context, "second");
        assertEquals("second", SessionStorePlugin.read(context));
        assertEquals(context.getNoBackupFilesDir(), SessionStorePlugin.file(context).getParentFile());
    }
}
