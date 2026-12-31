package org.jobtimer.app;

import android.content.Intent;
import android.graphics.Rect;
import android.os.Bundle;
import android.widget.TextView;

import androidx.activity.ComponentActivity;
import androidx.annotation.OptIn;
import androidx.camera.core.ExperimentalGetImage;
import androidx.camera.core.ImageProxy;
import androidx.camera.view.LifecycleCameraController;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;

import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScannerOptions;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/**
 * Live barcode scanner (camera + on-phone barcode reader). Closes on the first good read.
 * mode "op": only job-sheet Fast Entry codes (job%suffix%op) are accepted, so neighbouring
 * barcodes on the sheet are ignored. mode "field": the barcode nearest the middle.
 */
public class BarcodeScanActivity extends ComponentActivity {

    static final Pattern FAST_ENTRY = Pattern.compile("^\\d{6,8}%\\d{1,4}%\\d{1,4}$");

    private LifecycleCameraController controller;
    private BarcodeScanner scanner;
    private volatile boolean done = false;
    private boolean torch = false;
    private String mode = "field";
    private TextView hint;
    private long lastHint = 0;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile boolean busy = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_barcode);
        mode = getIntent().getStringExtra("mode") == null ? "field" : getIntent().getStringExtra("mode");
        String title = getIntent().getStringExtra("title");
        ((TextView) findViewById(R.id.scan_title)).setText(title == null ? "Scan barcode" : title);
        hint = findViewById(R.id.scan_hint);
        hint.setText("op".equals(mode) ? "Point at the op's Fast Entry barcode" : "Point at the barcode");
        findViewById(R.id.scan_close).setOnClickListener(v -> { setResult(RESULT_CANCELED); finish(); });
        TextView torchBtn = findViewById(R.id.scan_torch);
        torchBtn.setOnClickListener(v -> {
            torch = !torch;
            if (controller != null) controller.enableTorch(torch);
            torchBtn.setText(torch ? "Light off" : "Light on");
        });

        PreviewView preview = findViewById(R.id.scan_preview);
        scanner = BarcodeScanning.getClient(new BarcodeScannerOptions.Builder()
                .setBarcodeFormats(Barcode.FORMAT_ALL_FORMATS).build());
        controller = new LifecycleCameraController(this);
        controller.setImageAnalysisAnalyzer(worker, this::analyze);
        controller.bindToLifecycle(this);
        preview.setController(controller);
    }

    @OptIn(markerClass = ExperimentalGetImage.class)
    private void analyze(ImageProxy proxy) {
        if (done || busy || proxy.getImage() == null) { proxy.close(); return; }
        busy = true;
        int rot = proxy.getImageInfo().getRotationDegrees();
        final int w = (rot == 90 || rot == 270) ? proxy.getHeight() : proxy.getWidth();
        final int h = (rot == 90 || rot == 270) ? proxy.getWidth() : proxy.getHeight();
        InputImage img = InputImage.fromMediaImage(proxy.getImage(), rot);
        scanner.process(img)
                .addOnSuccessListener(ContextCompat.getMainExecutor(this), codes -> found(codes, w, h))
                .addOnCompleteListener(t -> { busy = false; proxy.close(); });
    }

    private void found(List<Barcode> codes, int w, int h) {
        if (done || codes == null || codes.isEmpty()) return;
        Barcode pick = choose(codes, w / 2f, h / 2f);
        if (pick == null) {
            long now = System.currentTimeMillis();
            if (now - lastHint > 1500) { lastHint = now; hint.setText("That's not an op barcode. Aim at the Fast Entry code under the op."); }
            return;
        }
        done = true;
        Haptics.tap(this, "success");
        setResult(RESULT_OK, new Intent().putExtra("value", pick.getRawValue()).putExtra("mode", mode));
        finish();
    }

    private Barcode choose(List<Barcode> codes, float cx, float cy) {
        Barcode best = null;
        double bestD = Double.MAX_VALUE;
        for (Barcode b : codes) {
            String v = b.getRawValue();
            if (v == null || v.trim().isEmpty()) continue;
            if ("op".equals(mode) && !FAST_ENTRY.matcher(v.trim()).matches()) continue;
            Rect r = b.getBoundingBox();
            double d = r == null ? 1e9 : Math.hypot(r.exactCenterX() - cx, r.exactCenterY() - cy);
            if (d < bestD) { bestD = d; best = b; }
        }
        return best;
    }

    @Override
    protected void onDestroy() {
        worker.shutdown();
        if (scanner != null) scanner.close();
        super.onDestroy();
    }
}
