package org.jobtimer.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** Timer notification, the "estimated time is up" and shift-end alerts, and the timer widget refresh. */
final class TimerCenter {

    static final String CH_TIMER = "timer";
    static final String CH_ALERTS = "alerts";
    static final int ID_TIMER = 1, ID_ESTIMATE = 2, ID_SHIFT = 3;

    static final String ACTION_TOGGLE = "org.jobtimer.app.TIMER_TOGGLE";
    static final String ACTION_ESTIMATE = "org.jobtimer.app.ESTIMATE_DUE";
    static final String ACTION_SHIFT = "org.jobtimer.app.SHIFT_REMINDER";
    static final String ACTION_OPEN_TAB = "org.jobtimer.app.OPEN_TAB";

    private TimerCenter() { }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel t = new NotificationChannel(CH_TIMER, "Timer", NotificationManager.IMPORTANCE_LOW);
        t.setDescription("The running timer, with Pause and Resume");
        t.setShowBadge(false);
        nm.createNotificationChannel(t);
        NotificationChannel a = new NotificationChannel(CH_ALERTS, "Alerts", NotificationManager.IMPORTANCE_HIGH);
        a.setDescription("Estimated time is up, and the shift-end reminder");
        a.enableVibration(true);
        a.setVibrationPattern(new long[]{0, 450, 200, 450, 200, 450});
        nm.createNotificationChannel(a);
    }

    static boolean canNotify(Context c) {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return false;
        return NotificationManagerCompat.from(c).areNotificationsEnabled();
    }

    /** Re-draws everything that shows the timer. Call after any change. */
    static void refresh(Context c) {
        TimerStore s = TimerStore.load(c);
        AppSettings st = AppSettings.load(c);
        showTimer(c, s, st);
        scheduleEstimate(c, s, st);
        TimerWidget.updateAll(c);
    }

    static PendingIntent openApp(Context c, String tab, int req) {
        Intent i = new Intent(c, MainActivity.class).setAction(ACTION_OPEN_TAB).putExtra("tab", tab)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent broadcast(Context c, String action, int req) {
        Intent i = new Intent(c, TimerReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void showTimer(Context c, TimerStore s, AppSettings st) {
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        if (!st.timerNotification || !s.active() || !canNotify(c)) { nm.cancel(ID_TIMER); return; }
        channels(c);
        long cur = s.current();
        String text;
        if (s.running) {
            text = s.estimateMs > 0 ? (cur < s.estimateMs ? "Estimate " + TimerStore.hms(s.estimateMs) : "Over the estimate of " + TimerStore.hms(s.estimateMs)) : "Timing";
        } else {
            text = "Paused at " + TimerStore.hms(cur);
        }
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_TIMER)
                .setSmallIcon(R.drawable.ic_stat_timer)
                .setContentTitle(s.title())
                .setContentText(text)
                .setOngoing(s.running)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(openApp(c, "timer", 20))
                .addAction(s.running ? R.drawable.ic_pause : R.drawable.ic_play, s.running ? "Pause" : "Resume",
                        broadcast(c, ACTION_TOGGLE, 21));
        if (s.running) b.setUsesChronometer(true).setShowWhen(true).setWhen(System.currentTimeMillis() - cur);
        else b.setUsesChronometer(false).setShowWhen(false);
        try { nm.notify(ID_TIMER, b.build()); } catch (SecurityException ignored) { }
    }

    static boolean exactAllowed(Context c) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = c.getSystemService(AlarmManager.class);
        return am != null && am.canScheduleExactAlarms();
    }

    private static void setAlarm(Context c, long at, PendingIntent pi) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        try {
            if (exactAllowed(c)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    private static void scheduleEstimate(Context c, TimerStore s, AppSettings st) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = broadcast(c, ACTION_ESTIMATE, 22);
        if (am == null) return;
        long cur = s.current();
        if (st.estimateAlert && s.running && s.estimateMs > 0 && cur < s.estimateMs) {
            setAlarm(c, System.currentTimeMillis() + (s.estimateMs - cur), pi);
        } else {
            am.cancel(pi);
        }
    }

    /** The estimate alarm went off: check it's still true, then alert. */
    static void estimateDue(Context c) {
        TimerStore s = TimerStore.load(c);
        AppSettings st = AppSettings.load(c);
        if (!st.estimateAlert || !s.running || s.estimateMs <= 0) return;
        if (s.current() < s.estimateMs - 5000) { refresh(c); return; }   // timer changed since; reschedule
        alert(c, ID_ESTIMATE, "Estimated time is up", s.title() + ": " + TimerStore.hms(s.estimateMs) + " estimate reached", "timer");
        showTimer(c, s, st);
    }

    static void scheduleShift(Context c) {
        AppSettings st = AppSettings.load(c);
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = broadcast(c, ACTION_SHIFT, 23);
        if (am == null) return;
        am.cancel(pi);
        if (!st.shiftReminder) return;
        Calendar now = Calendar.getInstance();
        for (int d = 0; d < 8; d++) {
            Calendar at = Calendar.getInstance();
            at.add(Calendar.DAY_OF_YEAR, d);
            at.set(Calendar.HOUR_OF_DAY, st.shiftHour);
            at.set(Calendar.MINUTE, st.shiftMinute);
            at.set(Calendar.SECOND, 0);
            at.set(Calendar.MILLISECOND, 0);
            if (!at.after(now)) continue;
            if (!st.shiftDays[at.get(Calendar.DAY_OF_WEEK) - 1]) continue;
            setAlarm(c, at.getTimeInMillis(), pi);
            return;
        }
    }

    static void shiftDue(Context c) {
        AppSettings st = AppSettings.load(c);
        Calendar now = Calendar.getInstance();
        boolean today = st.shiftDays[now.get(Calendar.DAY_OF_WEEK) - 1];
        if (st.shiftReminder && today && !today().equals(st.shiftDoneDate)) {
            alert(c, ID_SHIFT, "Shift ending soon", "Time to wrap up. Open JobTimer and tap Shift done.", "estimator");
        }
        scheduleShift(c);
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.UK).format(new Date());
    }

    static void alert(Context c, int id, String title, String text, String tab) {
        if (!canNotify(c)) return;
        channels(c);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_ALERTS)
                .setSmallIcon(R.drawable.ic_stat_timer)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVibrate(new long[]{0, 450, 200, 450, 200, 450})
                .setAutoCancel(true)
                .setContentIntent(openApp(c, tab, 30 + id));
        try { NotificationManagerCompat.from(c).notify(id, b.build()); } catch (SecurityException ignored) { }
    }
}
