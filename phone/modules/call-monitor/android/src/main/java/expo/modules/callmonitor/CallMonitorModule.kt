package expo.modules.callmonitor

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

class CallMonitorModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("The app is not ready yet")

  override fun definition() = ModuleDefinition {
    Name("CallMonitor")

    Events("onCall")

    OnCreate {
      current = WeakReference(this@CallMonitorModule)
    }

    // Where to send call updates.
    Function("configure") { url: String, pair: String, desk: String ->
      CallStore.prefs(context).edit().putString("url", url).putString("pair", pair).putString("desk", desk).apply()
    }

    // The numbers to recognise: {"9812345678": [["lead id", "college name"]]}
    AsyncFunction("saveIndex") { json: String ->
      CallStore.saveIndex(context, json)
    }

    AsyncFunction("lastCall") { number: String, since: Double ->
      CallStore.lastCall(context, CallStore.last10(number), since.toLong())?.let {
        mapOf("number" to it.number, "incoming" to it.incoming, "duration" to it.duration.toDouble(), "at" to it.at.toDouble())
      }
    }

    // The app is about to dial this number, so watch for the end of that call.
    Function("expectCall") { number: String ->
      CallStore.prefs(context).edit().remove("ringing").putString("number", CallStore.last10(number)).putLong("since", System.currentTimeMillis()).apply()
    }

    // Starts the call straight away, without the dial pad.
    Function("callDirect") { number: String ->
      if (!CallStore.has(context, Manifest.permission.CALL_PHONE)) {
        throw CodedException("Allow phone calls for this app first")
      }
      val intent = Intent(Intent.ACTION_CALL, Uri.parse("tel:$number")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }
  }

  companion object {
    private var current: WeakReference<CallMonitorModule>? = null

    /** Tells the open app about a call, if it is running. */
    fun tell(stage: String, number: String, dir: String, duration: Long) {
      try {
        current?.get()?.sendEvent("onCall", mapOf("stage" to stage, "number" to number, "dir" to dir, "duration" to duration.toDouble()))
      } catch (e: Exception) {
        // The app is closed. The laptop still gets the update.
      }
    }
  }
}
