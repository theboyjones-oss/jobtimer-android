package org.jobtimer.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Pause/Resume from the notification or timer widget, the alert alarms, and re-arming after a restart. */
public class TimerReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent == null ? null : intent.getAction();
        if (a == null) return;
        switch (a) {
            case TimerCenter.ACTION_TOGGLE: {
                synchronized (TimerStore.LOCK) {
                    TimerStore s = TimerStore.load(c);
                    s.toggle();
                    s.save(c);
                }
                Haptics.tap(c, "success");
                TimerCenter.refresh(c);
                MainActivity.pushTimerToPage();
                break;
            }
            case TimerCenter.ACTION_ESTIMATE:
                TimerCenter.estimateDue(c);
                break;
            case TimerCenter.ACTION_SHIFT:
                TimerCenter.shiftDue(c);
                break;
            case Intent.ACTION_BOOT_COMPLETED:
            case Intent.ACTION_MY_PACKAGE_REPLACED:
                TimerCenter.refresh(c);
                TimerCenter.scheduleShift(c);
                break;
            default:
                break;
        }
    }
}
