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
  }
}
