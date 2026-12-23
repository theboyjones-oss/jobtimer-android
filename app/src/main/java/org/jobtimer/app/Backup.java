package org.jobtimer.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** Backups of JobTimer's data: saved to Downloads/JobTimer (newest 8 kept), or shared by email etc. */
final class Backup {

    static final String FOLDER = "JobTimer";
    static final int KEEP = 8;

    private Backup() { }

    static String fileName() {
        return "JobTimer-backup-" + new SimpleDateFormat("yyyy-MM-dd", Locale.UK).format(new Date()) + ".json";
    }

    /** Returns where it went, e.g. "Downloads/JobTimer". Throws on failure. */
    static String save(Context c, String json) throws Exception {
        byte[] data = json.getBytes(StandardCharsets.UTF_8);
        String name = fileName();
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver cr = c.getContentResolver();
            Uri col = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
            String rel = Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER + "/";
            // replace today's backup if there is one
            for (Uri u : ours(cr, col, rel)) {
                if (name.equals(nameOf(cr, u))) cr.delete(u, null, null);
            }
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, rel);
            Uri uri = cr.insert(col, v);
            if (uri == null) throw new Exception("Couldn't create the backup file.");
            try (OutputStream os = cr.openOutputStream(uri)) {
                if (os == null) throw new Exception("Couldn't write the backup file.");
                os.write(data);
            }
            List<Uri> all = ours(cr, col, rel);   // newest first
            for (int i = KEEP; i < all.size(); i++) cr.delete(all.get(i), null, null);
            return "Downloads/" + FOLDER;
        } else {
            File dir = new File(c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), FOLDER);
            if (!dir.exists() && !dir.mkdirs()) throw new Exception("Couldn't create the backup folder.");
            try (FileOutputStream os = new FileOutputStream(new File(dir, name))) { os.write(data); }
            File[] files = dir.listFiles((d, n) -> n.startsWith("JobTimer-backup-"));
            if (files != null && files.length > KEEP) {
                Arrays.sort(files, (a, b) -> b.getName().compareTo(a.getName()));
                for (int i = KEEP; i < files.length; i++) files[i].delete();
            }
            return "JobTimer's own Downloads folder";
        }
    }

    private static List<Uri> ours(ContentResolver cr, Uri col, String rel) {
        List<Uri> out = new ArrayList<>();
        String[] proj = {MediaStore.MediaColumns._ID};
        try (Cursor cur = cr.query(col, proj,
                MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE 'JobTimer-backup-%'",
                new String[]{rel}, MediaStore.MediaColumns.DISPLAY_NAME + " DESC")) {
            if (cur != null) while (cur.moveToNext()) out.add(Uri.withAppendedPath(col, String.valueOf(cur.getLong(0))));
        } catch (Exception ignored) { }
        return out;
    }

    private static String nameOf(ContentResolver cr, Uri u) {
        try (Cursor cur = cr.query(u, new String[]{MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
            if (cur != null && cur.moveToFirst()) return cur.getString(0);
        } catch (Exception ignored) { }
        return "";
    }

    static Intent shareIntent(Context c, String json) throws Exception {
        File dir = new File(c.getCacheDir(), "backups");
        if (!dir.exists()) dir.mkdirs();
        File f = new File(dir, fileName());
        try (FileOutputStream os = new FileOutputStream(f)) { os.write(json.getBytes(StandardCharsets.UTF_8)); }
        Uri uri = FileProvider.getUriForFile(c, c.getPackageName() + ".files", f);
        Intent send = new Intent(Intent.ACTION_SEND)
                .setType("application/json")
                .putExtra(Intent.EXTRA_STREAM, uri)
                .putExtra(Intent.EXTRA_SUBJECT, "JobTimer backup " + new SimpleDateFormat("d MMM yyyy", Locale.UK).format(new Date()))
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return Intent.createChooser(send, "Share JobTimer backup");
    }
}
