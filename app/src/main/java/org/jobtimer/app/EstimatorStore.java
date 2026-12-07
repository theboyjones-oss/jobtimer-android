package org.jobtimer.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.Locale;

/** Shared copy of the "Job details & estimator" section, used by the widget and the quick-entry pop-up. */
final class EstimatorStore {

    static final String ACTION_ADD_JOB = "org.jobtimer.app.ADD_JOB";
    static final String ACTION_APPLY = "org.jobtimer.app.APPLY_ESTIMATOR";

    private static final String PREFS = "estimator";

    String title = "", number = "", op = "", hours = "", parts = "", total = "";
    boolean pendingApply = false;

    static EstimatorStore load(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        EstimatorStore s = new EstimatorStore();
        s.title = p.getString("title", "");
        s.number = p.getString("number", "");
        s.op = p.getString("op", "");
        s.hours = p.getString("hours", "");
        s.parts = p.getString("parts", "");
        s.total = p.getString("total", "");
        s.pendingApply = p.getBoolean("pendingApply", false);
        return s;
    }

    void save(Context c) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString("title", title).putString("number", number).putString("op", op)
                .putString("hours", hours).putString("parts", parts).putString("total", total)
                .putBoolean("pendingApply", pendingApply)
                .apply();
    }

    static EstimatorStore fromJson(String json) {
        EstimatorStore s = new EstimatorStore();
        try {
            JSONObject o = new JSONObject(json);
            s.title = o.optString("title", "");
            s.number = o.optString("number", "");
            s.op = o.optString("op", "");
            s.hours = o.optString("hours", "");
            s.parts = o.optString("parts", "");
            s.total = o.optString("total", "");
        } catch (Exception ignored) { }
        return s;
    }

    String toJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("title", title).put("number", number).put("op", op)
                    .put("hours", hours).put("parts", parts);
        } catch (Exception ignored) { }
        return o.toString();
    }

    /** Minutes = hours per part × 60 × parts (same sum as the website). */
    int minutes() {
        try {
            double h = Double.parseDouble(hours.trim());
            double p = Double.parseDouble(parts.trim());
            if (h <= 0 || p <= 0) return 0;
            return (int) Math.round(h * 60 * p);
        } catch (Exception e) {
            return 0;
        }
    }

    static String formatHm(int minutes) {
        return String.format(Locale.UK, "%d:%02d", minutes / 60, minutes % 60);
    }

    String totalLabel() {
        String t = total == null ? "" : total.trim();
        if (t.isEmpty()) t = formatHm(minutes());
        return t.endsWith("hrs") ? t : t + " hrs";
    }

    String jobLabel() {
        StringBuilder sb = new StringBuilder();
        if (!title.trim().isEmpty()) sb.append(title.trim());
        if (!number.trim().isEmpty()) { if (sb.length() > 0) sb.append("  ·  "); sb.append(number.trim()); }
        if (!op.trim().isEmpty()) { if (sb.length() > 0) sb.append("  ·  "); sb.append(op.trim()); }
        return sb.toString();
    }

    String formulaLabel() {
        if (hours.trim().isEmpty() && parts.trim().isEmpty()) return "";
        String h = hours.trim().isEmpty() ? "–" : hours.trim();
        String p = parts.trim().isEmpty() ? "–" : parts.trim();
        return h + " h × " + p;
    }

    /* ---------------- Widget ---------------- */

    static void updateWidgets(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, EstimatorWidget.class));
        if (ids == null || ids.length == 0) return;
        RemoteViews v = buildViews(c);
        for (int id : ids) m.updateAppWidget(id, v);
    }

    static RemoteViews buildViews(Context c) {
        EstimatorStore s = load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_estimator);

        String job = s.jobLabel();
        v.setTextViewText(R.id.widget_job, job.isEmpty() ? c.getString(R.string.widget_tap_to_set) : job);
        String formula = s.formulaLabel();
        v.setTextViewText(R.id.widget_formula, formula);
        v.setViewVisibility(R.id.widget_formula, formula.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.widget_total, s.totalLabel());

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

        Intent edit = new Intent(c, QuickEntryActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        v.setOnClickPendingIntent(R.id.widget_info, PendingIntent.getActivity(c, 1, edit, flags));

        Intent add = new Intent(c, MainActivity.class).setAction(ACTION_ADD_JOB)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.widget_add, PendingIntent.getActivity(c, 2, add, flags));
        return v;
    }
}
