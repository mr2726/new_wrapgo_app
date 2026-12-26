package expo.modules.locationforeground

import android.Manifest
import android.app.ForegroundServiceStartNotAllowedException
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority

class LocationForegroundService : Service() {
  private lateinit var client: FusedLocationProviderClient
  private var subscribed = false
  private var promoted = false
  private var interval = DEFAULT_INTERVAL
  private var title = "WrapGo live location tracking"
  private var body = "Live location tracking is active while you use WrapGo."
  private var stopLabel = "Stop Tracking"

  private val callback = object : LocationCallback() {
    override fun onLocationResult(result: LocationResult) {
      result.locations.forEach { location -> TrackingStore.enqueue(this@LocationForegroundService, location) }
    }
  }

  override fun onCreate() {
    super.onCreate()
    client = LocationServices.getFusedLocationProviderClient(this)
    createChannel()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopTracking(stoppedByUser = intent.getBooleanExtra(EXTRA_MANUAL, true))
      return START_NOT_STICKY
    }
    if (intent == null || (intent.action != ACTION_START && intent.action != ACTION_UPDATE)) {
      stopTracking()
      return START_NOT_STICKY
    }
    if (intent.action == ACTION_UPDATE && !promoted) return START_NOT_STICKY
    if (intent.action == ACTION_START) {
      interval = intent.getLongExtra(EXTRA_INTERVAL, DEFAULT_INTERVAL).coerceIn(1000L, 3600000L)
    }
    title = intent.getStringExtra(EXTRA_TITLE) ?: title
    body = intent.getStringExtra(EXTRA_BODY) ?: body
    stopLabel = intent.getStringExtra(EXTRA_STOP) ?: stopLabel

    if (!hasLocationPermission()) {
      fail("Location permission was revoked. Grant location access and start tracking again.")
      return START_NOT_STICKY
    }
    if (promoted) {
      if (intent.action == ACTION_UPDATE) {
        getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, notification())
      } else if (!subscribed) subscribe()
      return START_NOT_STICKY
    }
    try {
      val type = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
      ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(), type)
      promoted = true
      TrackingStore.update(true)
      subscribe()
    } catch (error: SecurityException) {
      fail("Android denied foreground location access: ${error.message}")
    } catch (error: Exception) {
      if (Build.VERSION.SDK_INT >= 31 && error is ForegroundServiceStartNotAllowedException) {
        fail("Android could not start location tracking in the background. Open WrapGo and try again.")
      } else {
        throw error
      }
    }
    return START_NOT_STICKY
  }

  private fun subscribe() {
    if (subscribed) return
    if (!hasLocationPermission()) {
      fail("Location permission was revoked. Grant location access and start tracking again.")
      return
    }
    val request = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, interval)
      .setMinUpdateIntervalMillis(interval / 2)
      .setMinUpdateDistanceMeters(0f)
      .setWaitForAccurateLocation(false)
      .build()
    subscribed = true
    try {
      client.requestLocationUpdates(request, callback, Looper.getMainLooper())
        .addOnFailureListener { error ->
          if (subscribed) fail("Could not start live location updates: ${error.message}")
        }
    } catch (error: SecurityException) {
      fail("Location permission was revoked. Grant location access and start tracking again.")
    }
  }

  private fun hasLocationPermission(): Boolean =
    ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
      ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

  private fun createChannel() {
    if (Build.VERSION.SDK_INT < 26) return
    val manager = getSystemService(NotificationManager::class.java)
    val channel = NotificationChannel(CHANNEL_ID, "Live location tracking", NotificationManager.IMPORTANCE_LOW).apply {
      description = "Shows while WrapGo is tracking your location"
      enableVibration(false)
      setSound(null, null)
    }
    manager.createNotificationChannel(channel)
  }

  private fun notification(): Notification {
    val stop = Intent(this, LocationForegroundService::class.java).setAction(ACTION_STOP)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or
      (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
    val stopIntent = PendingIntent.getService(this, 1, stop, flags)
    val openIntent = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 2, it, flags)
    }
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_live_tracking)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setContentIntent(openIntent)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setOngoing(true)
      .setAutoCancel(false)
      .setOnlyAlertOnce(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setSilent(true)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .addAction(0, stopLabel, stopIntent)
      .build()
  }

  private fun fail(message: String) {
    Log.w(TAG, message)
    stopTracking(message)
  }

  private fun stopTracking(error: String? = null, stoppedByUser: Boolean = false) {
    if (subscribed) {
      subscribed = false
      client.removeLocationUpdates(callback)
    }
    if (promoted) {
      stopForeground(STOP_FOREGROUND_REMOVE)
      promoted = false
    }
    TrackingStore.update(false, error, stoppedByUser)
    stopSelf()
  }

  override fun onDestroy() {
    if (subscribed) {
      subscribed = false
      client.removeLocationUpdates(callback)
    }
    if (TrackingStore.running) TrackingStore.update(false)
    super.onDestroy()
  }

  companion object {
    const val ACTION_START = "expo.modules.locationforeground.START"
    const val ACTION_STOP = "expo.modules.locationforeground.STOP"
    const val ACTION_UPDATE = "expo.modules.locationforeground.UPDATE"
    const val EXTRA_INTERVAL = "interval"
    const val EXTRA_TITLE = "title"
    const val EXTRA_BODY = "body"
    const val EXTRA_STOP = "stop"
    const val EXTRA_MANUAL = "manual"
    const val NOTIFICATION_ID = 481757
    const val CHANNEL_ID = "wrapgo-live-location"
    const val DEFAULT_INTERVAL = 15000L
    private const val TAG = "WrapGoLocation"
  }
}
