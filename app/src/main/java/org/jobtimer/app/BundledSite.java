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
                return page(ctx);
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

    /*
     * App-only additions (tab layout for every theme, Midnight theme, Live Tracking dial, Presets screen) are layered on
     * top of the shared index.html when it is served, so the file stays identical to the website's.
     */
    static final String HEAD_INJECT =
            "<script>(function(){try{var K='jobtimer_ui_style_v1',F='jt_midnight_default_v1';"
            + "if(!localStorage.getItem(F)){localStorage.setItem(K,'midnight');localStorage.setItem(F,'1');}"
            + "if(localStorage.getItem(K)==='midnight')document.documentElement.classList.add('jt-mn');"
            + "var D=['aurora','carbon','chrome','ember','bento'],u=localStorage.getItem(K);"
            + "if(D.indexOf(u)>=0){var h=document.documentElement,alt=localStorage.getItem('jt_mode_'+u)==='alt',dk=(['aurora','carbon','ember'].indexOf(u)>=0)!==alt;"
            + "h.classList.add('jt-app');h.classList.add('jt-th-'+u);if(alt)h.classList.add('jt-alt');h.classList.add(dk?'jt-is-dark':'jt-is-light');}"
            + "if(localStorage.getItem('jt_midnight_mode_v1')==='light')document.documentElement.classList.add('jt-mn-light');"
            + "document.documentElement.classList.add('jt-tabs');document.documentElement.setAttribute('data-jt-tab','estimator');"
            + "}catch(e){}})();</script>\n"
            + "<link rel=\"stylesheet\" href=\"/__app/app/app.css\">\n"
            + "<link rel=\"stylesheet\" href=\"/__app/app/themes.css\">\n"
            + "<link rel=\"stylesheet\" href=\"/__app/app/tour.css\">\n";   // help-bubble tour (remove with tour.js)
    static final String BODY_INJECT = "<script src=\"/__app/app/app.js\"></script>\n"
            + "<script src=\"/__app/app/sheetscan.js\"></script>\n"
            + "<script src=\"/__app/app/tour.js\"></script>\n";   // help-bubble tour (remove with tour.css)

    private static WebResourceResponse page(Context ctx) {
        try (InputStream in = ctx.getAssets().open("www/index.html")) {
            String html = new String(MainActivity.readAll(in), java.nio.charset.StandardCharsets.UTF_8);
            int h = html.indexOf("</head>");
            if (h >= 0) html = html.substring(0, h) + HEAD_INJECT + html.substring(h);
            int b = html.lastIndexOf("</body>");
            html = b >= 0 ? html.substring(0, b) + BODY_INJECT + html.substring(b) : html + BODY_INJECT;
            Map<String, String> hd = new HashMap<>();
            hd.put("Cache-Control", "no-cache");
            return new WebResourceResponse("text/html", "UTF-8", 200, "OK", hd,
                    new ByteArrayInputStream(html.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (Exception e) {
            return asset(ctx, "www/index.html", "text/html", true);
        }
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
