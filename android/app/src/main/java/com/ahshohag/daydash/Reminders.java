package com.ahshohag.daydash;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/** Stores the reminder list sent by the web app and turns it into real Android alarms + notifications. */
public final class Reminders {
    static final String CHANNEL = "daydash_reminders";
    static final String PREFS = "daydash_reminders";
    static final String KEY_LIST = "list";
    static final String KEY_FIRED = "fired";
    static final String KEY_LANG = "lang";
    static final String KEY_NEXT = "armed";
    /** true while the app screen is visible: the web app shows its own toast then. */
    public static volatile boolean appVisible = false;

    private Reminders() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Task, event and habit reminders");
        nm.createNotificationChannel(ch);
    }

    /** Save the new list and (re)arm every alarm. Called by the web app after any change. */
    static void setList(Context c, String json) {
        try {
            JSONObject root = new JSONObject(json);
            JSONArray items = root.optJSONArray("items");
            prefs(c).edit().putString(KEY_LIST, items == null ? "[]" : items.toString())
                    .putString(KEY_LANG, root.optString("lang", "en")).apply();
        } catch (Exception e) { return; }
        armAll(c);
    }

    static int reqCode(String key) { return key.hashCode(); }

    static PendingIntent pending(Context c, String key, String title, String body, String route, long at, int flags) {
        Intent i = new Intent(c, ReminderReceiver.class);
        i.setAction("com.ahshohag.daydash.REMIND");
        i.setData(android.net.Uri.parse("daydash://r/" + android.net.Uri.encode(key)));   // makes every alarm unique
        i.putExtra("k", key).putExtra("title", title).putExtra("body", body).putExtra("route", route).putExtra("at", at);
        return PendingIntent.getBroadcast(c, reqCode(key), i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean canExact(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
    }

    /** Cancel old alarms, then set one alarm per future reminder in the saved list. */
    static void armAll(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences p = prefs(c);
        // cancel alarms armed last time
        Set<String> old = p.getStringSet(KEY_NEXT, new HashSet<>());
        for (String k : old) {
            PendingIntent pi = pending(c, k, "", "", "", 0, PendingIntent.FLAG_NO_CREATE);
            if (pi != null) { am.cancel(pi); pi.cancel(); }
        }
        Set<String> armed = new HashSet<>();
        long now = System.currentTimeMillis();
        boolean exact = canExact(c);
        try {
            JSONArray a = new JSONArray(p.getString(KEY_LIST, "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                long at = o.getLong("at");
                if (at <= now) continue;
                String k = o.getString("k");
                PendingIntent pi = pending(c, k, o.optString("title"), o.optString("body"), o.optString("route"), at, PendingIntent.FLAG_UPDATE_CURRENT);
                try {
                    if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                    else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                } catch (SecurityException se) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                }
                armed.add(k);
            }
        } catch (Exception ignored) { }
        p.edit().putStringSet(KEY_NEXT, armed).apply();
    }

    static void markFired(Context c, String key) {
        SharedPreferences p = prefs(c);
        Set<String> s = new HashSet<>(p.getStringSet(KEY_FIRED, new HashSet<>()));
        s.add(key);
        p.edit().putStringSet(KEY_FIRED, s).apply();
    }

    /** Keys shown while the app was closed; the web app marks them done, then the list is cleared. */
    static String takeFired(Context c) {
        SharedPreferences p = prefs(c);
        Set<String> s = p.getStringSet(KEY_FIRED, new HashSet<>());
        JSONArray a = new JSONArray();
        for (String k : s) a.put(k);
        p.edit().remove(KEY_FIRED).apply();
        return a.toString();
    }

    static void show(Context c, String key, String title, String body, String route) {
        ensureChannel(c);
        Intent open = new Intent(c, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra("route", route == null ? "" : route);
        PendingIntent tap = PendingIntent.getActivity(c, reqCode(key), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_notify)
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setContentIntent(tap);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.notify(Math.abs(key.hashCode()), b.build());
    }
}
