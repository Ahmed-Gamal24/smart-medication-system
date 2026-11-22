package dev.smart.medication.reminders;

import android.app.*;
import android.content.*;
import android.os.*;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.TextView;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.json.*;

/** Runs only in the disposable standalone QA package, never against a user's app data. */
public class AlarmInstrumentation extends Instrumentation {
    public static class Home extends Activity {
        @Override public void onCreate(Bundle state) {
            super.onCreate(state);
            if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
            TextView view = new TextView(this); view.setText("Dawak alarm QA"); setContentView(view);
        }
    }
    private Context context;
    private int assertions;
    private File folder;
    private String owner = "11111111-1111-4111-8111-111111111111";
    private final File planFile() { return new File(context.getNoBackupFilesDir(), "medication-reminders.json"); }
    private JSONObject plan() throws Exception { return new JSONObject(new String(java.nio.file.Files.readAllBytes(planFile().toPath()), StandardCharsets.UTF_8)); }
    private void check(boolean value, String message) {
        if (!value) throw new AssertionError(message);
        assertions++;
        android.util.Log.i("DawakAlarmQA", "Passed " + assertions + ": " + message);
    }
    private JSONObject fixture(int seconds, int count) throws Exception {
        Instant at = Instant.now().plusSeconds(seconds);
        JSONArray rules = new JSONArray();
        for (int i=0;i<count;i++) rules.put(new JSONObject().put("scheduleId",UUID.randomUUID().toString())
            .put("time",DateTimeFormatter.ofPattern("HH:mm:ss").withZone(ZoneOffset.UTC).format(at))
            .put("frequency","daily").put("days",new JSONArray())
            .put("startDate",at.atZone(ZoneOffset.UTC).toLocalDate().toString()).put("endDate",JSONObject.NULL)
            .put("drugName", "QA Medicine " + (i+1)).put("dosage", "5 mg")
            .put("notBefore",Instant.now().minusSeconds(10).toString()));
        return new JSONObject().put("patientId",owner).put("timezone","UTC").put("rules",rules)
            .put("dismissals",new JSONArray()).put("title","Dawak").put("body","Open Dawak for details.");
    }
    private boolean playing() {
        for (ActivityManager.RunningServiceInfo service : ((ActivityManager)context.getSystemService(Context.ACTIVITY_SERVICE)).getRunningServices(100))
            if (service.service.getClassName().equals(MedicationAlarmService.class.getName()) && service.foreground) return true;
        return false;
    }
    private boolean text(AccessibilityNodeInfo root, String needle) {
        if (root == null) return false;
        if (root.getText() != null && root.getText().toString().contains(needle)) return true;
        for(int i=0;i<root.getChildCount();i++) if(text(root.getChild(i),needle)) return true;
        return false;
    }
    private boolean click(AccessibilityNodeInfo root, String title) {
        if (root == null) return false;
        if (root.getText() != null && root.getText().toString().equals(title)
            && root.isClickable()) return root.performAction(AccessibilityNodeInfo.ACTION_CLICK);
        for (int i=0;i<root.getChildCount();i++) if (click(root.getChild(i),title)) return true;
        return false;
    }
    private boolean clickContaining(AccessibilityNodeInfo root, String title) {
        if (root == null) return false;
        if (root.getText() != null && root.getText().toString().contains(title)
            && root.isClickable()) return root.performAction(AccessibilityNodeInfo.ACTION_CLICK);
        for (int i=0;i<root.getChildCount();i++) if (clickContaining(root.getChild(i),title)) return true;
        return false;
    }
    private void waitPlaying(boolean expected, long millis) throws Exception {
        long until=SystemClock.elapsedRealtime()+millis;
        while(playing()!=expected && SystemClock.elapsedRealtime()<until) Thread.sleep(200);
        check(playing()==expected, expected ? "Alarm foreground service must start" : "Alarm service must stop");
    }
    private void screenshot(String name) throws Exception {
        android.graphics.Bitmap image=getUiAutomation().takeScreenshot();
        if(image!=null) try(FileOutputStream out=new FileOutputStream(new File(folder,name+".png"))) { image.compress(android.graphics.Bitmap.CompressFormat.PNG,100,out); }
    }
    private String shell(String command) throws Exception {
        try (ParcelFileDescriptor file = getUiAutomation().executeShellCommand(command);
             InputStream input = new ParcelFileDescriptor.AutoCloseInputStream(file)) {
            return new String(input.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
    private void checkAlarmAudio() throws Exception {
        String dump = "";
        boolean started = false;
        long until = SystemClock.elapsedRealtime() + 8000;
        while (!started && SystemClock.elapsedRealtime() < until) {
            dump = shell("dumpsys audio");
            for (String line : dump.split("\n"))
                if (line.contains("u/pid:" + android.os.Process.myUid() + "/")
                    && line.contains("state:started") && line.contains("USAGE_ALARM")) started = true;
            if (!started) Thread.sleep(300);
        }
        try (FileOutputStream out=new FileOutputStream(new File(folder,"alarm-audio.txt"))) {
            out.write(dump.getBytes(StandardCharsets.UTF_8));
        }
        check(started,"The QA app must actually play audio on USAGE_ALARM, not merely run a service");
    }
    private void tests() throws Exception {
        ReminderEngine.clear(context);
        check(!planFile().exists(),"Clear removes persisted state");
        // Package-added and AppOp notifications settle asynchronously after a fresh install.
        long permissionUntil=SystemClock.elapsedRealtime()+10000;
        while(!((AlarmManager)context.getSystemService(Context.ALARM_SERVICE)).canScheduleExactAlarms()
              && SystemClock.elapsedRealtime()<permissionUntil) Thread.sleep(200);
        check(((AlarmManager)context.getSystemService(Context.ALARM_SERVICE)).canScheduleExactAlarms(), "Exact alarm access: " + ReminderEngine.status(context));
        check(((NotificationManager)context.getSystemService(Context.NOTIFICATION_SERVICE)).areNotificationsEnabled(), "Notifications must be enabled; runtime grant=" + context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS));
        JSONObject lost=fixture(90,1);
        ReminderEngine.replace(context,lost.toString());
        String cachedGeneration=plan().getString("generation");
        long cachedAt=Instant.parse(plan().getString("at")).toEpochMilli();
        AlarmManager manager=(AlarmManager)context.getSystemService(Context.ALARM_SERVICE);
        PendingIntent lostClock=PendingIntent.getBroadcast(context,4107,
            new Intent(context,ReminderReceiver.class).setAction(ReminderEngine.ACTION).putExtra("generation",cachedGeneration),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        manager.cancel(lostClock);
        AlarmManager.AlarmClockInfo cancelled=manager.getNextAlarmClock();
        check(cancelled==null || cancelled.getTriggerTime()!=cachedAt,"Simulated OS cancellation removes the future alarm");
        ReminderEngine.bind(context,owner);
        AlarmManager.AlarmClockInfo restored=manager.getNextAlarmClock();
        check(restored!=null && restored.getTriggerTime()==cachedAt,"Reopening the same account restores the saved alarm without a server request");
        check(plan().getString("generation").equals(cachedGeneration),"Offline restoration keeps the cached plan identity");
        ReminderEngine.clear(context);
        JSONObject first=fixture(12,2);
        ReminderEngine.replace(context,first.toString());
        Map<String,Object> status=ReminderEngine.status(context);
        check(Boolean.TRUE.equals(status.get("enabled")),"Alarm channel and permissions enabled");
        check(Boolean.TRUE.equals(status.get("fullScreen")),"Full-screen test access allowed");
        check(((Number)status.get("count")).intValue()==2,"Both simultaneous schedules retained");
        check(Instant.parse(plan().getString("at")).isAfter(Instant.now()),"Next alarm is scheduled in future");
        check(((KeyguardManager)context.getSystemService(Context.KEYGUARD_SERVICE)).isKeyguardSecure(),"The dedicated QA emulator has a secure screen lock");
        try(ParcelFileDescriptor command=getUiAutomation().executeShellCommand("input keyevent KEYCODE_SLEEP")) { Thread.sleep(500); }
        long lockUntil=SystemClock.elapsedRealtime()+3000;
        while(!((KeyguardManager)context.getSystemService(Context.KEYGUARD_SERVICE)).isKeyguardLocked()
              && SystemClock.elapsedRealtime()<lockUntil) Thread.sleep(200);
        check(((KeyguardManager)context.getSystemService(Context.KEYGUARD_SERVICE)).isKeyguardLocked(),"Test phone must be locked before the due time");
        waitPlaying(true,20_000);
        JSONObject ringing=plan().getJSONObject("ringing");
        String token=ringing.getString("token");
        check(ringing.getJSONArray("entries").length()==2,"Simultaneous medicines ring as one alarm");
        check(plan().getJSONObject("delivered").length()==2,"Only today's local deliveries recorded");
        check(Instant.parse(plan().getString("at")).isAfter(Instant.now().plusSeconds(20*3600)),"Tomorrow's repeat is armed before ringing");
        long uiUntil=SystemClock.elapsedRealtime()+5000;
        while(!text(getUiAutomation().getRootInActiveWindow(),"Medication time") && SystemClock.elapsedRealtime()<uiUntil) Thread.sleep(200);
        screenshot("locked-alarm");
        check(text(getUiAutomation().getRootInActiveWindow(),"Medication time"),"Locked phone shows private alarm screen");
        check(text(getUiAutomation().getRootInActiveWindow(),"Stopping the alarm does not record a dose."),"Stop is distinct from intake");
        check(text(getUiAutomation().getRootInActiveWindow(),"I took my medicine"),"Alarm offers explicit intake action");
        check(!text(getUiAutomation().getRootInActiveWindow(),"QA Medicine"),"Medicine names are not exposed on the lock screen");
        try { ReminderEngine.confirmationDetails(context,token); check(false,"Locked confirmation must reject"); }
        catch (IllegalStateException expected) { check(true,"Native intake details require device unlock"); }
        screenshot("locked-alarm");
        checkAlarmAudio();
        PendingIntent oldStop = null;
        for (android.service.notification.StatusBarNotification notice :
             ((NotificationManager)context.getSystemService(Context.NOTIFICATION_SERVICE)).getActiveNotifications())
            if (notice.getId()==ReminderEngine.RING_NOTIFICATION)
                oldStop=notice.getNotification().actions[0].actionIntent;
        check(oldStop!=null,"The real notification provides an alarm-stop action");
        ReminderEngine.stopRinging(context,"stale-token",false);
        check(playing(),"Stale actions cannot stop a newer alarm");
        check(click(getUiAutomation().getRootInActiveWindow(),"Snooze 5 minutes"),"Snooze works from the locked alarm screen");
        waitPlaying(false,3000);
        JSONObject snooze=plan().getJSONObject("snoozed");
        check(!plan().has("ringing"),"Snooze clears active ringing");
        long delay=Duration.between(Instant.now(),Instant.parse(snooze.getString("wakeAt"))).getSeconds();
        check(delay>=295 && delay<=300,"Snooze is five minutes");
        ReminderEngine.replace(context,first.toString());
        check(plan().has("snoozed"),"Refresh preserves an eligible snooze");
        ReminderEngine.restore(context);
        check(((AlarmManager)context.getSystemService(Context.ALARM_SERVICE)).getNextAlarmClock().getTriggerTime()
            ==Instant.parse(snooze.getString("wakeAt")).toEpochMilli(),"Restore rearms snooze");
        ReminderEngine.fireSnooze(context,plan().getJSONObject("snoozed").getString("token"));
        check(!plan().has("ringing") && plan().getJSONObject("snoozed").getString("wakeAt").equals(snooze.getString("wakeAt")),
            "An early snooze broadcast must rearm the promised time without ringing or losing it");
        JSONObject overlap=fixture(3,1);
        JSONArray overlapRules=overlap.getJSONArray("rules");
        for(int i=0;i<first.getJSONArray("rules").length();i++) overlapRules.put(first.getJSONArray("rules").getJSONObject(i));
        ReminderEngine.replace(context,overlap.toString());
        waitPlaying(true,10000);
        check(plan().has("snoozed"),"A different due medicine must preserve earlier snoozes");
        check(plan().getJSONObject("snoozed").getString("wakeAt").equals(snooze.getString("wakeAt")),"Earlier snooze keeps its promised instant");
        ReminderEngine.stopRinging(context,plan().getJSONObject("ringing").getString("token"),true);
        waitPlaying(false,3000);
        check(plan().getJSONObject("snoozed").getJSONArray("entries").length()==3,"Overlapping snoozes keep every schedule");
        check(plan().getJSONObject("snoozed").getString("wakeAt").equals(snooze.getString("wakeAt")),"Second snooze does not postpone the first one");
        for(int i=0;i<2;i++) {
            JSONObject entry=snooze.getJSONArray("entries").getJSONObject(i);
            ReminderEngine.dismiss(context,owner,entry.getString("id"),entry.getString("date"));
        }
        check(plan().getJSONObject("snoozed").getJSONArray("entries").length()==1,"Confirming earlier doses preserves the other snooze");
        JSONObject remaining=plan().getJSONObject("snoozed").getJSONArray("entries").getJSONObject(0);
        ReminderEngine.dismiss(context,owner,remaining.getString("id"),remaining.getString("date"));
        check(!plan().has("snoozed"),"Confirmed schedules cannot re-ring through snooze");
        check(plan().getJSONArray("rules").length()==3,"Dismissal keeps future recurrence");
        JSONObject second=fixture(3,1);
        ReminderEngine.replace(context,second.toString());
        waitPlaying(true,10_000);
        String secondToken=plan().getJSONObject("ringing").getString("token");
        ReminderEngine.stopRinging(context,token,false);
        check(playing(),"An old valid token cannot stop the next alarm");
        oldStop.send();
        Thread.sleep(600);
        check(playing() && plan().getJSONObject("ringing").getString("token").equals(secondToken),
            "An actual old notification PendingIntent must not acquire the new alarm's token");
        JSONObject removed=new JSONObject(second.toString()).put("rules",new JSONArray());
        ReminderEngine.replace(context,removed.toString());
        waitPlaying(false,3000);
        check(!plan().has("ringing"),"Removing a rule stops its alarm");
        // Preview uses the same playback path with a shorter monotonic timeout.
        startActivitySync(new Intent(context,Home.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        ReminderEngine.testAlarm(context);
        waitPlaying(true,3000);
        check(plan().getJSONObject("ringing").getBoolean("test"),"Test alarm is explicitly non-clinical");
        check(plan().getJSONObject("delivered").length()==0,"Test does not create a delivered dose");
        waitPlaying(false,13_000);
        check(!plan().has("ringing"),"Test timeout clears session");
        JSONObject last=fixture(3,1);
        ReminderEngine.replace(context,last.toString());
        String generation=plan().getString("generation");
        waitPlaying(true,10_000);
        ReminderEngine.bind(context,"22222222-2222-4222-8222-222222222222");
        waitPlaying(false,3000);
        check(!planFile().exists(),"Account change erases all old alarms");
        ReminderEngine.fire(context,generation);
        check(!playing() && !planFile().exists(),"Old receiver cannot resurrect account data");
        // Exercise the real native UI intake flow with no React process, API or network sender.
        JSONObject intake=fixture(3,2);
        ReminderEngine.replace(context,intake.toString()); waitPlaying(true,10000);
        String intakeToken=plan().getJSONObject("ringing").getString("token");
        startActivitySync(new Intent(context,MedicationAlarmActivity.class).putExtra("token",intakeToken).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        Thread.sleep(400);
        check(click(getUiAutomation().getRootInActiveWindow(),"I took my medicine"),"Intake is accessible without opening React Native");
        Thread.sleep(800);
        check(new JSONArray(AlarmConfirmations.pending(context,owner)).length()==0,"Requesting unlock does not yet record intake");
        shell("input text 1234"); shell("input keyevent 66");
        long unlockedUntil=SystemClock.elapsedRealtime()+4000;
        while(((KeyguardManager)context.getSystemService(Context.KEYGUARD_SERVICE)).isKeyguardLocked()
            && SystemClock.elapsedRealtime()<unlockedUntil) Thread.sleep(100);
        check(!((KeyguardManager)context.getSystemService(Context.KEYGUARD_SERVICE)).isKeyguardLocked(),"Intake flow dismisses the secure keyguard before showing medicine details");
        Thread.sleep(400);
        check(text(getUiAutomation().getRootInActiveWindow(),"QA Medicine 1") && text(getUiAutomation().getRootInActiveWindow(),"QA Medicine 2"),"Unlocked review identifies each simultaneous medicine");
        check(click(getUiAutomation().getRootInActiveWindow(),"Confirm taken"),"Intake review provides an explicit confirmation");
        Thread.sleep(250);
        check(new JSONArray(AlarmConfirmations.pending(context,owner)).length()==0 && playing(),"An empty selection neither records a dose nor stops sound");
        check(clickContaining(getUiAutomation().getRootInActiveWindow(),"QA Medicine 1"),"Patient can select just one of two medicines");
        Thread.sleep(3500); // Let the transient Android heads-up banner leave the review unobstructed.
        screenshot("intake-selection");
        check(click(getUiAutomation().getRootInActiveWindow(),"Confirm taken"),"Selected intake is saved from the alarm UI");
        waitPlaying(false,3000);
        JSONArray saved=new JSONArray(AlarmConfirmations.pending(context,owner));
        check(saved.length()==1,"Only the selected medicine enters the offline outbox");
        JSONObject receipt=saved.getJSONObject(0);
        check(receipt.getString("scheduleId").equals(intake.getJSONArray("rules").getJSONObject(0).getString("scheduleId")),"Outbox refers to the selected schedule, not its neighbour");
        check(Instant.parse(receipt.getString("takenAt")).isAfter(Instant.parse(receipt.getString("scheduledAt"))),"Original intake time is captured locally");
        check(plan().getJSONArray("localDismissals").length()==1,"Intake suppresses only that local date");
        ReminderEngine.replace(context,intake.toString());
        check(plan().getJSONArray("dismissals").length()>=1,"Plan refresh retains unsent local intake dismissal");
        check(plan().getJSONArray("rules").length()==2,"Intake never removes tomorrow's recurrence");
        check(new JSONArray(AlarmConfirmations.pending(context,"22222222-2222-4222-8222-222222222222")).length()==0,"Another account cannot import the first patient's outbox");
        AlarmConfirmations.acknowledge(context,"22222222-2222-4222-8222-222222222222",receipt.getString("eventId"));
        check(new JSONArray(AlarmConfirmations.pending(context,owner)).length()==1,"Another owner's acknowledgement cannot erase the record");
        ReminderEngine.clear(context);
        check(new JSONArray(AlarmConfirmations.pending(context,owner)).length()==1,"Disabling alarms or signing out cannot erase unsent dose history");
        AlarmConfirmations.acknowledge(context,owner,receipt.getString("eventId"));
        check(new JSONArray(AlarmConfirmations.pending(context,owner)).length()==0,"An imported durable event can be acknowledged separately from reminder settings");
        JSONObject arabic=fixture(3,1).put("body","افتح دواك لمراجعة الدواء");
        arabic.getJSONArray("rules").getJSONObject(0).put("drugName","دواء تجريبي").put("dosage","قرص واحد");
        ReminderEngine.replace(context,arabic.toString()); waitPlaying(true,10000);
        startActivitySync(new Intent(context,MedicationAlarmActivity.class)
            .putExtra("token",plan().getJSONObject("ringing").getString("token")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        Thread.sleep(400);
        check(click(getUiAutomation().getRootInActiveWindow(),"أخذت الدواء"),"Arabic intake action opens the same native review");
        Thread.sleep(3500);
        check(text(getUiAutomation().getRootInActiveWindow(),"دواء تجريبي") && text(getUiAutomation().getRootInActiveWindow(),"تأكيد تناول الدواء"),"Arabic medicine and explicit confirmation are readable");
        screenshot("intake-selection-ar");
        check(click(getUiAutomation().getRootInActiveWindow(),"العودة للمنبّه"),"Review can return without confirming");
        Thread.sleep(250);
        check(click(getUiAutomation().getRootInActiveWindow(),"إيقاف المنبّه"),"Arabic stop action remains independent of intake");
        waitPlaying(false,3000);
        check(new JSONArray(AlarmConfirmations.pending(context,owner)).length()==0,"Cancelling review and stopping cannot record intake");
        // Keep the real two-minute timeout last, after faster intake/UI checks.
        ReminderEngine.replace(context,fixture(3,1).toString());
        waitPlaying(true,10_000);
        waitPlaying(false,125_000);
        check(!plan().has("ringing"),"Real alarm stops and clears after its bounded timeout");
        check(plan().getJSONArray("rules").length()==1,"Timeout retains tomorrow's schedule");
        // Runtime POST_NOTIFICATIONS revocation kills the target UID, including
        // this instrumentation. Verify that from the host against the final APK;
        // changing the legacy AppOp is not a runtime-permission revocation.
    }
    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }
    @Override public void onStart() {
        Bundle output=new Bundle();
        try {
            context=getTargetContext(); folder=context.getExternalFilesDir(null);
            tests();
            JSONObject result=new JSONObject().put("passed",true).put("assertions",assertions)
                .put("scope","Exact Java native sources in disposable alarm QA APK; emulator permissions pregranted; not physical-device evidence");
            try(FileOutputStream out=new FileOutputStream(new File(folder,"alarm-qa.json"))) { out.write(result.toString(2).getBytes(StandardCharsets.UTF_8)); }
            output.putString("result",result.toString()); finish(Activity.RESULT_OK,output);
        } catch(Throwable failure) {
            output.putString("failure",failure.toString()); output.putInt("assertions",assertions); finish(Activity.RESULT_CANCELED,output);
        } finally { if(context!=null) ReminderEngine.clear(context); }
    }
}
