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
    private static final String CHANNEL = "medication";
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
        return notices(c).areNotificationsEnabled()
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
                && (channel == null || channel.getImportance() > 0));
        result.put("exact", exact(c));
        result.put("count", plan == null ? 0 : plan.getJSONArray("rules").length());
        return result;
    }
    public static synchronized void bind(Context c, String owner) throws Exception {
        JSONObject plan = read(c);
        if (plan != null && !plan.getString("patientId").equals(owner))
            clear(c);
    }
    public static synchronized void clear(Context c) {
        alarms(c).cancel(alarm(c, ""));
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
            notices(c).createNotificationChannel(new NotificationChannel(
                CHANNEL, "Medication reminders", NotificationManager.IMPORTANCE_DEFAULT));
            if (notices(c).getNotificationChannel(CHANNEL).getImportance() == 0)
                throw new IllegalStateException("Notification channel disabled");
        }
        JSONObject previous = read(c);
        JSONObject delivered = previous != null
                && previous.getString("patientId").equals(incoming.getString("patientId"))
            ? previous.optJSONObject("delivered")
            : null;
        if (delivered == null)
            delivered = new JSONObject();
        JSONArray dismissals = incoming.getJSONArray("dismissals");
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
        if (previous != null
            && !previous.getString("patientId").equals(incoming.getString("patientId")))
            notices(c).cancelAll();
        write(c, incoming);
        arm(c, incoming, Instant.now());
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
        alarms(c).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, earliest.toEpochMilli(),
            alarm(c, plan.getString("generation")));
    }
    public static synchronized void restore(Context c) throws Exception {
        JSONObject plan = read(c);
        if (plan != null)
            arm(c, plan, Instant.now());
    }
    public static synchronized void dismiss(Context c, String owner, String schedule, String date)
        throws Exception {
        JSONObject plan = read(c);
        if (plan == null || !plan.getString("patientId").equals(owner))
            return;
        remember(plan.getJSONObject("delivered"), schedule, date);
        notices(c).cancel(tag(schedule, date), 0);
        write(c, plan);
        arm(c, plan, Instant.now());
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
        for (JSONObject notice : display) {
            Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(c, CHANNEL)
                : new Notification.Builder(c).setDefaults(Notification.DEFAULT_ALL);
            builder.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(plan.getString("title"))
                .setContentText(plan.getString("body"))
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_REMINDER)
                .setShowWhen(true)
                .setWhen(Instant.parse(notice.getString("at")).toEpochMilli());
            if (open != null)
                builder.setContentIntent(PendingIntent.getActivity(c, 4108, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            notices(c).notify(
                tag(notice.getString("id"), notice.getString("date")), 0, builder.build());
        }
    }
}
