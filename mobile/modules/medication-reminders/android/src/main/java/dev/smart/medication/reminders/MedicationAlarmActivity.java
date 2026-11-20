package dev.smart.medication.reminders;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.os.*;
import android.view.*;
import android.widget.*;
import org.json.*;

/** Private lock-screen controls; explicit intake recording is available after device unlock. */
public final class MedicationAlarmActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String token;
    private boolean reviewing;
    private final Runnable check = new Runnable() {
        @Override public void run() {
            try {
                if (ReminderEngine.alarmSession(MedicationAlarmActivity.this, token) == null) {
                    finish(); return;
                }
                handler.postDelayed(this, 500);
            } catch (Exception ignored) { finish(); }
        }
    };
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
            | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        show(getIntent());
    }
    @Override public void onNewIntent(Intent intent) { super.onNewIntent(intent); setIntent(intent); show(intent); }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private void show(Intent intent) {
        handler.removeCallbacksAndMessages(null);
        reviewing = false;
        token = intent.getStringExtra("token");
        try {
            JSONObject state = ReminderEngine.alarmSession(this, token);
            if (state == null) { finish(); return; }
            LinearLayout root = new LinearLayout(this);
            root.setOrientation(LinearLayout.VERTICAL);
            root.setGravity(Gravity.CENTER);
            root.setBackgroundColor(Color.rgb(246,247,251));
            root.setPadding(dp(24), dp(36), dp(24), dp(36));
            root.setLayoutDirection(ReminderEngine.text(state,"en","ar").equals("ar") ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                view.setPadding(dp(24) + insets.getSystemWindowInsetLeft(), dp(36) + insets.getSystemWindowInsetTop(),
                    dp(24) + insets.getSystemWindowInsetRight(), dp(36) + insets.getSystemWindowInsetBottom()); return insets;
            });
            label(root, "Dawak · دواك", 22);
            label(root, ReminderEngine.text(state, state.optBoolean("test") ? "Test alarm" : "Medication time",
                state.optBoolean("test") ? "تجربة المنبّه" : "حان موعد الدواء"), 32);
            label(root, android.text.format.DateFormat.getTimeFormat(this).format(new java.util.Date()), 42);
            label(root, ReminderEngine.text(state,"Open Dawak to review your current instructions.","افتح دواك لمراجعة تعليمات علاجك الحالية."), 19);
            if (!state.optBoolean("test")) button(root, ReminderEngine.text(state,"I took my medicine","أخذت الدواء"), () -> unlockForConfirmation(state));
            button(root, ReminderEngine.text(state,"Stop alarm","إيقاف المنبّه"), () -> stop(false));
            if (!state.optBoolean("test")) button(root, ReminderEngine.text(state,"Snooze 5 minutes","غفوة ٥ دقائق"), () -> stop(true));
            button(root, ReminderEngine.text(state,"Open Dawak","فتح دواك"), () -> {
                try { ReminderEngine.stopRinging(this, token, false); } catch (Exception ignored) {}
                handler.removeCallbacksAndMessages(null);
                Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
                if (open != null) {
                    Runnable launch = () -> { startActivity(open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish(); };
                    KeyguardManager keyguard = (KeyguardManager)getSystemService(KEYGUARD_SERVICE);
                    if (Build.VERSION.SDK_INT >= 26 && keyguard.isKeyguardLocked())
                        keyguard.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                            @Override public void onDismissSucceeded() { launch.run(); }
                            @Override public void onDismissCancelled() { finish(); }
                            @Override public void onDismissError() { finish(); }
                        });
                    else launch.run();
                } else finish();
            });
            label(root, ReminderEngine.text(state,"Stopping the alarm does not record a dose.","إيقاف المنبّه لا يسجّل تناول الجرعة."), 16);
            ScrollView scroll = new ScrollView(this); scroll.setFillViewport(true); scroll.addView(root);
            setContentView(scroll);
            handler.post(check);
            if (intent.getBooleanExtra("confirm", false) && !state.optBoolean("test")) {
                intent.removeExtra("confirm");
                unlockForConfirmation(state);
            }
        } catch (Exception error) { finish(); }
    }
    private void unlockForConfirmation(JSONObject state) {
        KeyguardManager keyguard = (KeyguardManager)getSystemService(KEYGUARD_SERVICE);
        if (!keyguard.isKeyguardLocked()) { showConfirmation(state); return; }
        if (Build.VERSION.SDK_INT >= 26) {
            keyguard.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override public void onDismissSucceeded() { showConfirmation(state); }
                @Override public void onDismissCancelled() { /* No record on cancellation. */ }
            });
        } else {
            Intent unlock = keyguard.createConfirmDeviceCredentialIntent(
                ReminderEngine.text(state,"Record a dose","تسجيل تناول الجرعة"),
                ReminderEngine.text(state,"Unlock to review your medicines","افتح القفل لمراجعة أدويتك"));
            if (unlock != null) startActivityForResult(unlock, 42);
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == 42 && result == RESULT_OK) {
            try { JSONObject state = ReminderEngine.alarmSession(this, token); if (state != null) showConfirmation(state); }
            catch (Exception ignored) { finish(); }
        }
    }
    private void showConfirmation(JSONObject state) {
        try {
            JSONArray doses = ReminderEngine.confirmationDetails(this, token);
            if (doses.length() == 0) {
                Toast.makeText(this, ReminderEngine.text(state,"Open Dawak online to refresh this alarm's medicine details.",
                    "افتح دواك متصلًا لتحديث تفاصيل الدواء الخاصة بهذا المنبّه."), Toast.LENGTH_LONG).show();
                return;
            }
            reviewing = true;
            LinearLayout root = new LinearLayout(this);
            root.setOrientation(LinearLayout.VERTICAL); root.setPadding(dp(24),dp(40),dp(24),dp(32));
            root.setBackgroundColor(Color.rgb(247,248,243));
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                view.setPadding(dp(24) + insets.getSystemWindowInsetLeft(), dp(40) + insets.getSystemWindowInsetTop(),
                    dp(24) + insets.getSystemWindowInsetRight(), dp(32) + insets.getSystemWindowInsetBottom()); return insets;
            });
            root.setLayoutDirection(ReminderEngine.text(state,"en","ar").equals("ar") ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
            label(root, ReminderEngine.text(state,"Record only what you took","سجّل الدواء الذي أخذته فقط"), 28);
            label(root, ReminderEngine.text(state,"This stops the sound. Only selected doses will be recorded.",
                "سيتوقف الرنين، وسيُسجّل تناول الجرعات التي تختارها فقط."), 18);
            label(root, ReminderEngine.text(state,"Times use your saved treatment timezone.","المواعيد حسب التوقيت المحفوظ لعلاجك."), 16);
            java.text.DateFormat time = android.text.format.DateFormat.getTimeFormat(this);
            time.setTimeZone(java.util.TimeZone.getTimeZone(state.getString("timezone")));
            java.util.List<CheckBox> choices = new java.util.ArrayList<>();
            for (int i=0; i<doses.length(); i++) {
                JSONObject dose = doses.getJSONObject(i);
                String at = time.format(java.util.Date.from(java.time.Instant.parse(dose.getString("at"))));
                CheckBox choice = new CheckBox(this);
                choice.setText(dose.getString("drugName") + "\n" + dose.getString("dosage") + " · " + at);
                choice.setTextSize(22); choice.setMinHeight(dp(80)); choice.setPadding(dp(8),dp(12),dp(8),dp(12));
                choice.setChecked(doses.length() == 1);
                choices.add(choice); root.addView(choice,new LinearLayout.LayoutParams(-1,-2));
            }
            button(root, ReminderEngine.text(state,"Confirm taken","تأكيد تناول الدواء"), () -> {
                try {
                    JSONArray selected = new JSONArray();
                    for (int i=0; i<choices.size(); i++) if (choices.get(i).isChecked()) {
                        JSONObject dose = doses.getJSONObject(i);
                        selected.put(dose.getString("id") + ":" + dose.getString("date"));
                    }
                    if (selected.length() == 0) {
                        Toast.makeText(this, ReminderEngine.text(state,"Select the medicine you took","اختَر الدواء الذي أخذته"), Toast.LENGTH_LONG).show(); return;
                    }
                    ReminderEngine.confirmTaken(this, token, selected);
                    Toast.makeText(this, ReminderEngine.text(state,"Saved on this phone. Shared history updates when Dawak next connects.",
                        "تم الحفظ على الهاتف. سيُحدّث السجل المشترك عند فتح دواك متصلًا."), Toast.LENGTH_LONG).show();
                    finish();
                } catch (Exception failure) {
                    Toast.makeText(this, ReminderEngine.text(state,"Could not complete confirmation. Open Dawak to review and sync saved doses.",
                        "تعذّر إكمال التأكيد. افتح دواك لمراجعة ومزامنة الجرعات المحفوظة."), Toast.LENGTH_LONG).show();
                }
            });
            button(root, ReminderEngine.text(state,"Back to alarm","العودة للمنبّه"), () -> show(getIntent()));
            label(root, ReminderEngine.text(state,"Saved offline; sent to your shared history the next time Dawak opens online.",
                "يُحفظ بدون إنترنت، ويُرسل للسجل المشترك عند فتح دواك متصلًا."), 17);
            ScrollView scroll = new ScrollView(this); scroll.setFillViewport(true); scroll.addView(root); setContentView(scroll);
        } catch (Exception failure) { finish(); }
    }
    private void label(LinearLayout root, String value, int size) {
        TextView text = new TextView(this); text.setText(value); text.setTextSize(size);
        text.setTextColor(Color.rgb(23,44,72)); text.setGravity(Gravity.CENTER); text.setPadding(0,dp(10),0,dp(10));
        root.addView(text, new LinearLayout.LayoutParams(-1,-2));
    }
    private void button(LinearLayout root, String title, Runnable action) {
        Button button = new Button(this); button.setText(title); button.setTextSize(21); button.setAllCaps(false);
        button.setMinHeight(dp(64)); button.setOnClickListener(view -> action.run());
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1,-2); params.topMargin=dp(12);
        root.addView(button, params);
    }
    private void stop(boolean snooze) {
        try { ReminderEngine.stopRinging(this, token, snooze); } catch (Exception ignored) {}
        finish();
    }
    @Override public void onBackPressed() { if (reviewing) show(getIntent()); else stop(false); }
    @Override protected void onPause() {
        // Never leave medicine details visible if the device is locked again.
        if (reviewing) show(getIntent());
        super.onPause();
    }
    @Override public void onDestroy() { handler.removeCallbacksAndMessages(null); super.onDestroy(); }
}
