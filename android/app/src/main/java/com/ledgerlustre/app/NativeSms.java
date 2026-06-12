package com.ledgerlustre.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.util.Log;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "NativeSms",
    permissions = {
        @Permission(
            alias = "sms",
            strings = {
                Manifest.permission.RECEIVE_SMS,
                Manifest.permission.READ_SMS
            }
        )
    }
)
public class NativeSms extends Plugin {

    private static final String TAG = "NativeSms";

    // Static reference so BroadcastReceiver can push events to JS
    private static NativeSms instance;

    @Override
    public void load() {
        super.load();
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        instance = null;
    }

    // -----------------------------------------------------------------------
    // Called by SmsReceiver to push a real-time incoming SMS to JavaScript
    // -----------------------------------------------------------------------
    public static void onSmsReceived(String sender, String body, long timestamp) {
        if (instance != null) {
            JSObject data = new JSObject();
            data.put("sender", sender);
            data.put("body", body);
            data.put("timestamp", timestamp);
            instance.notifyListeners("onSMSArrive", data, true);
        }
    }

    // -----------------------------------------------------------------------
    // checkPermissions
    // -----------------------------------------------------------------------
    @PluginMethod
    @Override
    public void checkPermissions(PluginCall call) {
        boolean hasReceive = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED;
        boolean hasRead = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED;

        JSObject ret = new JSObject();
        ret.put("sms", (hasReceive && hasRead) ? "granted" : "denied");
        call.resolve(ret);
    }

    // -----------------------------------------------------------------------
    // requestPermissions
    // -----------------------------------------------------------------------
    @PluginMethod
    @Override
    public void requestPermissions(PluginCall call) {
        boolean hasReceive = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED;
        boolean hasRead = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED;

        if (hasReceive && hasRead) {
            JSObject ret = new JSObject();
            ret.put("sms", "granted");
            call.resolve(ret);
        } else {
            requestPermissionForAlias("sms", call, "smsPermissionResult");
        }
    }

    // -----------------------------------------------------------------------
    // Callback after user responds to permission dialog
    // -----------------------------------------------------------------------
    @PermissionCallback
    public void smsPermissionResult(PluginCall call) {
        boolean hasReceive = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED;
        boolean hasRead = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED;

        JSObject ret = new JSObject();
        ret.put("sms", (hasReceive && hasRead) ? "granted" : "denied");
        call.resolve(ret);
    }

    // -----------------------------------------------------------------------
    // readInbox — reads ALL SMS (inbox type=1 + sent type=2).
    // Uses the standard content://sms URI which works on every Android OEM.
    // LIMIT is applied in Java (not SQL) for maximum compatibility.
    // Each result: { sender, body, timestamp, direction }
    // -----------------------------------------------------------------------
    @PluginMethod
    public void readInbox(PluginCall call) {
        boolean hasRead = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED;

        if (!hasRead) {
            call.reject("READ_SMS permission not granted");
            return;
        }

        int limit = call.getInt("limit", 500);
        if (limit > 1000) limit = 1000;

        JSArray results = new JSArray();

        // Read inbox (received bank alerts, debits, credits — type=1)
        readSmsFromUri("content://sms/inbox", 1, limit, results);

        // Read sent (UPI outgoing confirmations — type=2)
        // Use a smaller limit for sent since most financial SMS come from banks
        readSmsFromUri("content://sms/sent", 2, 200, results);

        JSObject ret = new JSObject();
        ret.put("messages", results);
        call.resolve(ret);
    }

    /**
     * Helper: query a single SMS URI folder and append results into jsArray.
     *
     * @param uriString  e.g. "content://sms/inbox" or "content://sms/sent"
     * @param smsType    1 = inbox, 2 = sent
     * @param limit      max rows to read
     * @param out        JSArray to append to
     */
    private void readSmsFromUri(String uriString, int smsType, int limit, JSArray out) {
        try {
            Uri uri = Uri.parse(uriString);
            String[] projection = new String[]{"address", "body", "date"};
            // Sort newest first; LIMIT is NOT added here — done via cursor count below
            String sortOrder = "date DESC";

            Cursor cursor = getContext().getContentResolver().query(
                    uri, projection, null, null, sortOrder);

            if (cursor == null) {
                Log.w(TAG, "Null cursor for " + uriString);
                return;
            }

            int addrIdx = cursor.getColumnIndex("address");
            int bodyIdx = cursor.getColumnIndex("body");
            int dateIdx = cursor.getColumnIndex("date");

            int count = 0;
            String direction = (smsType == 2) ? "outgoing" : "incoming";

            while (cursor.moveToNext() && count < limit) {
                String sender    = addrIdx >= 0 ? cursor.getString(addrIdx) : "";
                String body      = bodyIdx  >= 0 ? cursor.getString(bodyIdx)  : "";
                long   timestamp = dateIdx  >= 0 ? cursor.getLong(dateIdx)    : 0L;

                JSObject msg = new JSObject();
                msg.put("sender",    sender    != null ? sender : "");
                msg.put("body",      body      != null ? body   : "");
                msg.put("timestamp", timestamp);
                msg.put("direction", direction);
                out.put(msg);
                count++;
            }
            cursor.close();

            Log.d(TAG, "Read " + count + " messages from " + uriString);
        } catch (Exception e) {
            Log.e(TAG, "Error reading " + uriString + ": " + e.getMessage());
        }
    }
}

