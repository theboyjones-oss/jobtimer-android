package org.jobtimer.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

/** Slim home-screen timer: the running time and job, today's progress, and Start/Pause. */
public class TimerWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        RemoteViews v = build(context);
        for (int id : ids) manager.updateAppWidget(id, v);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle newOptions) {
        manager.updateAppWidget(id, build(context));
    }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, TimerWidget.class));
        if (ids == null || ids.length == 0) return;
        RemoteViews v = build(c);
        for (int id : ids) m.updateAppWidget(id, v);
    }

    static RemoteViews build(Context c) {
        TimerStore s = TimerStore.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_timer);
        long cur = s.current();
        v.setChronometer(R.id.timer_clock, SystemClock.elapsedRealtime() - cur, null, s.running);
        v.setTextViewText(R.id.timer_title, s.active() || !s.title().equals("Part timer")
                ? s.title() + (s.running ? "" : (s.active() ? " · paused" : ""))
                : c.getString(R.string.timer_widget_idle));
        v.setTextViewText(R.id.timer_toggle, c.getString(s.running ? R.string.timer_widget_pause
                : (s.active() ? R.string.timer_widget_resume : R.string.timer_widget_start)));

        String today = "Today " + (s.dayTotal == null || s.dayTotal.isEmpty() ? "0:00" : s.dayTotal);
        if (s.dayTarget != null && !s.dayTarget.isEmpty()) today += " / " + s.dayTarget;
        v.setTextViewText(R.id.timer_today, today);
        v.setProgressBar(R.id.timer_progress, 100, (int) Math.max(0, Math.min(100, Math.round(s.dayPct))), false);
        v.setViewVisibility(R.id.timer_today_box, View.VISIBLE);

        v.setOnClickPendingIntent(R.id.timer_info, TimerCenter.openApp(c, "timer", 40));
        v.setOnClickPendingIntent(R.id.timer_today_box, TimerCenter.openApp(c, "estimator", 41));
        v.setOnClickPendingIntent(R.id.timer_toggle, TimerCenter.broadcast(c, TimerCenter.ACTION_TOGGLE, 42));
        return v;
    }
}
