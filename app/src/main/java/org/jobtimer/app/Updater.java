package org.jobtimer.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Checks GitHub for a newer release, downloads its APK and hands it to Android's installer. */
final class Updater {

    static final String RELEASES = "https://api.github.com/repos/theboyjones-oss/jobtimer-android/releases/latest";

    interface Progress { void update(int pct); }

    private Updater() { }

    /** Runs on a background thread. Returns JSON for the page. */
    static String check(Context c) {
        JSONObject out = new JSONObject();
        String current = currentVersion(c);
        try {
            out.put("current", current);
            HttpURLConnection con = (HttpURLConnection) new URL(RELEASES).openConnection();
            con.setRequestProperty("Accept", "application/vnd.github+json");
            con.setRequestProperty("User-Agent", "JobTimer-Android/" + current);
            con.setConnectTimeout(15000);
            con.setReadTimeout(20000);
            int code = con.getResponseCode();
            if (code != 200) throw new Exception("GitHub said " + code);
            String body;
            try (InputStream in = con.getInputStream()) { body = new String(MainActivity.readAll(in), "UTF-8"); }
            JSONObject rel = new JSONObject(body);
            String tag = rel.optString("tag_name", "");
            String latest = tag.replaceFirst("^v", "").replaceFirst("-build-.*$", "");
            String url = "";
            long size = 0;
            JSONArray assets = rel.optJSONArray("assets");
            if (assets != null) for (int i = 0; i < assets.length(); i++) {
                JSONObject a = assets.getJSONObject(i);
                if ("JobTimer.apk".equals(a.optString("name"))) { url = a.optString("browser_download_url"); size = a.optLong("size"); }
            }
            out.put("ok", true).put("latest", latest).put("tag", tag).put("url", url).put("size", size)
                    .put("newer", !url.isEmpty() && compare(latest, current) > 0);
        } catch (Exception e) {
            try { out.put("ok", false).put("error", "Couldn't check for updates. Check your connection and try again."); } catch (Exception ignored) { }
        }
        return out.toString();
    }

    /** 2.10 > 2.9.1 */
    static int compare(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length ? num(x[i]) : 0, q = i < y.length ? num(y[i]) : 0;
            if (p != q) return p < q ? -1 : 1;
        }
        return 0;
    }

    private static int num(String s) {
        try { return Integer.parseInt(s.replaceAll("\\D.*$", "")); } catch (Exception e) { return 0; }
    }

    static String currentVersion(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
    }

    /** Background thread. Returns the APK, or throws with a message for the user. */
    static File download(Context c, String url, long expected, Progress p) throws Exception {
        if (!url.startsWith("https://github.com/theboyjones-oss/jobtimer-android/")) throw new Exception("Unexpected download address.");
        File dir = new File(c.getCacheDir(), "updates");
        if (!dir.exists()) dir.mkdirs();
        File f = new File(dir, "JobTimer-update.apk");
        if (f.exists()) f.delete();
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setInstanceFollowRedirects(true);
        con.setRequestProperty("User-Agent", "JobTimer-Android");
        con.setConnectTimeout(20000);
        con.setReadTimeout(30000);
        // GitHub redirects to its download host; follow it by hand if Java didn't (https -> https)
        int code = con.getResponseCode();
        for (int hops = 0; (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) && hops < 5; hops++) {
            String loc = con.getHeaderField("Location");
            con.disconnect();
            con = (HttpURLConnection) new URL(loc).openConnection();
            con.setRequestProperty("User-Agent", "JobTimer-Android");
            code = con.getResponseCode();
        }
        if (code != 200) throw new Exception("Download failed (" + code + ").");
        long total = con.getContentLengthLong() > 0 ? con.getContentLengthLong() : expected;
        long got = 0;
        int last = -1;
        try (InputStream in = con.getInputStream(); FileOutputStream out = new FileOutputStream(f)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                got += n;
                if (total > 0) {
                    int pct = (int) (got * 100 / total);
                    if (pct != last) { last = pct; p.update(pct); }
                }
            }
        }
        if (expected > 0 && got != expected) throw new Exception("The download was cut short. Try again.");
        PackageInfo info = c.getPackageManager().getPackageArchiveInfo(f.getAbsolutePath(), 0);
        if (info == null || !c.getPackageName().equals(info.packageName)) throw new Exception("That download isn't a JobTimer update.");
        return f;
    }

    static boolean canInstall(Context c) {
        return Build.VERSION.SDK_INT < 26 || c.getPackageManager().canRequestPackageInstalls();
    }

    static Intent installIntent(Context c, File f) {
        Uri uri = FileProvider.getUriForFile(c, c.getPackageName() + ".files", f);
        return new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
    }
}
