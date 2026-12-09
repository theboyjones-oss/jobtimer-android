package org.jobtimer.app;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Serves JobTimer entirely from inside the app (assets/www), so it never depends on the web host.
 *
 * The page is still presented at https://jobtimer.org/ inside the app, so everything stored on the
 * phone (history, presets, settings, sign-in) and the Firebase setup carry over unchanged. The
 * libraries the page loads from CDNs (Firebase, ZXing scanner, Google Fonts) are answered from the
 * bundled copies too, so the app works fully offline from the very first launch. Only cloud sync
 * and Google sign-in use the internet.
 */
final class BundledSite {

    private static final Pattern ZXING = Pattern.compile("^/npm/@zxing/library(@[^/]+)?/umd/index(\\.min)?\\.js$");
    private static final Pattern FIREBASE = Pattern.compile("^/firebasejs/[^/]+/(firebase-(app|auth|firestore)-compat\\.js)$");

    private BundledSite() { }

    static boolean isSiteHost(String host) {
        return "jobtimer.org".equals(host) || "www.jobtimer.org".equals(host);
    }

    static WebResourceResponse intercept(Context ctx, WebResourceRequest req) {
        if (!"GET".equalsIgnoreCase(req.getMethod())) return null;
        return interceptUrl(ctx, req.getUrl());
    }

    static WebResourceResponse interceptUrl(Context ctx, Uri uri) {
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        String path = uri.getPath() == null ? "/" : uri.getPath();

        if (isSiteHost(host)) {
            if (path.isEmpty() || path.equals("/") || path.equals("/index.html")) {
                return asset(ctx, "www/index.html", "text/html", true);
            }
            if (path.startsWith("/__app/") && !path.contains("..")) {
                WebResourceResponse r = asset(ctx, "www/" + path.substring("/__app/".length()), mimeFor(path), false);
                return r != null ? r : notFound();
            }
            // Everything else the website references (manifest, icons, sw.js) isn't needed in the app.
            return notFound();
        }
        if (host.equals("www.gstatic.com")) {
            java.util.regex.Matcher m = FIREBASE.matcher(path);
            if (m.matches()) return asset(ctx, "www/lib/" + m.group(1), "application/javascript", false);
        }
        if (host.equals("cdn.jsdelivr.net") && ZXING.matcher(path).matches()) {
            return asset(ctx, "www/lib/zxing-library.min.js", "application/javascript", false);
        }
        if (host.equals("fonts.googleapis.com") && path.startsWith("/css")) {
            return asset(ctx, "www/fonts/fonts.css", "text/css", false);
        }
        return null; // anything else (Firebase sync, Google sign-in, links) goes to the network as normal
    }

    private static WebResourceResponse asset(Context ctx, String name, String mime, boolean html) {
        try (InputStream in = ctx.getAssets().open(name)) {
            byte[] data = MainActivity.readAll(in);
            Map<String, String> h = new HashMap<>();
            h.put("Access-Control-Allow-Origin", "*");
            h.put("Cache-Control", html ? "no-cache" : "max-age=31536000");
            String enc = (mime.startsWith("text/") || mime.contains("javascript")) ? "UTF-8" : null;
            return new WebResourceResponse(mime, enc, 200, "OK", h, new ByteArrayInputStream(data));
        } catch (Exception e) {
            return null;
        }
    }

    static WebResourceResponse notFound() {
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeFor(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".html")) return "text/html";
        return "application/octet-stream";
    }
}
