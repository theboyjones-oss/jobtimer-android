package org.jobtimer.app;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import org.json.JSONArray;

/** Vibration, following the Haptic feedback setting (off / light / strong). */
final class Haptics {

    private Haptics() { }

    @SuppressWarnings("deprecation")
    private static Vibrator vib(Context c) {
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager vm = (VibratorManager) c.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm == null ? null : vm.getDefaultVibrator();
        }
        return (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
    }

    /** kind: tap (any button), success, error. */
    static void tap(Context c, String kind) {
        String level = AppSettings.load(c).haptics;
        if ("off".equals(level)) return;
        boolean strong = "strong".equals(level);
        Vibrator v = vib(c);
        if (v == null || !v.hasVibrator()) return;
        try {
            if ("error".equals(kind)) {
                pattern(v, strong ? new long[]{0, 70, 60, 70, 60, 70} : new long[]{0, 40, 50, 40, 50, 40}, strong);
            } else if ("tap".equals(kind)) {
                if (!strong && Build.VERSION.SDK_INT >= 29) v.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK));
                else one(v, strong ? 45 : 10, strong);
            } else {
                if (!strong && Build.VERSION.SDK_INT >= 29) v.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK));
                else one(v, strong ? 70 : 25, strong);
            }
        } catch (Exception ignored) { }
    }

    /** The page's own navigator.vibrate() calls, scaled to the setting. */
    static void pattern(Context c, String json) {
        String level = AppSettings.load(c).haptics;
        if ("off".equals(level)) return;
        boolean strong = "strong".equals(level);
        Vibrator v = vib(c);
        if (v == null || !v.hasVibrator()) return;
        try {
            long[] p;
            String j = json == null ? "" : json.trim();
            if (j.startsWith("[")) {
                JSONArray a = new JSONArray(j);
                p = new long[a.length() + 1];
                for (int i = 0; i < a.length(); i++) p[i + 1] = a.optLong(i);
            } else {
                p = new long[]{0, (long) Double.parseDouble(j.isEmpty() ? "0" : j)};
            }
            if (strong) for (int i = 1; i < p.length; i += 2) p[i] = Math.max(40, Math.round(p[i] * 2.2));
            pattern(v, p, strong);
        } catch (Exception ignored) { }
    }

    @SuppressWarnings("deprecation")
    private static void one(Vibrator v, long ms, boolean strong) {
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, strong ? 255 : VibrationEffect.DEFAULT_AMPLITUDE));
        else v.vibrate(ms);
    }

    @SuppressWarnings("deprecation")
    private static void pattern(Vibrator v, long[] p, boolean strong) {
        boolean any = false;
        for (int i = 1; i < p.length; i += 2) if (p[i] > 0) any = true;
        if (!any) { v.cancel(); return; }
        if (Build.VERSION.SDK_INT >= 26) {
            int[] amp = new int[p.length];
            for (int i = 0; i < p.length; i++) amp[i] = (i % 2 == 1) ? (strong ? 255 : VibrationEffect.DEFAULT_AMPLITUDE) : 0;
            v.vibrate(VibrationEffect.createWaveform(p, amp, -1));
        } else {
            v.vibrate(p, -1);
        }
    }
}
