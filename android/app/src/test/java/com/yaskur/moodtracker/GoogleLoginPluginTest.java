package com.yaskur.moodtracker;

import static org.junit.Assert.assertEquals;

import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.NoCredentialException;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;

@RunWith(RobolectricTestRunner.class)
public class GoogleLoginPluginTest {
    @Test public void onlyAPersonClosingTheSheetCancels() {
        assertEquals("cancelled", GoogleLoginPlugin.reason(new GetCredentialCancellationException("activity is cancelled by the user.")));
        assertEquals("cancelled", GoogleLoginPlugin.reason(new GetCredentialCancellationException()));
        assertEquals("unavailable", GoogleLoginPlugin.reason(new GetCredentialCancellationException("[16] Account reauth failed.")));
        assertEquals("unavailable", GoogleLoginPlugin.reason(new NoCredentialException()));
    }
}
