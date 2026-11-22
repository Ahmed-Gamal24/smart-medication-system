package dev.smart.medication.reminders;

import android.app.KeyguardManager;
import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import org.json.*;

/** Durable, account-scoped outbox. No credentials; sending uses the existing authenticated JS client. */
final class AlarmConfirmations {
    private AlarmConfirmations() {}
    private static AtomicFile file(Context c) {
        return new AtomicFile(new File(c.getNoBackupFilesDir(), "medication-alarm-confirmations.json"));
    }
    private static JSONArray read(Context c) throws Exception {
        AtomicFile f = file(c);
        if (!f.getBaseFile().exists() && !new File(f.getBaseFile() + ".bak").exists()) return new JSONArray();
        return new JSONArray(new String(f.readFully(), StandardCharsets.UTF_8));
    }
    private static void write(Context c, JSONArray entries) throws Exception {
        AtomicFile f = file(c);
        FileOutputStream stream = f.startWrite();
        try {
            stream.write(entries.toString().getBytes(StandardCharsets.UTF_8));
            f.finishWrite(stream);
        } catch (Exception failure) { f.failWrite(stream); throw failure; }
    }
    static synchronized void save(Context c, String owner, JSONArray selected) throws Exception {
        if (((KeyguardManager)c.getSystemService(Context.KEYGUARD_SERVICE)).isKeyguardLocked())
            throw new IllegalStateException("Unlock the phone before recording a dose");
        JSONArray all = read(c);
        int count = 0;
        Set<String> known = new HashSet<>();
        for (int i=0; i<all.length(); i++) {
            JSONObject item = all.getJSONObject(i);
            if (owner.equals(item.getString("patientId"))) {
                count++;
                known.add(item.getString("scheduleId") + ":" + item.getString("localDate"));
            }
        }
        Instant now = Instant.now();
        for (int i=0; i<selected.length(); i++) {
            JSONObject entry = selected.getJSONObject(i);
            String key = entry.getString("id") + ":" + entry.getString("date");
            if (!known.add(key)) continue;
            if (++count > 40 || all.length() >= 200)
                throw new IllegalStateException("Synchronize pending dose confirmations first");
            all.put(new JSONObject().put("patientId", owner).put("eventId", UUID.randomUUID().toString())
                .put("scheduleId", entry.getString("id")).put("localDate", entry.getString("date"))
                .put("scheduledAt", entry.getString("at")).put("takenAt", now.toString()));
        }
        // Persist the complete selection before stopping sound or reporting success.
        write(c, all);
    }
    static synchronized String pending(Context c, String owner) throws Exception {
        UUID.fromString(owner);
        JSONArray all = read(c), mine = new JSONArray();
        for (int i=0; i<all.length(); i++)
            if (owner.equals(all.getJSONObject(i).getString("patientId"))) mine.put(all.getJSONObject(i));
        return mine.toString();
    }
    static synchronized void acknowledge(Context c, String owner, String event) throws Exception {
        JSONArray all = read(c), keep = new JSONArray();
        for (int i=0; i<all.length(); i++) {
            JSONObject item = all.getJSONObject(i);
            if (!(owner.equals(item.getString("patientId")) && event.equals(item.getString("eventId")))) keep.put(item);
        }
        write(c, keep);
    }
}
