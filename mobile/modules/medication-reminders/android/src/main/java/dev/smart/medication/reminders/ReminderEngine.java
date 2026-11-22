package dev.smart.medication.reminders;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import org.json.*;

/** One persisted next alarm for the whole account, not one alarm per future dose. */
public final class ReminderEngine {
    static final String ACTION = "dev.smart.medication.reminders.FIRE";
    static final String SNOOZE = "dev.smart.medication.reminders.SNOOZE_FIRE";
    static final String STOP = "dev.smart.medication.reminders.STOP";
    static final String POSTPONE = "dev.smart.medication.reminders.POSTPONE";
    static final String CHANNEL = "medication-alarm-v1";
    static final int RING_NOTIFICATION = 4201;
    private ReminderEngine() {}
    private static AtomicFile file(Context c) {
        return new AtomicFile(new File(c.getNoBackupFilesDir(), "medication-reminders.json"));
    }
    private static JSONObject read(Context c) throws Exception {
        if (!file(c).getBaseFile().exists())
            return null;
        return new JSONObject(new String(file(c).readFully(), StandardCharsets.UTF_8));
    }
    private static void write(Context c, JSONObject plan) throws Exception {
        AtomicFile file = file(c);
        FileOutputStream stream = file.startWrite();
        try {
            stream.write(plan.toString().getBytes(StandardCharsets.UTF_8));
            file.finishWrite(stream);
        } catch (Exception error) {
            file.failWrite(stream);
            throw error;
        }
    }
    private static AlarmManager alarms(Context c) {
        return (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    }
    private static NotificationManager notices(Context c) {
        return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    }
    private static boolean permitted(Context c) {
        NotificationChannel channel = Build.VERSION.SDK_INT >= 26
            ? notices(c).getNotificationChannel(CHANNEL) : null;
        return notices(c).areNotificationsEnabled()
            && (channel == null || channel.getImportance() >= NotificationManager.IMPORTANCE_HIGH)
            && (Build.VERSION.SDK_INT < 33
                || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED);
    }
    private static boolean exact(Context c) {
        return Build.VERSION.SDK_INT < 31 || alarms(c).canScheduleExactAlarms();
    }
    private static PendingIntent alarm(Context c, String generation) {
        Intent intent = new Intent(c, ReminderReceiver.class)
                            .setAction(ACTION)
                            .putExtra("generation", generation);
        return PendingIntent.getBroadcast(
            c, 4107, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private static String tag(String schedule, String date) {
        return "medication:" + schedule + ":" + date;
    }
    public static synchronized Map<String, Object> status(Context c) throws Exception {
        JSONObject plan = read(c);
        NotificationChannel channel =
            Build.VERSION.SDK_INT >= 26 ? notices(c).getNotificationChannel(CHANNEL) : null;
        Map<String, Object> result = new HashMap<>();
        result.put("enabled",
            plan != null && permitted(c) && exact(c)
                && (channel == null || channel.getImportance() >= NotificationManager.IMPORTANCE_HIGH));
        result.put("exact", exact(c));
        result.put("count", plan == null ? 0 : plan.getJSONArray("rules").length());
        result.put("fullScreen", Build.VERSION.SDK_INT < 34 || notices(c).canUseFullScreenIntent());
        result.put("alarm", true);
        return result;
    }
    public static synchronized void bind(Context c, String owner) throws Exception {
        JSONObject plan = read(c);
        if (plan != null && !plan.getString("patientId").equals(owner))
            clear(c);
        else if (plan != null)
            // Android cancels alarms after force-stop. Reopening must restore the saved
            // recurrence and snoozes without waiting for a network reminder-plan refresh.
            restore(c);
    }
    public static synchronized void clear(Context c) {
        alarms(c).cancel(alarm(c, ""));
        alarms(c).cancel(snoozeIntent(c, ""));
        c.stopService(new Intent(c, MedicationAlarmService.class));
        file(c).delete();
        notices(c).cancelAll();
    }
    public static synchronized void replace(Context c, String raw) throws Exception {
        JSONObject incoming = new JSONObject(raw);
        UUID.fromString(incoming.getString("patientId"));
        ZoneId.of(incoming.getString("timezone"));
        JSONArray rules = incoming.getJSONArray("rules");
        if (rules.length() > 512)
            throw new IllegalArgumentException("Reminder capacity exceeded");
        for (int i = 0; i < rules.length(); i++) validate(rules.getJSONObject(i));
        if (!permitted(c) || !exact(c))
            throw new IllegalStateException("Notification and exact alarm access required");
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL, "Dawak medication alarms", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Medication alarm controls. The alarm plays through the alarm audio stream.");
            channel.setSound(null, null);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
            notices(c).createNotificationChannel(channel);
            if (notices(c).getNotificationChannel(CHANNEL).getImportance() < NotificationManager.IMPORTANCE_HIGH)
                throw new IllegalStateException("Medication alarm channel needs high importance");
        }
        JSONObject previous = read(c);
        JSONObject delivered = previous != null
                && previous.getString("patientId").equals(incoming.getString("patientId"))
            ? previous.optJSONObject("delivered")
            : null;
        if (delivered == null)
            delivered = new JSONObject();
        JSONArray dismissals = incoming.getJSONArray("dismissals");
        // A refresh must not resurrect a locally confirmed date before its outbox is sent.
        JSONArray local = previous != null && previous.getString("patientId").equals(incoming.getString("patientId"))
            ? previous.optJSONArray("localDismissals") : null;
        JSONArray retainedLocal = new JSONArray();
        if (local != null) for (int i=0; i<local.length(); i++) {
            JSONObject item = local.getJSONObject(i);
            if (!LocalDate.parse(item.getString("localDate")).isBefore(LocalDate.now(ZoneId.of(incoming.getString("timezone"))).minusDays(8))) {
                retainedLocal.put(item); dismissals.put(item);
            }
        }
        incoming.put("localDismissals", retainedLocal);
        // Also recover a committed outbox if the process died before dismissing its alarm.
        JSONArray pending = new JSONArray(AlarmConfirmations.pending(c, incoming.getString("patientId")));
        for (int i=0; i<pending.length(); i++) {
            JSONObject item = pending.getJSONObject(i);
            dismissals.put(new JSONObject().put("scheduleId",item.getString("scheduleId")).put("localDate",item.getString("localDate")));
        }
        for (int i = 0; i < dismissals.length(); i++) {
            JSONObject d = dismissals.getJSONObject(i);
            remember(delivered, d.getString("scheduleId"), d.getString("localDate"));
        }
        // Retain only current rules, so archived identifiers never accumulate indefinitely.
        JSONObject retained = new JSONObject();
        for (int i = 0; i < rules.length(); i++) {
            String id = rules.getJSONObject(i).getString("scheduleId");
            if (delivered.has(id))
                retained.put(id, delivered.getString(id));
        }
        incoming.put("delivered", retained).put("generation", UUID.randomUUID().toString());
        if (previous != null && previous.getString("patientId").equals(incoming.getString("patientId"))) {
            for (String key : List.of("ringing", "snoozed")) {
                JSONObject state = previous.optJSONObject(key);
                if (state != null && (key.equals("snoozed") || Instant.parse(state.getString("until")).isAfter(Instant.now()))
                        && validSession(incoming, state)) incoming.put(key, state);
            }
        }
        if (!incoming.has("ringing")) {
            c.stopService(new Intent(c, MedicationAlarmService.class));
            notices(c).cancel(RING_NOTIFICATION);
        }
        if (!incoming.has("snoozed")) alarms(c).cancel(snoozeIntent(c, ""));
        if (previous != null
            && !previous.getString("patientId").equals(incoming.getString("patientId")))
            notices(c).cancelAll();
        write(c, incoming);
        arm(c, incoming, Instant.now());
        armSnoozes(c, incoming);
    }
    private static void validate(JSONObject rule) throws Exception {
        UUID.fromString(rule.getString("scheduleId"));
        LocalTime.parse(rule.getString("time"));
        LocalDate start = LocalDate.parse(rule.getString("startDate"));
        if (!rule.isNull("endDate") && LocalDate.parse(rule.getString("endDate")).isBefore(start))
            throw new IllegalArgumentException("Invalid course dates");
        Instant.parse(rule.getString("notBefore"));
        String frequency = rule.getString("frequency");
        if (!frequency.equals("daily") && !frequency.equals("specific_days"))
            throw new IllegalArgumentException("Invalid repeat pattern");
        JSONArray days = rule.getJSONArray("days");
        if (frequency.equals("specific_days") && days.length() == 0)
            throw new IllegalArgumentException("Weekdays required");
        for (int i = 0; i < days.length(); i++)
            if (days.getInt(i) < 1 || days.getInt(i) > 7)
                throw new IllegalArgumentException("Invalid weekday");
    }
    private static void remember(JSONObject delivered, String schedule, String date)
        throws Exception {
        LocalDate parsed = LocalDate.parse(date);
        String old = delivered.optString(schedule, "");
        if (old.isEmpty() || parsed.isAfter(LocalDate.parse(old)))
            delivered.put(schedule, date);
    }
    private static Instant next(JSONObject rule, JSONObject delivered, ZoneId zone, Instant now)
        throws Exception {
        Set<Integer> days = new HashSet<>();
        if (rule.getString("frequency").equals("specific_days")) {
            JSONArray values = rule.getJSONArray("days");
            for (int i = 0; i < values.length(); i++) days.add(values.getInt(i));
        }
        String id = rule.getString("scheduleId");
        return ReminderClock.next(LocalTime.parse(rule.getString("time")), days,
            LocalDate.parse(rule.getString("startDate")),
            rule.isNull("endDate") ? null : LocalDate.parse(rule.getString("endDate")),
            Instant.parse(rule.getString("notBefore")), zone, now,
            delivered.has(id) ? LocalDate.parse(delivered.getString(id)) : null);
    }
    private static void arm(Context c, JSONObject plan, Instant now) throws Exception {
        alarms(c).cancel(alarm(c, plan.getString("generation")));
        if (!exact(c))
            return;
        JSONArray rules = plan.getJSONArray("rules"), due = new JSONArray();
        ZoneId zone = ZoneId.of(plan.getString("timezone"));
        Instant earliest = null;
        for (int i = 0; i < rules.length(); i++) {
            JSONObject rule = rules.getJSONObject(i);
            Instant at = next(rule, plan.getJSONObject("delivered"), zone, now);
            if (at == null)
                continue;
            if (earliest == null || at.isBefore(earliest)) {
                earliest = at;
                due = new JSONArray();
            }
            if (at.equals(earliest))
                due.put(rule.getString("scheduleId"));
        }
        if (earliest == null) {
            plan.remove("at");
            plan.remove("due");
            write(c, plan);
            return;
        }
        plan.put("at", earliest.toString()).put("due", due);
        write(c, plan);
        setClock(c, earliest, alarm(c, plan.getString("generation")));
    }
    private static void setClock(Context c, Instant at, PendingIntent operation) {
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        PendingIntent show = PendingIntent.getActivity(c, 4108, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        alarms(c).setAlarmClock(new AlarmManager.AlarmClockInfo(at.toEpochMilli(), show), operation);
    }
    public static synchronized void restore(Context c) throws Exception {
        JSONObject plan = read(c);
        if (plan != null) {
            arm(c, plan, Instant.now());
            armSnoozes(c, plan);
        }
    }
    public static synchronized void dismiss(Context c, String owner, String schedule, String date)
        throws Exception {
        JSONObject plan = read(c);
        if (plan == null || !plan.getString("patientId").equals(owner))
            return;
        remember(plan.getJSONObject("delivered"), schedule, date);
        JSONArray dismissals = plan.getJSONArray("dismissals");
        dismissals.put(new JSONObject().put("scheduleId", schedule).put("localDate", date));
        for (String key : List.of("ringing", "snoozed")) {
            JSONObject state = plan.optJSONObject(key);
            if (state != null && !validSession(plan, state)) {
                plan.remove(key);
                if (key.equals("ringing")) {
                    c.stopService(new Intent(c, MedicationAlarmService.class));
                    notices(c).cancel(RING_NOTIFICATION);
                } else alarms(c).cancel(snoozeIntent(c, ""));
            }
        }
        notices(c).cancel(tag(schedule, date), 0);
        write(c, plan);
        arm(c, plan, Instant.now());
        armSnoozes(c, plan);
    }
    public static synchronized void fire(Context c, String generation) throws Exception {
        JSONObject plan = read(c);
        if (plan == null || !plan.getString("generation").equals(generation) || !plan.has("at"))
            return;
        Instant now = Instant.now(), at = Instant.parse(plan.getString("at"));
        if (at.isAfter(now)) {
            arm(c, plan, now);
            return;
        }
        JSONArray rules = plan.getJSONArray("rules");
        List<JSONObject> display = new ArrayList<>();
        JSONObject delivered = plan.getJSONObject("delivered");
        ZoneId zone = ZoneId.of(plan.getString("timezone"));
        // If Doze delayed the earliest alarm, include other doses due in that same
        // interval rather than silently jumping those schedules to tomorrow.
        for (int i = 0; i < rules.length(); i++) {
            JSONObject rule = rules.getJSONObject(i);
            String id = rule.getString("scheduleId");
            Set<Integer> days = new HashSet<>();
            if (rule.getString("frequency").equals("specific_days")) {
                JSONArray values = rule.getJSONArray("days");
                for (int d = 0; d < values.length(); d++) days.add(values.getInt(d));
            }
            Instant due = ReminderClock.due(LocalTime.parse(rule.getString("time")), days,
                LocalDate.parse(rule.getString("startDate")),
                rule.isNull("endDate") ? null : LocalDate.parse(rule.getString("endDate")),
                Instant.parse(rule.getString("notBefore")), zone, at, now,
                delivered.has(id) ? LocalDate.parse(delivered.getString(id)) : null);
            if (due == null)
                continue;
            String date = due.atZone(zone).toLocalDate().toString();
            remember(delivered, id, date);
            if (permitted(c) && Duration.between(due, now).compareTo(Duration.ofMinutes(60)) <= 0)
                display.add(
                    new JSONObject().put("id", id).put("date", date).put("at", due.toString()));
        }
        write(c, plan);
        // The chain is re-armed natively, even with no JS runtime or network connection.
        arm(c, plan, now);
        if (!display.isEmpty()) beginRing(c, plan, new JSONArray(display), false);
    }

    static String text(JSONObject plan, String en, String ar) {
        return plan.optString("body").matches("(?s).*[\\u0600-\\u06ff].*") ? ar : en;
    }
    private static PendingIntent snoozeIntent(Context c, String token) {
        return PendingIntent.getBroadcast(c, 4110,
            new Intent(c, ReminderReceiver.class).setAction(SNOOZE).putExtra("token", token),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private static boolean validSession(JSONObject plan, JSONObject state) throws Exception {
        if (state.optBoolean("test")) return true;
        JSONArray entries = state.getJSONArray("entries"), rules = plan.getJSONArray("rules");
        JSONArray dismissed = plan.getJSONArray("dismissals");
        JSONArray retained = new JSONArray();
        for (int i = 0; i < entries.length(); i++) {
            JSONObject entry = entries.getJSONObject(i);
            boolean eligible = false;
            for (int r = 0; r < rules.length(); r++) {
                JSONObject rule = rules.getJSONObject(r);
                if (rule.getString("scheduleId").equals(entry.getString("id"))
                    && !Instant.parse(entry.getString("at")).isBefore(Instant.parse(rule.getString("notBefore")))
                    && !LocalDate.parse(entry.getString("date")).isBefore(LocalDate.parse(rule.getString("startDate")))
                    && (rule.isNull("endDate") || !LocalDate.parse(entry.getString("date")).isAfter(LocalDate.parse(rule.getString("endDate")))))
                    eligible = true;
            }
            for (int d = 0; d < dismissed.length(); d++) {
                JSONObject outcome = dismissed.getJSONObject(d);
                if (outcome.getString("scheduleId").equals(entry.getString("id"))
                    && outcome.getString("localDate").equals(entry.getString("date"))) eligible = false;
            }
            if (eligible) retained.put(entry);
        }
        state.put("entries", retained);
        return retained.length() > 0;
    }
    private static String entryKey(JSONObject entry) throws Exception {
        return entry.getString("id") + ":" + entry.getString("date");
    }
    private static void armSnoozes(Context c, JSONObject plan) throws Exception {
        alarms(c).cancel(snoozeIntent(c, ""));
        JSONObject state = plan.optJSONObject("snoozed");
        if (state == null) return;
        JSONArray retained = new JSONArray();
        Instant now = Instant.now(), earliest = null;
        if (validSession(plan, state)) {
            JSONArray entries = state.getJSONArray("entries");
            for (int i = 0; i < entries.length(); i++) {
                JSONObject entry = entries.getJSONObject(i);
                Instant at = Instant.parse(entry.optString("wakeAt", state.optString("wakeAt")));
                if (at.plusSeconds(120).isBefore(now)) continue;
                entry.put("wakeAt", at.toString());
                retained.put(entry);
                if (earliest == null || at.isBefore(earliest)) earliest = at;
            }
        }
        if (earliest == null) plan.remove("snoozed");
        else {
            state.put("entries", retained).put("wakeAt", earliest.toString())
                .put("token", UUID.randomUUID().toString());
        }
        write(c, plan);
        if (earliest != null && exact(c)) setClock(c, earliest.isAfter(now) ? earliest : now.plusSeconds(1),
            snoozeIntent(c, state.getString("token")));
    }
    private static void beginRing(Context c, JSONObject plan, JSONArray entries, boolean test) throws Exception {
        // A second due medicine must not erase an existing ringing group or a future snooze.
        Map<String, JSONObject> merged = new LinkedHashMap<>();
        JSONObject previous = plan.optJSONObject("ringing");
        if (!test && previous != null && !previous.optBoolean("test")
            && Instant.parse(previous.getString("until")).isAfter(Instant.now()) && validSession(plan, previous)) {
            JSONArray old = previous.getJSONArray("entries");
            for (int i = 0; i < old.length(); i++) merged.put(entryKey(old.getJSONObject(i)), old.getJSONObject(i));
        }
        for (int i = 0; i < entries.length(); i++) merged.put(entryKey(entries.getJSONObject(i)), entries.getJSONObject(i));
        JSONObject session = new JSONObject().put("token", UUID.randomUUID().toString())
            .put("entries", new JSONArray(merged.values())).put("test", test)
            .put("until", Instant.now().plusSeconds(test ? 10 : 120).toString());
        plan.put("ringing", session);
        write(c, plan);
        Intent service = new Intent(c, MedicationAlarmService.class).putExtra("token", session.getString("token"));
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(service);
            else c.startService(service);
        } catch (RuntimeException failure) {
            plan.remove("ringing");
            write(c, plan);
            throw failure;
        }
    }
    public static synchronized JSONObject alarmSession(Context c, String token) throws Exception {
        JSONObject plan = read(c);
        if (plan == null || !plan.has("ringing") || !permitted(c)) return null;
        JSONObject session = plan.getJSONObject("ringing");
        if (!session.getString("token").equals(token)
            || !Instant.parse(session.getString("until")).isAfter(Instant.now())
            || !validSession(plan, session)) return null;
        return new JSONObject(session.toString()).put("title", plan.getString("title"))
            .put("body", plan.getString("body")).put("timezone", plan.getString("timezone"));
    }
    /** Private details are available only after the device keyguard is dismissed. */
    public static synchronized JSONArray confirmationDetails(Context c, String token) throws Exception {
        if (((KeyguardManager)c.getSystemService(Context.KEYGUARD_SERVICE)).isKeyguardLocked())
            throw new IllegalStateException("Unlock your phone");
        JSONObject state = alarmSession(c, token), plan = read(c);
        JSONArray result = new JSONArray();
        if (state == null || state.optBoolean("test")) return result;
        JSONArray entries = state.getJSONArray("entries"), rules = plan.getJSONArray("rules");
        for (int i=0; i<entries.length(); i++) {
            JSONObject entry = entries.getJSONObject(i);
            for (int r=0; r<rules.length(); r++) {
                JSONObject rule = rules.getJSONObject(r);
                if (entry.getString("id").equals(rule.getString("scheduleId"))
                    && !rule.optString("drugName").isBlank() && !rule.optString("dosage").isBlank()) {
                    result.put(new JSONObject(entry.toString()).put("drugName",rule.getString("drugName"))
                        .put("dosage",rule.getString("dosage")));
                }
            }
        }
        return result;
    }
    public static synchronized void confirmTaken(Context c, String token, JSONArray selection) throws Exception {
        JSONArray eligible = confirmationDetails(c, token), selected = new JSONArray();
        if (selection.length() == 0) throw new IllegalArgumentException("Select the dose you took");
        Set<String> keys = new HashSet<>();
        for (int i=0; i<selection.length(); i++) {
            String id = selection.getString(i);
            boolean found = false;
            for (int d=0; d<eligible.length(); d++) {
                JSONObject entry = eligible.getJSONObject(d);
                if (entryKey(entry).equals(id)) {
                    if (keys.add(id)) selected.put(entry);
                    found = true;
                }
            }
            if (!found) throw new IllegalStateException("This alarm has changed. Review your doses");
        }
        JSONObject plan = read(c);
        AlarmConfirmations.save(c, plan.getString("patientId"), selected);
        JSONArray local = plan.optJSONArray("localDismissals");
        if (local == null) local = new JSONArray();
        for (int i=0; i<selected.length(); i++) {
            JSONObject entry = selected.getJSONObject(i);
            JSONObject dismissal = new JSONObject().put("scheduleId", entry.getString("id")).put("localDate", entry.getString("date"));
            local.put(dismissal);
            plan.getJSONArray("dismissals").put(dismissal);
        }
        plan.put("localDismissals", local);
        write(c, plan);
        stopRinging(c, token, false);
    }
    public static synchronized void stopRinging(Context c, String token, boolean snooze) throws Exception {
        JSONObject plan = read(c);
        if (plan == null || !plan.has("ringing")) return;
        JSONObject state = plan.getJSONObject("ringing");
        if (!state.getString("token").equals(token)) return;
        plan.remove("ringing");
        Instant next = Instant.now().plusSeconds(300);
        if (snooze && !state.optBoolean("test") && validSession(plan, state)) {
            // Each schedule/date keeps its own snooze instant; new doses cannot overwrite it.
            Map<String, JSONObject> pending = new LinkedHashMap<>();
            JSONObject existing = plan.optJSONObject("snoozed");
            if (existing != null && validSession(plan, existing)) {
                JSONArray old = existing.getJSONArray("entries");
                for (int i = 0; i < old.length(); i++) {
                    JSONObject entry = old.getJSONObject(i);
                    entry.put("wakeAt", entry.optString("wakeAt", existing.getString("wakeAt")));
                    pending.put(entryKey(entry), entry);
                }
            }
            JSONArray entries = state.getJSONArray("entries");
            for (int i = 0; i < entries.length(); i++) {
                JSONObject entry = entries.getJSONObject(i);
                if (!next.isAfter(Instant.parse(entry.getString("at")).plusSeconds(3600))) {
                    entry.put("wakeAt", next.toString());
                    pending.put(entryKey(entry), entry);
                }
            }
            if (!pending.isEmpty()) plan.put("snoozed", new JSONObject()
                .put("entries", new JSONArray(pending.values())).put("wakeAt", next.toString()));
        }
        write(c, plan);
        armSnoozes(c, plan);
        c.stopService(new Intent(c, MedicationAlarmService.class));
        notices(c).cancel(RING_NOTIFICATION);
    }
    public static synchronized void fireSnooze(Context c, String token) throws Exception {
        JSONObject plan = read(c);
        if (plan == null || !plan.has("snoozed") || !permitted(c)) return;
        JSONObject state = plan.getJSONObject("snoozed");
        if (!state.getString("token").equals(token)) return;
        Instant now = Instant.now(), at = Instant.parse(state.getString("wakeAt"));
        if (at.isAfter(now)) { armSnoozes(c, plan); return; }
        JSONArray due = new JSONArray(), later = new JSONArray();
        if (validSession(plan, state)) {
            JSONArray entries = state.getJSONArray("entries");
            for (int i = 0; i < entries.length(); i++) {
                JSONObject entry = entries.getJSONObject(i);
                Instant wake = Instant.parse(entry.optString("wakeAt", state.getString("wakeAt")));
                if (wake.isAfter(now)) later.put(entry);
                else if (!wake.plusSeconds(120).isBefore(now)) due.put(entry);
            }
        }
        if (later.length() == 0) plan.remove("snoozed");
        else state.put("entries", later);
        write(c, plan);
        armSnoozes(c, plan);
        if (due.length() > 0) beginRing(c, plan, due, false);
    }

    public static synchronized void testAlarm(Context c) throws Exception {
        JSONObject plan = read(c);
        if (plan == null || !permitted(c) || !exact(c)) throw new IllegalStateException("Enable alarms first");
        if (plan.has("snoozed") || (plan.has("ringing") && alarmSession(c, plan.getJSONObject("ringing").getString("token")) != null))
            throw new IllegalStateException("An alarm is already ringing");
        beginRing(c, plan, new JSONArray(), true);
    }
}
