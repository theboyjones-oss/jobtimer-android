package org.jobtimer.app;

import android.Manifest;
import android.app.AlertDialog;
import android.graphics.Rect;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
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
import androidx.core.content.FileProvider;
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
import androidx.webkit.ServiceWorkerClientCompat;
import androidx.webkit.ServiceWorkerControllerCompat;
import androidx.webkit.WebViewClientCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.lang.ref.WeakReference;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

public class MainActivity extends ComponentActivity {

    private static final String START_URL = "https://jobtimer.org/";
    private boolean googleBusy = false;
    private volatile boolean pageReady = false;   // JobTimer page finished loading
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

    // Scan job sheet
    private ActivityResultLauncher<Uri> sheetTakePhoto;
    private ActivityResultLauncher<String> sheetPickImage;
    private ActivityResultLauncher<String> sheetCameraPermission;
    private Uri sheetPhotoUri;

    // Timer notification / widget / alerts, barcode scanner, updates, backups
    static volatile WeakReference<MainActivity> current = new WeakReference<>(null);
    private ActivityResultLauncher<String> notifPermission;
    private ActivityResultLauncher<Intent> barcodeScan;
    private ActivityResultLauncher<String> barcodeCameraPermission;
    private ActivityResultLauncher<String> restorePicker;
    private String pendingScanMode = "field", pendingScanTitle = "";
    private String pendingTab = null;
    private File pendingUpdate = null;
    private volatile boolean updateBusy = false;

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
            String photo = savedInstanceState.getString("sheetPhotoUri");
            if (photo != null) sheetPhotoUri = Uri.parse(photo);
        }
        // Always load the bundled page fresh: restoring a WebView's saved state can leave a blank screen,
        // and everything worth keeping is in the page's own storage anyway.
        webView.loadUrl(START_URL);
        current = new WeakReference<>(this);
        TimerCenter.channels(this);
        TimerCenter.scheduleShift(this);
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
        if (intent != null && TimerCenter.ACTION_OPEN_TAB.equals(intent.getAction())) {
            pendingTab = intent.getStringExtra("tab");
            intent.setAction(Intent.ACTION_MAIN);
            applyPendingTab();
        }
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

    private void applyPendingTab() {
        if (!pageReady || webView == null || pendingTab == null) return;
        String tab = pendingTab;
        pendingTab = null;
        webView.evaluateJavascript("window.__jtSwitchTab && window.__jtSwitchTab(" + JSONObject.quote(tab) + ")", null);
    }

    /** The notification / widget changed the timer: tell the page if it's open. */
    static void pushTimerToPage() {
        MainActivity a = current.get();
        if (a == null) return;
        a.runOnUiThread(() -> {
            if (!a.pageReady || a.webView == null) return;
            String json = TimerStore.load(a).toJson();
            a.webView.evaluateJavascript("window.__jtNativeTimer && window.__jtNativeTimer(" + JSONObject.quote(json) + ")", null);
        });
    }

    private void js(String fn, String... args) {
        if (webView == null) return;
        StringBuilder sb = new StringBuilder("window.").append(fn).append(" && window.").append(fn).append("(");
        for (int i = 0; i < args.length; i++) { if (i > 0) sb.append(","); sb.append(JSONObject.quote(args[i] == null ? "" : args[i])); }
        sb.append(")");
        runOnUiThread(() -> { if (webView != null) webView.evaluateJavascript(sb.toString(), null); });
    }

    private void askNotificationsOnce() {
        if (Build.VERSION.SDK_INT < 33 || TimerCenter.canNotify(this)) return;
        android.content.SharedPreferences p = getSharedPreferences("settings", MODE_PRIVATE);
        if (p.getBoolean("askedNotif", false)) return;
        p.edit().putBoolean("askedNotif", true).apply();
        notifPermission.launch(Manifest.permission.POST_NOTIFICATIONS);
    }

    /* ---------------- WebView ---------------- */

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void setupWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " JobTimerAndroid/" + appVersion());

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new AppBridge(), "JobTimerAndroid");

        // The website registers a service worker; inside the app the bundled copy is used instead
        if (WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE)
                && WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_SHOULD_INTERCEPT_REQUEST)) {
            try {
                ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(new ServiceWorkerClientCompat() {
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                        return BundledSite.intercept(MainActivity.this, request);
                    }
                });
            } catch (Exception ignored) { }
        }
        // Saved copies from versions before 2.0 (which downloaded the site) are no longer needed
        new Thread(() -> deleteTree(new File(getFilesDir(), "offline")), "jt-cleanup").start();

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
                return BundledSite.intercept(MainActivity.this, request);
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
                    applyPendingTab();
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

        sheetTakePhoto = registerForActivityResult(new ActivityResultContracts.TakePicture(), ok -> {
            if (Boolean.TRUE.equals(ok) && sheetPhotoUri != null) readJobSheet(sheetPhotoUri);
            else sheetResult("", "cancelled");
        });
        sheetPickImage = registerForActivityResult(new ActivityResultContracts.GetContent(), uri -> {
            if (uri != null) readJobSheet(uri); else sheetResult("", "cancelled");
        });
        sheetCameraPermission = registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
            if (granted) takeSheetPhoto();
            else sheetResult("", "Camera permission is needed to photograph the job sheet. You can choose a photo from the gallery instead.");
        });

        notifPermission = registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
            TimerCenter.refresh(this);
            js("__jtSettingsChanged");
        });
        barcodeScan = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            Intent d = result.getData();
            String v = (result.getResultCode() == RESULT_OK && d != null) ? d.getStringExtra("value") : "";
            js("__jtBarcodeResult", v == null ? "" : v, pendingScanMode);
        });
        barcodeCameraPermission = registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
            if (granted) launchBarcode();
            else js("__jtBarcodeResult", "", pendingScanMode, "Camera permission is needed to scan barcodes.");
        });
        restorePicker = registerForActivityResult(new ActivityResultContracts.GetContent(), uri -> {
            if (uri == null) return;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) throw new Exception();
                byte[] b = readAll(in);
                if (b.length > 20 * 1024 * 1024) throw new Exception();
                js("__jtRestoreBackup", new String(b, StandardCharsets.UTF_8));
            } catch (Exception e) {
                Toast.makeText(this, "Couldn't read that file.", Toast.LENGTH_LONG).show();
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
        public void scanJobSheet() {
            runOnUiThread(MainActivity.this::chooseSheetSource);
        }

        @JavascriptInterface
        public void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }

        /* ----- timer: notification, widget, alerts ----- */
        @JavascriptInterface
        public void timerState(String json) {
            TimerStore s;
            boolean took;
            synchronized (TimerStore.LOCK) {
                s = TimerStore.load(MainActivity.this);
                took = s.mergeFromPage(json);
                s.save(MainActivity.this);
            }
            TimerCenter.refresh(MainActivity.this);
            if (!took) pushTimerToPage();          // ours is newer: send it back
            if (s.running) runOnUiThread(MainActivity.this::askNotificationsOnce);
        }

        @JavascriptInterface
        public String getTimerState() {
            return TimerStore.load(MainActivity.this).toJson();
        }

        @JavascriptInterface
        public void dayProgress(String total, String target, double pct) {
            synchronized (TimerStore.LOCK) {
                TimerStore s = TimerStore.load(MainActivity.this);
                s.dayTotal = total == null ? "0:00" : total;
                s.dayTarget = target == null ? "" : target;
                s.dayPct = pct;
                s.save(MainActivity.this);
            }
            TimerWidget.updateAll(MainActivity.this);
        }

        @JavascriptInterface
        public void shiftDone() {
            synchronized (AppSettings.LOCK) {
                AppSettings st = AppSettings.load(MainActivity.this);
                st.shiftDoneDate = TimerCenter.today();
                st.save(MainActivity.this);
            }
            androidx.core.app.NotificationManagerCompat.from(MainActivity.this).cancel(TimerCenter.ID_SHIFT);
        }

        @JavascriptInterface
        public String getSettings() {
            AppSettings st = AppSettings.load(MainActivity.this);
            try {
                JSONArray days = new JSONArray();
                for (int i = 0; i < 7; i++) days.put(st.shiftDays[(i + 1) % 7]);   // Mon..Sun
                return new JSONObject()
                        .put("timerNotification", st.timerNotification).put("estimateAlert", st.estimateAlert)
                        .put("shiftReminder", st.shiftReminder)
                        .put("shiftTime", String.format(Locale.UK, "%02d:%02d", st.shiftHour, st.shiftMinute))
                        .put("shiftDays", days).put("haptics", st.haptics)
                        .put("notificationsAllowed", TimerCenter.canNotify(MainActivity.this))
                        .put("exactAllowed", TimerCenter.exactAllowed(MainActivity.this))
                        .put("version", appVersion()).toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void setSettings(String json) {
            AppSettings st;
            synchronized (AppSettings.LOCK) {
                st = AppSettings.load(MainActivity.this);
                st.merge(json);
                st.save(MainActivity.this);
            }
            TimerCenter.refresh(MainActivity.this);
            TimerCenter.scheduleShift(MainActivity.this);
            if (st.timerNotification || st.estimateAlert || st.shiftReminder) runOnUiThread(MainActivity.this::askNotificationsOnce);
        }

        @JavascriptInterface
        public void openSystemSetting(String which) {
            runOnUiThread(() -> {
                try {
                    Intent i;
                    if ("exact".equals(which) && Build.VERSION.SDK_INT >= 31) {
                        i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName()));
                    } else if (Build.VERSION.SDK_INT >= 26) {
                        i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    } else {
                        i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
                    }
                    startActivity(i);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Couldn't open settings", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void haptic(String kind) { Haptics.tap(MainActivity.this, kind == null ? "tap" : kind); }

        @JavascriptInterface
        public void vibrate(String pattern) { Haptics.pattern(MainActivity.this, pattern); }

        /* ----- barcode scanner ----- */
        @JavascriptInterface
        public void scanBarcode(String mode, String title) {
            runOnUiThread(() -> {
                pendingScanMode = mode == null ? "field" : mode;
                pendingScanTitle = title == null ? "Scan barcode" : title;
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) launchBarcode();
                else barcodeCameraPermission.launch(Manifest.permission.CAMERA);
            });
        }

        /* ----- updates ----- */
        @JavascriptInterface
        public void checkUpdate() {
            new Thread(() -> js("__jtUpdateResult", Updater.check(MainActivity.this)), "jt-update-check").start();
        }

        @JavascriptInterface
        public void installUpdate(String url, String size) {
            if (updateBusy) return;
            updateBusy = true;
            new Thread(() -> {
                try {
                    long expected = 0;
                    try { expected = Long.parseLong(size); } catch (Exception ignored) { }
                    File f = Updater.download(MainActivity.this, url, expected, pct -> js("__jtUpdateProgress", String.valueOf(pct), ""));
                    runOnUiThread(() -> startInstall(f));
                } catch (Exception e) {
                    js("__jtUpdateProgress", "-1", e.getMessage() == null ? "Download failed." : e.getMessage());
                } finally {
                    updateBusy = false;
                }
            }, "jt-update-download").start();
        }

        /* ----- backups ----- */
        @JavascriptInterface
        public void saveBackup(String json, boolean auto) {
            new Thread(() -> {
                try {
                    String where = Backup.save(MainActivity.this, json);
                    js("__jtBackupResult", "ok", where, auto ? "auto" : "");
                } catch (Exception e) {
                    js("__jtBackupResult", "", e.getMessage() == null ? "Backup failed." : e.getMessage(), auto ? "auto" : "");
                }
            }, "jt-backup").start();
        }

        @JavascriptInterface
        public void shareBackup(String json) {
            runOnUiThread(() -> {
                try { startActivity(Backup.shareIntent(MainActivity.this, json)); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "Couldn't share the backup", Toast.LENGTH_LONG).show(); }
            });
        }

        @JavascriptInterface
        public void restoreBackup() {
            runOnUiThread(() -> {
                try { restorePicker.launch("*/*"); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "No file picker available", Toast.LENGTH_LONG).show(); }
            });
        }

        @JavascriptInterface
        public void reload() {
            runOnUiThread(() -> { if (webView != null) webView.reload(); });
        }

        @JavascriptInterface
        public void googleSignIn(String clientId) {
            runOnUiThread(() -> startGoogleSignIn(clientId));
        }
    }

    private void launchBarcode() {
        try {
            barcodeScan.launch(new Intent(this, BarcodeScanActivity.class)
                    .putExtra("mode", pendingScanMode).putExtra("title", pendingScanTitle));
        } catch (Exception e) {
            js("__jtBarcodeResult", "", pendingScanMode, "Couldn't open the scanner.");
        }
    }

    private void startInstall(File f) {
        if (!Updater.canInstall(this)) {
            pendingUpdate = f;
            js("__jtUpdateProgress", "100", "allow");
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                js("__jtUpdateProgress", "-1", "Allow JobTimer to install apps in Android settings, then try again.");
            }
            return;
        }
        pendingUpdate = null;
        js("__jtUpdateProgress", "100", "installing");
        try { startActivity(Updater.installIntent(this, f)); }
        catch (Exception e) { js("__jtUpdateProgress", "-1", "Couldn't open the installer."); }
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
                        String detail = e.getClass().getSimpleName() + " "
                                + (e.getMessage() == null ? "" : e.getMessage());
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

    /* ---------------- Scan job sheet ----------------
       Photo (camera or gallery) -> ML Kit text + barcodes, on the phone -> JSON to the page,
       where sheetscan.js works out the job details and asks which operation. */
    private void chooseSheetSource() {
        new AlertDialog.Builder(this)
                .setTitle("Scan job sheet")
                .setItems(new String[]{"Take photo", "Choose from gallery"}, (d, which) -> {
                    if (which == 0) {
                        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) takeSheetPhoto();
                        else sheetCameraPermission.launch(Manifest.permission.CAMERA);
                    } else {
                        try { sheetPickImage.launch("image/*"); } catch (Exception e) { sheetResult("", "No gallery app available."); }
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void takeSheetPhoto() {
        try {
            File dir = new File(getCacheDir(), "scans");
            if (!dir.exists()) dir.mkdirs();
            File f = new File(dir, "jobsheet.jpg");
            sheetPhotoUri = FileProvider.getUriForFile(this, getPackageName() + ".files", f);
            sheetTakePhoto.launch(sheetPhotoUri);
        } catch (Exception e) {
            sheetResult("", "Couldn't open the camera.");
        }
    }

    private void readJobSheet(Uri uri) {
        Toast.makeText(this, "Reading job sheet…", Toast.LENGTH_SHORT).show();
        final InputImage image;
        try {
            image = InputImage.fromFilePath(this, uri);   // applies the photo's rotation
        } catch (Exception e) {
            sheetResult("", "Couldn't open that photo.");
            return;
        }
        final TextRecognizer textReader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        final BarcodeScanner barcodeReader = BarcodeScanning.getClient();
        final Task<Text> textTask = textReader.process(image);
        final Task<List<Barcode>> codeTask = barcodeReader.process(image);
        Tasks.whenAllComplete(textTask, codeTask).addOnCompleteListener(ContextCompat.getMainExecutor(this), all -> {
            try {
                JSONObject out = new JSONObject();
                out.put("width", image.getWidth());
                out.put("height", image.getHeight());
                JSONArray lines = new JSONArray();
                if (textTask.isSuccessful() && textTask.getResult() != null) {
                    for (Text.TextBlock block : textTask.getResult().getTextBlocks()) {
                        for (Text.Line line : block.getLines()) {
                            Rect r = line.getBoundingBox();
                            if (r == null) continue;
                            lines.put(new JSONObject().put("text", line.getText()).put("box", rectJson(r)));
                        }
                    }
                }
                JSONArray codes = new JSONArray();
                if (codeTask.isSuccessful() && codeTask.getResult() != null) {
                    for (Barcode b : codeTask.getResult()) {
                        Rect r = b.getBoundingBox();
                        if (b.getRawValue() == null || r == null) continue;
                        codes.put(new JSONObject().put("value", b.getRawValue()).put("format", b.getFormat()).put("box", rectJson(r)));
                    }
                }
                out.put("lines", lines);
                out.put("barcodes", codes);
                if (lines.length() == 0 && codes.length() == 0) sheetResult("", "No text found in that photo. Try again with the sheet flat and well lit.");
                else sheetResult(out.toString(), "");
            } catch (Exception e) {
                sheetResult("", "Couldn't read the job sheet.");
            } finally {
                textReader.close();
                barcodeReader.close();
            }
        });
    }

    private static JSONArray rectJson(Rect r) {
        return new JSONArray().put(r.left).put(r.top).put(r.right).put(r.bottom);
    }

    private void sheetResult(String json, String error) {
        if (webView == null) return;
        webView.evaluateJavascript("window.__jtSheetResult && window.__jtSheetResult("
                + JSONObject.quote(json == null ? "" : json) + "," + JSONObject.quote(error == null ? "" : error) + ")", null);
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

    private static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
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
        pushTimerToPage();    // and any Pause/Resume from the notification or timer widget
        if (pendingUpdate != null) {
            if (Updater.canInstall(this)) {
                startInstall(pendingUpdate);
            } else {
                pendingUpdate = null;
                js("__jtUpdateProgress", "-1", "JobTimer needs permission to install updates. Tap Install again and turn on \"Allow from this source\".");
            }
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (sheetPhotoUri != null) outState.putString("sheetPhotoUri", sheetPhotoUri.toString());
    }

    @Override
    protected void onDestroy() {
        if (pendingCameraRequest != null) { pendingCameraRequest.deny(); pendingCameraRequest = null; }
        if (current.get() == this) current = new WeakReference<>(null);
        if (webView != null) { webView.destroy(); webView = null; }
        super.onDestroy();
    }
}
