package dev.smart.medication.reminders;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Runs without a React/JS process. System restart/update events restore the next alarm. */
public final class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            if (ReminderEngine.ACTION.equals(intent.getAction()))
                ReminderEngine.fire(context, intent.getStringExtra("generation"));
            else
                ReminderEngine.restore(context);
        } catch (Exception failure) {
            // Never log the plan, patient identifiers, or notification content.
            android.util.Log.e("MedicationReminders", "Unable to restore medication reminders");
        }
    }
}
