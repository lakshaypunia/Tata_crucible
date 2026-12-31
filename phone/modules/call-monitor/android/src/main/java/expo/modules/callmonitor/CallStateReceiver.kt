package expo.modules.callmonitor

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Notification
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.telephony.TelephonyManager
import org.json.JSONObject
import kotlin.concurrent.thread

/**
 * Android wakes this up whenever a call rings, is picked up or ends, even when the app is closed.
 * It only acts on numbers that belong to a lead.
 */
class CallStateReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
    val state = intent.getStringExtra(TelephonyManager.EXTRA_STATE) ?: return
    @Suppress("DEPRECATION")
    val given = CallStore.last10(intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER))
    val saved = CallStore.prefs(context)

    when (state) {
      TelephonyManager.EXTRA_STATE_RINGING -> {
        // Android sends this twice, once without the number.
        if (given.length < 10 || saved.getString("ringing", "") == given) return
        val names = CallStore.find(context, given) ?: return
        saved.edit().putString("ringing", given).putString("number", given).putLong("since", System.currentTimeMillis()).apply()
        notify(context, names, given, false)
        CallMonitorModule.tell("ringing", given, "in", 0)
        background { CallStore.post(context, "incoming", JSONObject().put("number", given)) }
      }

      TelephonyManager.EXTRA_STATE_OFFHOOK -> {
        if (saved.getString("ringing", "") != "") {
          CallMonitorModule.tell("answered", saved.getString("number", "") ?: "", "in", 0)
          return
        }
        if (given.length < 10 || saved.getString("number", "") == given) return
        if (CallStore.find(context, given) == null) {
          // A personal call. Forget any lead number that was waiting to be dialled.
          saved.edit().remove("number").apply()
          return
        }
        saved.edit().putString("number", given).putLong("since", System.currentTimeMillis()).apply()
        CallMonitorModule.tell("dialing", given, "out", 0)
      }

      TelephonyManager.EXTRA_STATE_IDLE -> {
        val number = saved.getString("number", "") ?: ""
        if (number == "") return
        val rang = saved.getString("ringing", "") != ""
        val since = saved.getLong("since", 0) - 15000
        saved.edit().remove("ringing").remove("number").apply()
        background {
          // The phone writes the call to its history a moment after it ends.
          var call: LoggedCall? = null
          for (attempt in 1..5) {
            Thread.sleep(600)
            call = CallStore.lastCall(context, number, since)
            if (call != null) break
          }
          // Nothing in the call history means the dial pad was closed without calling.
          if (call == null && !rang && CallStore.has(context, Manifest.permission.READ_CALL_LOG)) return@background
          val incoming = call?.incoming ?: rang
          val seconds = call?.duration ?: 0L
          val names = CallStore.find(context, number)
          if (incoming && seconds == 0L && names != null) notify(context, names, number, true) else clear(context)
          CallMonitorModule.tell("ended", number, if (incoming) "in" else "out", seconds)
          CallStore.post(context, "ended", JSONObject().put("number", number).put("dir", if (incoming) "in" else "out").put("duration", seconds))
        }
      }
    }
  }

  private fun background(work: () -> Unit) {
    val pending = goAsync()
    thread {
      try {
        work()
      } finally {
        pending.finish()
      }
    }
  }

  private fun manager(context: Context) = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun clear(context: Context) = manager(context).cancel(NOTE)

  private fun notify(context: Context, names: List<String>, number: String, missed: Boolean) {
    if (Build.VERSION.SDK_INT >= 33 && !CallStore.has(context, Manifest.permission.POST_NOTIFICATIONS)) return
    val notes = manager(context)
    if (Build.VERSION.SDK_INT >= 26) {
      notes.createNotificationChannel(NotificationChannel("lead_calls", "Calls from leads", NotificationManager.IMPORTANCE_HIGH))
    }
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val tap = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, "lead_calls") else Notification.Builder(context).setPriority(Notification.PRIORITY_HIGH)
    val more = if (names.size > 1) " and ${names.size - 1} more" else ""
    notes.notify(
      NOTE,
      builder
        .setSmallIcon(if (missed) android.R.drawable.sym_call_missed else android.R.drawable.sym_call_incoming)
        .setContentTitle((if (missed) "Missed: " else "") + (names.firstOrNull() ?: "Lead") + more)
        .setContentText("${number.take(5)} ${number.drop(5)}")
        .setContentIntent(tap)
        .setAutoCancel(true)
        .build()
    )
  }

  companion object {
    private const val NOTE = 7001
  }
}
