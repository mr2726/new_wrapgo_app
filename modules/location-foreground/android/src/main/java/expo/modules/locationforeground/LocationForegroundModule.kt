package expo.modules.locationforeground

import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LocationForegroundModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WrapGoLocationForeground")
    Events("onTrackingState", "onTrackingLocation")

    OnCreate {
      TrackingStore.listener = { name, data -> sendEvent(name, data) }
    }

    OnDestroy {
      TrackingStore.listener = null
    }

    Function("getStatus") {
      TrackingStore.snapshot()
    }

    Function("getPendingLocations") {
      TrackingStore.pending(appContext.reactContext!!)
    }

    Function("acknowledgeLocations") { id: Double ->
      TrackingStore.acknowledge(appContext.reactContext!!, id.toLong())
    }

    Function("clearLocations") {
      TrackingStore.clear(appContext.reactContext!!)
    }

    Function("startTracking") { interval: Double, title: String, body: String, stop: String ->
      val context = appContext.reactContext!!
      val intent = Intent(context, LocationForegroundService::class.java)
        .setAction(LocationForegroundService.ACTION_START)
        .putExtra(LocationForegroundService.EXTRA_INTERVAL, interval.toLong())
        .putExtra(LocationForegroundService.EXTRA_TITLE, title)
        .putExtra(LocationForegroundService.EXTRA_BODY, body)
        .putExtra(LocationForegroundService.EXTRA_STOP, stop)
      try {
        ContextCompat.startForegroundService(context, intent)
      } catch (error: SecurityException) {
        throw error
      } catch (error: Exception) {
        if (android.os.Build.VERSION.SDK_INT >= 31 &&
          error is android.app.ForegroundServiceStartNotAllowedException) {
          throw IllegalStateException("Android could not start location tracking in the background. Open WrapGo and try again.", error)
        }
        throw error
      }
    }

    Function("stopTracking") { manual: Boolean ->
      val context = appContext.reactContext!!
      context.startService(Intent(context, LocationForegroundService::class.java)
        .setAction(LocationForegroundService.ACTION_STOP)
        .putExtra(LocationForegroundService.EXTRA_MANUAL, manual))
    }

    Function("updateNotification") { title: String, body: String, stop: String ->
      val context = appContext.reactContext!!
      val intent = Intent(context, LocationForegroundService::class.java)
        .setAction(LocationForegroundService.ACTION_UPDATE)
        .putExtra(LocationForegroundService.EXTRA_TITLE, title)
        .putExtra(LocationForegroundService.EXTRA_BODY, body)
        .putExtra(LocationForegroundService.EXTRA_STOP, stop)
      context.startService(intent)
    }
  }
}
