package com.ledgerlustre.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.telephony.SmsMessage;
import android.util.Log;

public class SmsReceiver extends BroadcastReceiver {
    private static final String TAG = "SmsReceiver";

    @Override
    public void onReceive(Context context, Intent intent) {
        if ("android.provider.Telephony.SMS_RECEIVED".equals(intent.getAction())) {
            Bundle bundle = intent.getExtras();
            if (bundle != null) {
                try {
                    Object[] pdus = (Object[]) bundle.get("pdus");
                    if (pdus != null) {
                        for (Object pdu : pdus) {
                            String format = bundle.getString("format");
                            SmsMessage smsMessage;
                            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                                smsMessage = SmsMessage.createFromPdu((byte[]) pdu, format);
                            } else {
                                smsMessage = SmsMessage.createFromPdu((byte[]) pdu);
                            }

                            String sender = smsMessage.getDisplayOriginatingAddress();
                            String body = smsMessage.getDisplayMessageBody();
                            long timestamp = smsMessage.getTimestampMillis();

                            Log.d(TAG, "Received SMS from " + sender + ": " + body);

                            // Send to our Capacitor plugin
                            NativeSms.onSmsReceived(sender, body, timestamp);
                        }
                    }
                } catch (Exception e) {
                    Log.e(TAG, "Error parsing SMS", e);
                }
            }
        }
    }
}
