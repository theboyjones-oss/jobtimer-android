package org.jobtimer.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewClientCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

public class MainActivity extends ComponentActivity {

    private static final String START_URL = "https://jobtimer.org/";
    private boolean googleBusy = false;
    private boolean pageReady = false;   // JobTimer page finished loading
    private boolean pendingAdd = false;  // "+ Add" tapped on the widget / pop-up

    private WebView webView;
    private FrameLayout root;
    private String bridgeJs = "";
    private boolean docStartScript = false;

    private ValueCallback<Uri[]> fileCallback;
    private ActivityResultLauncher<Intent> filePicker;
    private ActivityResultLauncher<Intent> saveDoc;
    private ActivityResultLauncher<String> cameraPermission;
    private String pendingSaveText;
    private PermissionRequest pendingCameraRequest;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#F3F2F1"));
        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#F3F2F1"));
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // Keep content clear of the status bar, navigation bar and keyboard
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
        setBarsNow("#F3F2F1", true);

        bridgeJs = readAsset("android-bridge.js");
        setupLaunchers();
        setupWebView();
        setupBack();

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
        handleWidgetIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWidgetIntent(intent);
    }

    /* ---------------- Home-screen widget ---------------- */

    private void handleWidgetIntent(Intent intent) {
        if (intent != null && EstimatorStore.ACTION_ADD_JOB.equals(intent.getAction())) {
            pendingAdd = true;
            intent.setAction(Intent.ACTION_MAIN); // don't re-add on rotation / recreate
        }
        applyWidgetChanges();
    }

    /** Copies job details typed in the widget pop-up into the page's estimator, and runs "Add to total" if asked. */
    private void applyWidgetChanges() {
        if (!pageReady || webView == null) return;
        EstimatorStore s = EstimatorStore.load(this);
        boolean add = pendingAdd;
        if (!s.pendingApply && !add) return;
        pendingAdd = false;
        webView.evaluateJavascript("window.__jtApplyEstimator ? window.__jtApplyEstimator("
                + JSONObject.quote(s.toJson()) + "," + add + ") : 'missing'", value -> {
            if (value != null && value.contains("missing") && add) {
                Toast.makeText(this, "Couldn't add the job: JobTimer isn't loaded yet", Toast.LENGTH_LONG).show();
            }
        });
    }

    /* ---------------- WebView ---------------- */

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void setupWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " JobTimerAndroid/" + appVersion());

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new AppBridge(), "JobTimerAndroid");

        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            Set<String> origins = new HashSet<>();
            origins.add("https://jobtimer.org");
            origins.add("https://www.jobtimer.org");
            try {
                WebViewCompat.addDocumentStartJavaScript(webView, bridgeJs, origins);
                docStartScript = true;
            } catch (Exception ignored) { }
        }

        webView.setWebViewClient(new WebViewClientCompat() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return OfflineCache.intercept(MainActivity.this, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (isInAppHost(uri)) return false;
                openExternal(uri);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                pageReady = false;
                if (!docStartScript && isInAppHost(Uri.parse(url))) view.evaluateJavascript(bridgeJs, null);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (!docStartScript && isInAppHost(Uri.parse(url))) view.evaluateJavascript(bridgeJs, null);
                CookieManager.getInstance().flush();
                if (isInAppHost(Uri.parse(url))) {
                    pageReady = true;
                    applyWidgetChanges();
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handlePermission(request));
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingCameraRequest == request) pendingCameraRequest = null;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    filePicker.launch(Intent.createChooser(i, "Choose file"));
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        // Ordinary (non-blob) downloads: hand to the browser
        webView.setDownloadListener((url, ua, cd, mime, len) -> {
            if (url != null && url.startsWith("http")) openExternal(Uri.parse(url));
        });
    }

    static boolean isInAppHost(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme();
        if (!"https".equals(scheme)) return false;
        String h = uri.getHost();
        if (h == null) return false;
        h = h.toLowerCase(Locale.ROOT);
        return h.equals("jobtimer.org") || h.equals("www.jobtimer.org")
                || h.endsWith(".firebaseapp.com"); // Firebase auth handler pages
    }

    private void openExternal(Uri uri) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, uri);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception ignored) { }
    }

    /* ---------------- Camera (barcode scanner) ---------------- */

    private void handlePermission(PermissionRequest request) {
        boolean wantsCamera = false;
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsCamera = true;
        }
        if (!wantsCamera || !isInAppHost(request.getOrigin())) {
            request.deny();
            return;
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            if (pendingCameraRequest != null) pendingCameraRequest.deny();
            pendingCameraRequest = request;
            cameraPermission.launch(Manifest.permission.CAMERA);
        }
    }

    /* ---------------- Launchers ---------------- */

    private void setupLaunchers() {
        filePicker = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            if (fileCallback == null) return;
            Uri[] uris = null;
            Intent data = result.getData();
            if (result.getResultCode() == RESULT_OK && data != null && data.getData() != null) {
                uris = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(uris);
            fileCallback = null;
        });

        saveDoc = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            String text = pendingSaveText;
            pendingSaveText = null;
            Intent data = result.getData();
            if (result.getResultCode() != RESULT_OK || data == null || data.getData() == null || text == null) return;
            try (OutputStream os = getContentResolver().openOutputStream(data.getData())) {
                if (os != null) os.write(text.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this, "Export saved", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Could not save the export", Toast.LENGTH_LONG).show();
            }
        });

        cameraPermission = registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
            PermissionRequest req = pendingCameraRequest;
            pendingCameraRequest = null;
            if (req == null) return;
            if (granted) req.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else req.deny();
        });
    }

    private void setupBack() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                webView.evaluateJavascript("window.__jtBack ? window.__jtBack() : 'exit'", value -> {
                    if (value != null && value.contains("handled")) return;
                    if (webView.canGoBack()) webView.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }

    /* ---------------- JS bridge ---------------- */

    private class AppBridge {
        @JavascriptInterface
        public void saveFile(String name, String mime, String text) {
            runOnUiThread(() -> {
                pendingSaveText = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String type = (mime == null || mime.isEmpty()) ? "text/plain" : mime.split(";")[0].trim();
                i.setType(type);
                i.putExtra(Intent.EXTRA_TITLE, name == null || name.isEmpty() ? "jobtimer_export.txt" : name);
                try {
                    saveDoc.launch(i);
                } catch (Exception e) {
                    pendingSaveText = null;
                    Toast.makeText(MainActivity.this, "No app available to save files", Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void print() {
            runOnUiThread(() -> {
                try {
                    PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                    String job = "JobTimer report";
                    PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(job);
                    pm.print(job, adapter, new PrintAttributes.Builder()
                            .setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Printing isn't available", Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void setBars(String hex, boolean light) {
            runOnUiThread(() -> setBarsNow(hex, light));
        }

        @JavascriptInterface
        public String getAppVersion() {
            return appVersion();
        }

        // clientId = the Firebase project's "Web client" OAuth ID, looked up by the page at sign-in time,
        // so the app follows whichever Firebase project jobtimer.org is configured with.
        /** Page -> widget: the estimator section changed. fromApply = the change came from the widget pop-up. */
        @JavascriptInterface
        public void updateEstimator(String json, boolean fromApply) {
            EstimatorStore cur = EstimatorStore.load(MainActivity.this);
            if (cur.pendingApply && !fromApply) return; // widget edits not copied into the page yet
            EstimatorStore s = EstimatorStore.fromJson(json);
            s.pendingApply = false;
            s.save(MainActivity.this);
            EstimatorStore.updateWidgets(MainActivity.this);
        }

        @JavascriptInterface
        public void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public void googleSignIn(String clientId) {
            runOnUiThread(() -> startGoogleSignIn(clientId));
        }
    }

    /* ---------------- Google sign-in ----------------
       Google blocks its sign-in page inside WebViews, so the app shows Android's own Google
       account picker and passes the resulting ID token to the page, which signs in to Firebase
       with signInWithCredential — the same Firebase account as Google sign-in on the website. */
    private void startGoogleSignIn(String clientId) {
        if (googleBusy) return;
        if (clientId == null || !clientId.endsWith(".apps.googleusercontent.com")) {
            googleResult("", "Google sign-in isn't set up for this project yet.");
            return;
        }
        googleBusy = true;
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        CredentialManager cm = CredentialManager.create(this);
        cm.getCredentialAsync(this, request, new CancellationSignal(), ContextCompat.getMainExecutor(this),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse response) {
                        googleBusy = false;
                        Credential c = response.getCredential();
                        if (c instanceof CustomCredential
                                && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                            try {
                                GoogleIdTokenCredential g = GoogleIdTokenCredential.createFrom(c.getData());
                                googleResult(g.getIdToken(), "");
                                return;
                            } catch (Exception ignored) { }
                        }
                        googleResult("", "Google sign-in failed. Please try again.");
                    }

                    @Override
                    public void onError(GetCredentialException e) {
                        googleBusy = false;
                        if (e instanceof GetCredentialCancellationException) {
                            googleResult("", "");
                            return;
                        }
                        String detail = (e.getType() == null ? "" : e.getType()) + " "
                                + (e.getErrorMessage() == null ? "" : e.getErrorMessage());
                        String low = detail.toLowerCase(Locale.ROOT);
                        String msg;
                        if (low.contains("28444") || low.contains("developer console") || low.contains("10:")
                                || e instanceof NoCredentialException) {
                            msg = "Google rejected the app: the Android app (package org.jobtimer.app + SHA-1) "
                                    + "isn't registered in the Firebase project yet.";
                        } else {
                            msg = "Google sign-in failed.";
                        }
                        googleResult("", msg + " [" + detail.trim() + "]");
                    }
                });
    }

    private void googleResult(String token, String error) {
        if (webView == null) return;
        String js = "window.__jtGoogleResult && window.__jtGoogleResult("
                + JSONObject.quote(token == null ? "" : token) + "," + JSONObject.quote(error == null ? "" : error) + ")";
        webView.evaluateJavascript(js, null);
    }

    private void setBarsNow(String hex, boolean light) {
        try {
            int c = Color.parseColor(hex);
            root.setBackgroundColor(c);
            webView.setBackgroundColor(c);
        } catch (Exception ignored) { }
        WindowInsetsControllerCompat ctl = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        ctl.setAppearanceLightStatusBars(light);
        ctl.setAppearanceLightNavigationBars(light);
    }

    private String appVersion() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            return new String(readAll(in), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    static byte[] readAll(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        return bos.toByteArray();
    }

    /* ---------------- Lifecycle ---------------- */

    @Override
    protected void onResume() {
        super.onResume();
        applyWidgetChanges(); // pick up anything saved from the widget pop-up while we were in the background
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (pendingCameraRequest != null) { pendingCameraRequest.deny(); pendingCameraRequest = null; }
        if (webView != null) { webView.destroy(); webView = null; }
        super.onDestroy();
    }

    /* ---------------- Offline cache ----------------
       Network-first for the JobTimer page itself and the libraries it loads from CDNs
       (Firebase, ZXing scanner, Google Fonts). Every successful download is saved on the
       phone; when there's no connection the saved copy is used, so the app opens and
       works offline. Site updates still arrive automatically whenever you're online. */
    static final class OfflineCache {
        private static final String[] HEADERS_TO_KEEP = {
                "Access-Control-Allow-Origin", "Content-Security-Policy", "Timing-Allow-Origin"};

        static WebResourceResponse intercept(MainActivity act, WebResourceRequest req) {
            if (!"GET".equalsIgnoreCase(req.getMethod())) return null;
            Uri uri = req.getUrl();
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
            String path = uri.getPath() == null ? "" : uri.getPath();
            boolean mainPage = req.isForMainFrame() && (host.equals("jobtimer.org") || host.equals("www.jobtimer.org"));
            boolean lib = (host.equals("www.gstatic.com") && path.startsWith("/firebasejs/"))
                    || host.equals("cdn.jsdelivr.net")
                    || host.equals("fonts.googleapis.com")
                    || host.equals("fonts.gstatic.com");
            if (!mainPage && !lib) return null;

            String url = uri.toString();
            File dir = new File(act.getFilesDir(), "offline");
            if (!dir.exists()) dir.mkdirs();
            String key = sha1(mainPage ? uri.buildUpon().clearQuery().fragment(null).build().toString() : url);
            File body = new File(dir, key + ".bin");
            File meta = new File(dir, key + ".json");

            Map<String, String> headers = req.getRequestHeaders() == null
                    ? new HashMap<>() : new HashMap<>(req.getRequestHeaders());
            boolean online = isOnline(act);

            // 1. Saved copy available: show it instantly and refresh it in the background for next time,
            //    so a slow or stalled web host never holds the app up.
            if (fileOk(body) && meta.exists()) {
                try {
                    JSONObject m = new JSONObject(new String(readFile(meta), StandardCharsets.UTF_8));
                    WebResourceResponse r = build(m, readFile(body), mainPage);
                    boolean stale = mainPage || System.currentTimeMillis() - body.lastModified() > 24L * 3600 * 1000;
                    if (online && stale) refreshInBackground(url, headers, body, meta, key);
                    return r;
                } catch (Exception ignored) { /* damaged copy: fetch below */ }
            }

            // 2. Nothing saved yet (first launch): wait for the network, generously.
            if (online) {
                Fetched f = fetchAndStore(url, headers, body, meta, 15000, mainPage ? 60000 : 30000);
                if (f != null) return build(f.meta, f.data, mainPage);
            }
            if (mainPage) {
                try (InputStream in = act.getAssets().open("offline.html")) {
                    return new WebResourceResponse("text/html", "UTF-8", 200, "OK",
                            noCache(new HashMap<>()), new ByteArrayInputStream(readAll(in)));
                } catch (Exception ignored) { }
            }
            return null;
        }

        private static final class Fetched {
            final JSONObject meta; final byte[] data;
            Fetched(JSONObject meta, byte[] data) { this.meta = meta; this.data = data; }
        }

        private static final Set<String> IN_FLIGHT = java.util.Collections.synchronizedSet(new HashSet<>());

        private static void refreshInBackground(String url, Map<String, String> headers, File body, File meta, String key) {
            if (!IN_FLIGHT.add(key)) return;
            new Thread(() -> {
                try { fetchAndStore(url, headers, body, meta, 15000, 60000); }
                finally { IN_FLIGHT.remove(key); }
            }, "jt-refresh").start();
        }

        /** Downloads url; on HTTP 200 saves it (atomically) and returns it, otherwise null. */
        private static Fetched fetchAndStore(String url, Map<String, String> headers, File body, File meta,
                                             int connectMs, int readMs) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(connectMs);
                c.setReadTimeout(readMs);
                c.setUseCaches(false);
                c.setInstanceFollowRedirects(true);
                for (Map.Entry<String, String> e : headers.entrySet()) {
                    String k = e.getKey();
                    if (k == null) continue;
                    String kl = k.toLowerCase(Locale.ROOT);
                    if (kl.startsWith("if-") || kl.equals("accept-encoding") || kl.equals("range")) continue;
                    c.setRequestProperty(k, e.getValue());
                }
                if (c.getResponseCode() != 200) return null;
                byte[] data;
                try (InputStream in = c.getInputStream()) { data = readAll(in); }
                if (data.length == 0) return null;
                JSONObject m = new JSONObject();
                m.put("type", c.getContentType() == null ? "" : c.getContentType());
                JSONObject hs = new JSONObject();
                for (String h : HEADERS_TO_KEEP) {
                    String v = c.getHeaderField(h);
                    if (v != null) hs.put(h, v);
                }
                m.put("headers", hs);
                synchronized (OfflineCache.class) {
                    writeFile(body, data);
                    writeFile(meta, m.toString().getBytes(StandardCharsets.UTF_8));
                }
                return new Fetched(m, data);
            } catch (Exception e) {
                return null;
            } finally {
                if (c != null) c.disconnect();
            }
        }

        private static WebResourceResponse build(JSONObject m, byte[] data, boolean mainPage) {
            String ct = m.optString("type", "");
            String mime = ct, enc = null;
            int semi = ct.indexOf(';');
            if (semi >= 0) {
                mime = ct.substring(0, semi).trim();
                String rest = ct.substring(semi + 1).toLowerCase(Locale.ROOT);
                int cs = rest.indexOf("charset=");
                if (cs >= 0) enc = rest.substring(cs + 8).replace("\"", "").trim();
            }
            if (mime.isEmpty()) mime = mainPage ? "text/html" : "application/octet-stream";
            if (enc == null && (mime.startsWith("text/") || mime.contains("javascript"))) enc = "UTF-8";
            Map<String, String> headers = new HashMap<>();
            JSONObject hs = m.optJSONObject("headers");
            if (hs != null) {
                Iterator<String> it = hs.keys();
                while (it.hasNext()) { String k = it.next(); headers.put(k, hs.optString(k)); }
            }
            if (mainPage) noCache(headers);
            return new WebResourceResponse(mime, enc, 200, "OK", headers, new ByteArrayInputStream(data));
        }

        private static Map<String, String> noCache(Map<String, String> h) {
            h.put("Cache-Control", "no-cache");
            return h;
        }

        private static boolean isOnline(MainActivity act) {
            try {
                ConnectivityManager cm = (ConnectivityManager) act.getSystemService(android.content.Context.CONNECTIVITY_SERVICE);
                if (cm == null) return true;
                NetworkCapabilities nc = cm.getNetworkCapabilities(cm.getActiveNetwork());
                return nc != null && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
            } catch (Exception e) {
                return true;
            }
        }

        private static boolean fileOk(File f) { return f.exists() && f.length() > 0; }

        private static void writeFile(File f, byte[] data) throws java.io.IOException {
            File tmp = new File(f.getPath() + ".tmp");
            try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(data); }
            if (!tmp.renameTo(f)) { f.delete(); tmp.renameTo(f); }
        }

        private static byte[] readFile(File f) throws java.io.IOException {
            try (InputStream in = new FileInputStream(f)) { return readAll(in); }
        }

        private static String sha1(String s) {
            try {
                MessageDigest md = MessageDigest.getInstance("SHA-1");
                StringBuilder sb = new StringBuilder();
                for (byte b : md.digest(s.getBytes(StandardCharsets.UTF_8))) sb.append(String.format("%02x", b));
                return sb.toString();
            } catch (Exception e) {
                return Integer.toHexString(s.hashCode());
            }
        }
    }
}
