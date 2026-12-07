package org.jobtimer.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

/** Small pop-up over the home screen for editing the widget's job details & estimator. */
public class QuickEntryActivity extends Activity {

    private EditText title, number, op, hours, parts;
    private TextView total, formula;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_quick_entry);
        setFinishOnTouchOutside(true);

        title = findViewById(R.id.qe_title);
        number = findViewById(R.id.qe_number);
        op = findViewById(R.id.qe_op);
        hours = findViewById(R.id.qe_hours);
        parts = findViewById(R.id.qe_parts);
        total = findViewById(R.id.qe_total);
        formula = findViewById(R.id.qe_formula);

        EstimatorStore s = EstimatorStore.load(this);
        title.setText(s.title);
        number.setText(s.number);
        op.setText(s.op);
        hours.setText(s.hours);
        parts.setText(s.parts);

        TextWatcher w = new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence a, int b, int c, int d) { }
            @Override public void onTextChanged(CharSequence a, int b, int c, int d) { }
            @Override public void afterTextChanged(Editable e) { refreshTotal(); }
        };
        hours.addTextChangedListener(w);
        parts.addTextChangedListener(w);
        refreshTotal();

        findViewById(R.id.qe_cancel).setOnClickListener(v -> finish());
        findViewById(R.id.qe_save).setOnClickListener(v -> {
            store();
            Toast.makeText(this, R.string.qe_saved, Toast.LENGTH_SHORT).show();
            finish();
        });
        findViewById(R.id.qe_add).setOnClickListener(v -> {
            EstimatorStore st = current();
            if (st.minutes() <= 0) {
                Toast.makeText(this, R.string.qe_need_values, Toast.LENGTH_LONG).show();
                return;
            }
            store();
            startActivity(new Intent(this, MainActivity.class)
                    .setAction(EstimatorStore.ACTION_ADD_JOB)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            finish();
        });
        (title.getText().length() == 0 ? title : hours).requestFocus();
    }

    private EstimatorStore current() {
        EstimatorStore s = new EstimatorStore();
        s.title = title.getText().toString().trim();
        s.number = number.getText().toString().trim();
        s.op = op.getText().toString().trim();
        s.hours = hours.getText().toString().trim();
        s.parts = parts.getText().toString().trim();
        s.total = EstimatorStore.formatHm(s.minutes());
        return s;
    }

    private void refreshTotal() {
        EstimatorStore s = current();
        total.setText(s.totalLabel());
        int m = s.minutes();
        formula.setText(m > 0 ? s.hours + " hr/part × 60 × " + s.parts + " parts = " + m + " min" : "");
        formula.setVisibility(m > 0 ? View.VISIBLE : View.GONE);
    }

    /** Saves to the widget now; the app copies the values into its estimator the next time it comes to the front. */
    private void store() {
        EstimatorStore s = current();
        s.pendingApply = true;
        s.save(this);
        EstimatorStore.updateWidgets(this);
    }
}
