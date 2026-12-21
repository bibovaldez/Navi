package com.navi.companion.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import com.navi.companion.protocol.NaviProtocol
import com.navi.companion.transport.BandTransport

/**
 * Foreground GPS Navigation Service — keeps navigation active while the phone screen is locked.
 */
class NavigationService : Service() {

    private lateinit var transport: BandTransport

    companion object {
        private const val FG_CHANNEL = "navi_fg_service"
        private const val FG_ID = 1001
    }

    override fun onCreate() {
        super.onCreate()
        transport = BandTransport(this)
        transport.connect()
        startForeground(FG_ID, buildForegroundNotification("NAVI Active · Connected to Band 10"))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun buildForegroundNotification(text: String): Notification {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(
                NotificationChannel(FG_CHANNEL, "NAVI Background Navigation", NotificationManager.IMPORTANCE_LOW)
            )
        }
        return NotificationCompat.Builder(this, FG_CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_compass)
            .setContentTitle("NAVI Navigation")
            .setContentText(text)
            .setOngoing(true)
            .build()
    }
}

/**
 * Optional Google Maps Notification Mirror:
 * Reads active Google Maps turn-by-turn notifications (when the user explicitly grants
 * Notification Listener permission) and encodes them into NAVI compact delta packets.
 */
class GoogleMapsNotificationMirror : NotificationListenerService() {

    private var seq = 0
    private var transport: BandTransport? = null

    override fun onCreate() {
        super.onCreate()
        transport = BandTransport(this).apply { connect() }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn?.packageName != "com.google.android.apps.maps") return
        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        if (title.isEmpty() && text.isEmpty()) return

        seq++
        val maneuver = inferManeuverFromText("$title $text")
        val state = NaviProtocol.NavState(
            seq = seq,
            ts = System.currentTimeMillis(),
            lat = 0.0,
            lon = 0.0,
            headingDeg = 0f,
            maneuver = maneuver,
            nextManeuver = NaviProtocol.MANEUVER_STRAIGHT,
            distToTurnM = parseDistanceMeters(title),
            remainingDistM = 0.0,
            etaSec = 0L,
            progressPct = 0,
            speedMps = 0f,
            currentStreet = "",
            nextStreet = text.ifEmpty { title }
        )
        val json = NaviProtocol.buildDeltaTickJson(state, null)
        transport?.sendDeltaPacket(json, title, text)
    }

    private fun inferManeuverFromText(s: String): Int {
        val lower = s.lowercase()
        return when {
            "u-turn" in lower -> NaviProtocol.MANEUVER_UTURN_LEFT
            "roundabout" in lower -> NaviProtocol.MANEUVER_ROUNDABOUT_1
            "sharp left" in lower -> NaviProtocol.MANEUVER_SHARP_LEFT
            "slight left" in lower -> NaviProtocol.MANEUVER_SLIGHT_LEFT
            "left" in lower -> NaviProtocol.MANEUVER_LEFT
            "sharp right" in lower -> NaviProtocol.MANEUVER_SHARP_RIGHT
            "slight right" in lower -> NaviProtocol.MANEUVER_SLIGHT_RIGHT
            "right" in lower -> NaviProtocol.MANEUVER_RIGHT
            "arrived" in lower || "destination" in lower -> NaviProtocol.MANEUVER_ARRIVE
            else -> NaviProtocol.MANEUVER_STRAIGHT
        }
    }

    private fun parseDistanceMeters(s: String): Double {
        val kmMatch = Regex("""(\d+(?:\.\d+)?)\s*km""", RegexOption.IGNORE_CASE).find(s)
        if (kmMatch != null) return kmMatch.groupValues[1].toDouble() * 1000.0
        val mMatch = Regex("""(\d+)\s*m\b""", RegexOption.IGNORE_CASE).find(s)
        if (mMatch != null) return mMatch.groupValues[1].toDouble()
        val miMatch = Regex("""(\d+(?:\.\d+)?)\s*mi""", RegexOption.IGNORE_CASE).find(s)
        if (miMatch != null) return miMatch.groupValues[1].toDouble() * 1609.344
        val ftMatch = Regex("""(\d+)\s*ft""", RegexOption.IGNORE_CASE).find(s)
        if (ftMatch != null) return ftMatch.groupValues[1].toDouble() * 0.3048
        return 0.0
    }
}
