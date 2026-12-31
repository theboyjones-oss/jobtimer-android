package org.jobtimer.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.util.Locale;

/**
 * The phone's copy of the page's timer (Part timer / Live Tracking), so the notification, the
 * timer widget and the alerts work while the app is closed. Whoever changed it last wins
 * (updatedAt), so a Pause tapped in the notification is picked up when the app opens again.
 */
final class TimerStore {

    private static final String PREFS = "timer";
    /** Held while loading, changing and saving, so the page and the notification/widget can't overwrite each other. */
    static final Object LOCK = new Object();

    boolean running;
    long startTime;      // epoch ms the current run started
    long elapsedMs;      // time banked before the current run
    long updatedAt;
    String label = "";   // job title / number
    String op = "";      // op number
    long estimateMs;     // hours per part × parts, for the "estimated time is up" alert

    // today's progress, for the timer widget
    String dayTotal = "0:00", dayTarget = "";
    double dayPct;

    static TimerStore load(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        TimerStore s = new TimerStore();
        s.running = p.getBoolean("running", false);
        s.startTime = p.getLong("startTime", 0);
        s.elapsedMs = p.getLong("elapsedMs", 0);
        s.updatedAt = p.getLong("updatedAt", 0);
        s.label = p.getString("label", "");
        s.op = p.getString("op", "");
        s.estimateMs = p.getLong("estimateMs", 0);
        s.dayTotal = p.getString("dayTotal", "0:00");
        s.dayTarget = p.getString("dayTarget", "");
        s.dayPct = p.getFloat("dayPct", 0f);
        return s;
    }

    // commit(), not apply(): Pause/Resume from the notification runs in a short-lived broadcast,
    // and a background write could be lost if Android ends the process straight after.
    @android.annotation.SuppressLint("ApplySharedPref")
    void save(Context c) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putBoolean("running", running).putLong("startTime", startTime).putLong("elapsedMs", elapsedMs)
                .putLong("updatedAt", updatedAt).putString("label", label).putString("op", op)
                .putLong("estimateMs", estimateMs)
                .putString("dayTotal", dayTotal).putString("dayTarget", dayTarget).putFloat("dayPct", (float) dayPct)
                .commit();
    }

    long current() {
        return running ? elapsedMs + Math.max(0, System.currentTimeMillis() - startTime) : elapsedMs;
    }

    boolean active() { return running || elapsedMs > 0; }

    void toggle() {
        long now = System.currentTimeMillis();
        if (running) { elapsedMs += Math.max(0, now - startTime); running = false; }
        else { startTime = now; running = true; }
        updatedAt = now;
    }

    /** From the page. Returns false if it's older than what we have (e.g. a Pause from the notification). */
    boolean mergeFromPage(String json) {
        try {
            JSONObject o = new JSONObject(json);
            label = o.optString("label", label);
            op = o.optString("op", op);
            estimateMs = o.optLong("estimateMs", estimateMs);
            long u = o.optLong("updatedAt", 0);
            if (u < updatedAt) return false;
            running = o.optBoolean("running", false);
            startTime = o.optLong("startTime", 0);
            elapsedMs = o.optLong("elapsedMs", 0);
            updatedAt = u;
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    String toJson() {
        try {
            return new JSONObject().put("running", running).put("startTime", startTime).put("elapsedMs", elapsedMs)
                    .put("updatedAt", updatedAt).toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    String title() {
        String t = label == null ? "" : label.trim();
        String o = op == null ? "" : op.trim();
        if (t.isEmpty() && o.isEmpty()) return "Part timer";
        if (t.isEmpty()) return o;
        if (o.isEmpty()) return t;
        return t + " · " + o;
    }

    static String hms(long ms) {
        long s = ms / 1000;
        long h = s / 3600, m = (s % 3600) / 60, sec = s % 60;
        return h > 0 ? String.format(Locale.UK, "%d:%02d:%02d", h, m, sec) : String.format(Locale.UK, "%d:%02d", m, sec);
    }
}
