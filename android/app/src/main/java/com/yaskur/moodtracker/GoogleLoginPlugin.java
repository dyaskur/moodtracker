package com.yaskur.moodtracker;

import android.os.CancellationSignal;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

/** Google's own sheet with the accounts on this phone. Our server checks the token that comes back; nothing here is trusted. */
@CapacitorPlugin(name = "GoogleLogin")
public class GoogleLoginPlugin extends Plugin {
    /** Rejects with 'cancelled' when the person closed the sheet, and with 'unavailable' when the browser should take over. */
    @PluginMethod public void signIn(PluginCall call) {
        String clientId = call.getString("clientId", "");
        String nonce = call.getString("nonce", "");
        if (clientId.isEmpty() || nonce.isEmpty()) { call.reject("unavailable"); return; }
        getActivity().runOnUiThread(() -> {
            try {
                var option = new GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build();
                var request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
                CredentialManager.create(getContext()).getCredentialAsync(getActivity(), request, new CancellationSignal(), Runnable::run,
                        new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                            @Override public void onResult(GetCredentialResponse response) { finish(call, response.getCredential()); }
                            @Override public void onError(GetCredentialException e) { call.reject(reason(e)); }
                        });
            } catch (RuntimeException e) { call.reject("unavailable"); }
        });
    }

    private static void finish(PluginCall call, Credential credential) {
        try {
            if (!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) { call.reject("unavailable"); return; }
            call.resolve(new JSObject().put("idToken", GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken()));
        } catch (RuntimeException e) { call.reject("unavailable"); }
    }

    /** Play services also says 'cancelled' when Google doesn't know this app's signing key: "[16] Account reauth failed." */
    static String reason(GetCredentialException e) {
        String message = String.valueOf(e.getMessage());
        return e instanceof GetCredentialCancellationException && !message.contains("reauth") ? "cancelled" : "unavailable";
    }
}
