package expo.modules.callmonitor

import android.Manifest
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.CallLog
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** One finished call read from the phone's own call history. */
data class LoggedCall(val number: String, val incoming: Boolean, val duration: Long, val at: Long)

/** Saved connection details and the list of lead numbers. Any other number is ignored. */
object CallStore {
  fun prefs(context: Context): SharedPreferences = context.getSharedPreferences("call_monitor", Context.MODE_PRIVATE)

  fun last10(number: String?): String = (number ?: "").filter { it.isDigit() }.takeLast(10)

  private fun indexFile(context: Context) = File(context.filesDir, "lead_index.json")

  fun saveIndex(context: Context, json: String) {
    JSONObject(json)
    indexFile(context).writeText(json)
  }

  /** Names of the leads that use this number, or null when it is not a lead. */
  fun find(context: Context, number: String): List<String>? {
    if (number.length < 10) return null
    val file = indexFile(context)
    if (!file.exists()) return null
    return try {
      val rows: JSONArray = JSONObject(file.readText()).optJSONArray(number) ?: return null
      (0 until rows.length()).map { rows.getJSONArray(it).getString(1) }
    } catch (e: Exception) {
      null
    }
  }

  fun has(context: Context, permission: String): Boolean =
    context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

  fun lastCall(context: Context, number: String, since: Long): LoggedCall? {
    if (!has(context, Manifest.permission.READ_CALL_LOG)) return null
    val columns = arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.TYPE, CallLog.Calls.DURATION, CallLog.Calls.DATE)
    val cursor = context.contentResolver.query(
      CallLog.Calls.CONTENT_URI, columns, CallLog.Calls.DATE + " >= ?", arrayOf(since.toString()), CallLog.Calls.DATE + " DESC"
    ) ?: return null
    cursor.use {
      while (it.moveToNext()) {
        if (last10(it.getString(0)) == number) {
          val type = it.getInt(1)
          return LoggedCall(number, type != CallLog.Calls.OUTGOING_TYPE, it.getLong(2), it.getLong(3))
        }
      }
    }
    return null
  }

  /** Sends one small update to the dashboard. Returns false if the laptop cannot be reached. */
  fun post(context: Context, path: String, body: JSONObject): Boolean {
    val saved = prefs(context)
    val base = saved.getString("url", null) ?: return false
    return try {
      val connection = URL("$base/api/$path").openConnection() as HttpURLConnection
      connection.requestMethod = "POST"
      connection.connectTimeout = 3000
      connection.readTimeout = 3000
      connection.doOutput = true
      connection.setRequestProperty("content-type", "application/json")
      connection.setRequestProperty("x-pair", saved.getString("pair", "") ?: "")
      connection.setRequestProperty("x-desk", Uri.encode(saved.getString("desk", "") ?: ""))
      connection.outputStream.use { it.write(body.toString().toByteArray()) }
      val ok = connection.responseCode in 200..299
      connection.disconnect()
      ok
    } catch (e: Exception) {
      false
    }
  }
}
