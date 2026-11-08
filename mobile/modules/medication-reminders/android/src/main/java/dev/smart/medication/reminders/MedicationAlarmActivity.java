package dev.smart.medication.reminders;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.os.*;
import android.view.*;
import android.widget.*;
import org.json.JSONObject;

/** Private lock-screen UI: no medicine names, clinical data or dose-confirmation shortcut. */
public final class MedicationAlarmActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String token;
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
        } catch (Exception error) { finish(); }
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
    @Override public void onBackPressed() { stop(false); }
    @Override public void onDestroy() { handler.removeCallbacksAndMessages(null); super.onDestroy(); }
}
