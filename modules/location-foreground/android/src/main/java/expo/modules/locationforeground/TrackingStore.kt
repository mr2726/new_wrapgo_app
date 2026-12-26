package expo.modules.locationforeground

import android.content.Context
import android.location.Location
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

object TrackingStore {
  @Volatile var running = false
  @Volatile var error: String? = null
  @Volatile var stoppedByUser = false
  @Volatile var listener: ((String, Map<String, Any?>) -> Unit)? = null
  private const val MAX_POINTS = 10000

  @Synchronized fun snapshot(): Map<String, Any?> =
    mapOf("running" to running, "error" to error, "stoppedByUser" to stoppedByUser)

  @Synchronized fun update(running: Boolean, error: String? = null, stoppedByUser: Boolean = false) {
    this.running = running
    this.error = error
    this.stoppedByUser = stoppedByUser
    emit("onTrackingState", snapshot())
  }

  @Synchronized fun emit(name: String, data: Map<String, Any?>) {
    listener?.invoke(name, data)
  }

  @Synchronized fun enqueue(context: Context, location: Location): Map<String, Any?> {
    val prefs = context.getSharedPreferences("wrapgo-live-location", Context.MODE_PRIVATE)
    val queue = JSONArray(prefs.getString("queue", "[]"))
    val id = prefs.getLong("sequence", 0) + 1
    val point = JSONObject().apply {
      put("id", id)
      put("latitude", location.latitude)
      put("longitude", location.longitude)
      put("timestamp", location.time)
      if (location.hasAltitude()) put("altitude", location.altitude)
      if (location.hasAccuracy()) put("accuracy", location.accuracy)
      if (location.hasBearing()) put("heading", location.bearing)
      if (location.hasSpeed()) put("speed", location.speed)
      if (Build.VERSION.SDK_INT >= 31) put("mocked", location.isMock)
    }
    val retained = JSONArray()
    for (index in maxOf(0, queue.length() - MAX_POINTS + 1) until queue.length()) {
      retained.put(queue.get(index))
    }
    retained.put(point)
    prefs.edit().putLong("sequence", id).putString("queue", retained.toString()).commit()
    val payload = point.toMap()
    emit("onTrackingLocation", payload)
    return payload
  }

  @Synchronized fun pending(context: Context): List<Map<String, Any?>> {
    val prefs = context.getSharedPreferences("wrapgo-live-location", Context.MODE_PRIVATE)
    val queue = JSONArray(prefs.getString("queue", "[]"))
    return (0 until queue.length()).map { queue.getJSONObject(it).toMap() }
  }

  @Synchronized fun acknowledge(context: Context, id: Long) {
    val prefs = context.getSharedPreferences("wrapgo-live-location", Context.MODE_PRIVATE)
    val queue = JSONArray(prefs.getString("queue", "[]"))
    val remaining = JSONArray()
    for (index in 0 until queue.length()) {
      val point = queue.getJSONObject(index)
      if (point.getLong("id") > id) remaining.put(point)
    }
    prefs.edit().putString("queue", remaining.toString()).commit()
  }

  @Synchronized fun clear(context: Context) {
    context.getSharedPreferences("wrapgo-live-location", Context.MODE_PRIVATE)
      .edit().remove("queue").remove("sequence").commit()
  }

  private fun JSONObject.toMap(): Map<String, Any?> = keys().asSequence().associateWith { key ->
    when (val value = get(key)) {
      is Number -> if (key == "id" || key == "timestamp") value.toLong() else value.toDouble()
      else -> value
    }
  }
}
