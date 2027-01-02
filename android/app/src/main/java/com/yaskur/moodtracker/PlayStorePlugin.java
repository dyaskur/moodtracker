package com.yaskur.moodtracker;

import com.android.billingclient.api.*;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.Consumer;

/** Play supplies all prices. Only the server verifies, grants and acknowledges purchases. */
@CapacitorPlugin(name = "PlayStore")
public final class PlayStorePlugin extends Plugin {
    private static final String LIFE = "cloud_lifetime";
    private static final String INAPP = BillingClient.ProductType.INAPP;
    private BillingClient client;
    private PluginCall checkout;
    private final List<Consumer<BillingResult>> waiting = new ArrayList<>(); // for the connection, on the main thread only

    private static boolean ok(BillingResult result) {
        return result.getResponseCode() == BillingClient.BillingResponseCode.OK;
    }

    private void ready(PluginCall call, Runnable task) {
        getActivity().runOnUiThread(() -> {
            if (client == null) {
                client = BillingClient.newBuilder(getContext()).setListener(this::updated)
                        .enableAutoServiceReconnection()
                        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()).build();
            }
            if (client.isReady()) { task.run(); return; }
            waiting.add(result -> { if (result != null && ok(result)) task.run(); else call.reject("unavailable"); });
            if (waiting.size() > 1) return; // already connecting
            client.startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(BillingResult result) { connected(result); }
                @Override public void onBillingServiceDisconnected() { connected(null); }
            });
        });
    }

    /** Everything that waits is answered once, so a later reconnection can't start a second checkout. */
    private void connected(BillingResult result) {
        getActivity().runOnUiThread(() -> {
            List<Consumer<BillingResult>> tasks = new ArrayList<>(waiting);
            waiting.clear();
            for (Consumer<BillingResult> task : tasks) task.accept(result);
        });
    }

    private void updated(BillingResult result, List<Purchase> purchases) {
        PluginCall call = checkout;
        checkout = null;
        if (call == null) return; // A foreground restore also discovers deferred purchases.
        if (!ok(result) || purchases == null) {
            call.reject(result.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED ? "cancelled" : "unavailable");
            return;
        }
        JSArray receipts = new JSArray();
        collect(receipts, purchases);
        call.resolve(new JSObject().put("receipts", receipts));
    }

    private static void collect(JSArray receipts, List<Purchase> purchases) {
        for (Purchase purchase : purchases) {
            for (String product : purchase.getProducts()) {
                if (!LIFE.equals(product)) continue;
                receipts.put(new JSObject().put("product", product).put("token", purchase.getPurchaseToken())
                        .put("pending", purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED)
                        .put("acknowledged", purchase.isAcknowledged()));
            }
        }
    }

    @PluginMethod public void restore(PluginCall call) {
        ready(call, () -> client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(INAPP).build(), (result, purchases) -> {
            if (!ok(result)) { call.reject("unavailable"); return; }
            JSArray receipts = new JSArray();
            collect(receipts, purchases);
            call.resolve(new JSObject().put("receipts", receipts));
        }));
    }

    @PluginMethod public void offers(PluginCall call) { ready(call, () -> query(call, false)); }
    @PluginMethod public void buy(PluginCall call) { ready(call, () -> query(call, true)); }

    private void query(PluginCall call, boolean buying) {
        String product = call.getString("product", "");
        if (!LIFE.equals(product)) { call.reject("invalid"); return; }
        var item = QueryProductDetailsParams.Product.newBuilder().setProductId(LIFE).setProductType(INAPP).build();
        var params = QueryProductDetailsParams.newBuilder().setProductList(Collections.singletonList(item)).build();
        client.queryProductDetailsAsync(params, (result, response) -> {
            if (!ok(result)) { call.reject("unavailable"); return; }
            for (ProductDetails details : response.getProductDetailsList()) {
                if (details.getOneTimePurchaseOfferDetailsList() == null) continue;
                var options = details.getOneTimePurchaseOfferDetailsList();
                ProductDetails.OneTimePurchaseOfferDetails selected = null;
                for (var option : options) {
                    if (!"buy".equals(option.getPurchaseOptionId())) continue;
                    if (option.getOfferId() == null) selected = option;
                    if (call.getBoolean("launch", false) && "launch".equals(option.getOfferId())) {
                        selected = option;
                        break;
                    }
                }
                if (selected != null) {
                    offer(call, buying, details, selected.getOfferToken(), selected.getFormattedPrice(), selected.getOfferId() != null);
                    return;
                }
            }
            call.reject("unavailable");
        });
    }

    private void offer(PluginCall call, boolean buying, ProductDetails details, String token, String price, boolean launch) {
        if (!buying) {
            call.resolve(new JSObject().put("price", price).put("launch", launch));
            return;
        }
        String account = call.getString("account", "");
        if (account.isEmpty() || account.length() > 64 || !price.equals(call.getString("price"))
                || launch != call.getBoolean("launch", false)) { call.reject("changed"); return; }
        var params = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details).setOfferToken(token).build();
        var flow = BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(params))
                .setObfuscatedAccountId(account).build();
        getActivity().runOnUiThread(() -> {
            if (checkout != null) { call.reject("busy"); return; }
            checkout = call;
            BillingResult result = client.launchBillingFlow(getActivity(), flow);
            if (!ok(result) && checkout != null) updated(result, null);
        });
    }

    @Override protected void handleOnDestroy() {
        if (client != null) client.endConnection();
        checkout = null;
    }
}
