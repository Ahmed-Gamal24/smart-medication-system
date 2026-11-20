package dev.smart.medication.reminders

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MedicationRemindersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MedicationReminders")
    AsyncFunction("replace") { json: String ->
      ReminderEngine.replace(requireNotNull(appContext.reactContext), json)
    }
    AsyncFunction("bind") { owner: String ->
      ReminderEngine.bind(requireNotNull(appContext.reactContext), owner)
    }
    AsyncFunction("clear") {
      ReminderEngine.clear(requireNotNull(appContext.reactContext))
    }
    AsyncFunction("dismiss") { owner: String, schedule: String, date: String ->
      ReminderEngine.dismiss(requireNotNull(appContext.reactContext), owner, schedule, date)
    }
    AsyncFunction("status") {
      ReminderEngine.status(requireNotNull(appContext.reactContext))
    }
    AsyncFunction("pendingConfirmations") { owner: String ->
      AlarmConfirmations.pending(requireNotNull(appContext.reactContext), owner)
    }
    AsyncFunction("acknowledgeConfirmation") { owner: String, event: String ->
      AlarmConfirmations.acknowledge(requireNotNull(appContext.reactContext), owner, event)
    }
    AsyncFunction("alarmSettings") {
      val context = requireNotNull(appContext.reactContext)
      val action = if (android.os.Build.VERSION.SDK_INT >= 34)
        android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT
      else android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS
      context.startActivity(android.content.Intent(action)
        .setData(if (android.os.Build.VERSION.SDK_INT >= 34) android.net.Uri.parse("package:" + context.packageName) else null)
        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, context.packageName)
        .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    AsyncFunction("testAlarm") {
      ReminderEngine.testAlarm(requireNotNull(appContext.reactContext))
    }
  }
}
