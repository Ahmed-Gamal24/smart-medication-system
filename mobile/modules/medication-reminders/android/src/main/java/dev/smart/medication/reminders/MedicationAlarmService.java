package dev.smart.medication.reminders;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.net.Uri;
import android.os.*;
import java.time.Instant;
import org.json.JSONObject;

/** Bounded alarm-stream audio, independent of the React Native process and network. */
public final class MedicationAlarmService extends Service {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private HandlerThread audioThread;
    private Handler audioHandler;
    private MediaPlayer audioPlayer;
    private volatile boolean active;
    private Vibrator vibrator;
    private PowerManager.WakeLock wake;
    private volatile String token;
    private final Runnable check = new Runnable() {
        @Override public void run() {
            try {
                if (ReminderEngine.alarmSession(MedicationAlarmService.this, token) == null) {
                    stopSelf();
                    return;
                }
                handler.postDelayed(this, 500);
            } catch (Exception error) { stopSelf(); }
        }
    };
    @Override public void onCreate() {
        super.onCreate();
        audioThread = new HandlerThread("DawakAlarmAudio");
        audioThread.start();
        audioHandler = new Handler(audioThread.getLooper());
    }
    @Override public IBinder onBind(Intent intent) { return null; }
    static PendingIntent open(Context c, String token) {
        return open(c, token, false);
    }
    private static PendingIntent open(Context c, String token, boolean confirm) {
        Intent intent = new Intent(c, MedicationAlarmActivity.class).putExtra("token", token).putExtra("confirm", confirm)
            .setData(Uri.parse("dawak-medication-alarm://" + token + (confirm ? "/confirm" : "/open")))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        android.os.Bundle options = null;
        if (Build.VERSION.SDK_INT >= 35)
            options = ActivityOptions.makeBasic().setPendingIntentCreatorBackgroundActivityStartMode(
                ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED).toBundle();
        return PendingIntent.getActivity(c, confirm ? 4113 : 4109, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE, options);
    }
    private PendingIntent action(String action) {
        return PendingIntent.getBroadcast(this, action.equals(ReminderEngine.STOP) ? 4111 : 4112,
            new Intent(this, ReminderReceiver.class).setAction(action).putExtra("token", token)
                .setData(Uri.parse("dawak-medication-alarm://" + token + "/" + action)),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        release();
        token = intent == null ? null : intent.getStringExtra("token");
        try {
            JSONObject state = ReminderEngine.alarmSession(this, token);
            if (state == null) { stopSelf(); return START_NOT_STICKY; }
            PendingIntent open = open(this, token);
            Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, ReminderEngine.CHANNEL) : new Notification.Builder(this);
            builder.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(ReminderEngine.text(state, "Dawak · Medication alarm", "دواك · منبّه الدواء"))
                .setContentText(ReminderEngine.text(state, "Stop or snooze the alarm. Open Dawak for details.", "أوقف المنبّه أو اختر الغفوة. افتح دواك للتفاصيل."))
                .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PRIVATE)
                .setPriority(Notification.PRIORITY_MAX).setOngoing(true).setAutoCancel(false)
                .setContentIntent(open)
                .addAction(new Notification.Action.Builder(null, ReminderEngine.text(state, "Stop alarm", "إيقاف المنبّه"), action(ReminderEngine.STOP)).build());
            if (!state.optBoolean("test")) builder.addAction(new Notification.Action.Builder(null,
                ReminderEngine.text(state, "Snooze 5 min", "غفوة ٥ دقائق"), action(ReminderEngine.POSTPONE)).build());
            if (!state.optBoolean("test")) builder.addAction(new Notification.Action.Builder(null,
                ReminderEngine.text(state, "I took my medicine", "أخذت الدواء"), open(this, token, true)).build());
            if (Build.VERSION.SDK_INT < 34 || ((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).canUseFullScreenIntent())
                builder.setFullScreenIntent(open, true);
            if (Build.VERSION.SDK_INT >= 29)
                startForeground(ReminderEngine.RING_NOTIFICATION, builder.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(ReminderEngine.RING_NOTIFICATION, builder.build());
            wake = ((PowerManager)getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Dawak:MedicationAlarm");
            wake.acquire(135_000);
            active = true;
            String audioToken = token;
            audioHandler.post(() -> playSound(audioToken));
            vibrator = Build.VERSION.SDK_INT >= 31
                ? ((VibratorManager)getSystemService(VIBRATOR_MANAGER_SERVICE)).getDefaultVibrator()
                : (Vibrator)getSystemService(VIBRATOR_SERVICE);
            long[] pattern = {0, 600, 400, 600, 1200};
            if (vibrator != null && vibrator.hasVibrator()) {
                AudioAttributes audio = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
                if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), audio);
                else vibrator.vibrate(pattern, 0, audio);
            }
            handler.post(check);
            long remaining = Math.max(0, Instant.parse(state.getString("until")).toEpochMilli() - System.currentTimeMillis());
            handler.postDelayed(() -> stopSelf(), Math.min(state.optBoolean("test") ? 10_000 : 120_000, remaining));
        } catch (Exception failure) {
            android.util.Log.e("MedicationReminders", "Unable to play medication alarm");
            stopSelf();
        }
        return START_NOT_STICKY;
    }
    private void playSound(String audioToken) {
        if (!active || !audioToken.equals(token)) return;
        try {
            Uri tone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (tone == null) tone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            MediaPlayer player = new MediaPlayer();
            audioPlayer = player;
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            player.setLooping(true);
            player.setOnPreparedListener(prepared -> {
                try {
                    if (active && audioToken.equals(token) && audioPlayer == prepared
                        && ReminderEngine.alarmSession(this, audioToken) != null) prepared.start();
                    else if (audioPlayer == prepared) releaseAudio();
                } catch (Exception failure) { if (audioPlayer == prepared) releaseAudio(); }
            });
            player.setOnErrorListener((failed, what, extra) -> {
                if (audioPlayer == failed) releaseAudio();
                android.util.Log.e("MedicationReminders", "Medication alarm sound unavailable");
                return true;
            });
            // Ringtone providers may be slow after boot. Never block the alarm controls or timeout.
            player.setDataSource(this, tone);
            if (!active || !audioToken.equals(token)) { releaseAudio(); return; }
            player.prepareAsync();
        } catch (Exception failure) {
            releaseAudio();
            android.util.Log.e("MedicationReminders", "Medication alarm sound unavailable");
        }
    }
    private void releaseAudio() {
        MediaPlayer player = audioPlayer;
        audioPlayer = null;
        if (player != null) { try { player.release(); } catch (Exception ignored) {} }
    }
    private void release() {
        active = false;
        handler.removeCallbacksAndMessages(null);
        if (audioHandler != null) audioHandler.post(this::releaseAudio);
        if (vibrator != null) { vibrator.cancel(); vibrator = null; }
        if (wake != null && wake.isHeld()) wake.release();
        wake = null;
    }
    @Override public void onDestroy() {
        release();
        if (audioThread != null) audioThread.quitSafely();
        try { ReminderEngine.stopRinging(this, token, false); } catch (Exception ignored) {}
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
