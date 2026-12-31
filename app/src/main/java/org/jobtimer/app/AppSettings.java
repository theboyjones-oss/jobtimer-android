package org.jobtimer.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/** App settings the phone needs when the page isn't open: notification, alerts and haptics. */
final class AppSettings {

    private static final String PREFS = "settings";
    static final Object LOCK = new Object();

    boolean timerNotification = true;
    boolean estimateAlert = true;
    boolean shiftReminder = false;
    int shiftHour = 16, shiftMinute = 0;
    boolean[] shiftDays = {false, true, true, true, true, true, false}; // Sun..Sat (Calendar order - 1)
    String haptics = "light";  // off | light | strong
    String shiftDoneDate = ""; // yyyy-MM-dd of the last "Shift done"

    static AppSettings load(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AppSettings s = new AppSettings();
        s.timerNotification = p.getBoolean("timerNotification", true);
        s.estimateAlert = p.getBoolean("estimateAlert", true);
        s.shiftReminder = p.getBoolean("shiftReminder", false);
        s.shiftHour = p.getInt("shiftHour", 16);
        s.shiftMinute = p.getInt("shiftMinute", 0);
        String days = p.getString("shiftDays", "0111110");
        for (int i = 0; i < 7 && i < days.length(); i++) s.shiftDays[i] = days.charAt(i) == '1';
        s.haptics = p.getString("haptics", "light");
        s.shiftDoneDate = p.getString("shiftDoneDate", "");
        return s;
    }

    void save(Context c) {
        StringBuilder d = new StringBuilder();
        for (boolean b : shiftDays) d.append(b ? '1' : '0');
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putBoolean("timerNotification", timerNotification).putBoolean("estimateAlert", estimateAlert)
                .putBoolean("shiftReminder", shiftReminder).putInt("shiftHour", shiftHour).putInt("shiftMinute", shiftMinute)
                .putString("shiftDays", d.toString()).putString("haptics", haptics).putString("shiftDoneDate", shiftDoneDate)
                .apply();
    }

    /** Page settings card -> phone. Days in the JSON are Mon..Sun. */
    void merge(String json) {
        try {
            JSONObject o = new JSONObject(json);
            timerNotification = o.optBoolean("timerNotification", timerNotification);
            estimateAlert = o.optBoolean("estimateAlert", estimateAlert);
            shiftReminder = o.optBoolean("shiftReminder", shiftReminder);
            String t = o.optString("shiftTime", "");
            if (t.matches("\\d{1,2}:\\d{2}")) {
                shiftHour = Integer.parseInt(t.split(":")[0]);
                shiftMinute = Integer.parseInt(t.split(":")[1]);
            }
            JSONArray days = o.optJSONArray("shiftDays");
            if (days != null && days.length() == 7) {
                for (int i = 0; i < 7; i++) shiftDays[(i + 1) % 7] = days.optBoolean(i, false);
            }
            haptics = o.optString("haptics", haptics);
        } catch (Exception ignored) { }
    }
}
