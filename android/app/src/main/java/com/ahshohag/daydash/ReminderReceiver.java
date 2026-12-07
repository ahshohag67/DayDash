package com.ahshohag.daydash;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Fires when an alarm goes off: shows the notification (unless the app is already on screen). */
public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String key = i.getStringExtra("k");
        if (key == null) return;
        if (Reminders.appVisible) return;                 // the web app shows its own toast and marks it done
        Reminders.markFired(c, key);
        Reminders.show(c, key, i.getStringExtra("title"), i.getStringExtra("body"), i.getStringExtra("route"));
    }
}
