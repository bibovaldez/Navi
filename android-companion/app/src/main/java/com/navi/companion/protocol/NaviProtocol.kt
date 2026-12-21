package com.navi.companion.protocol

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

/**
 * NAVI Compact Wire Protocol v1 (Kotlin)
 * Byte-for-byte compatible with band-app/src/common/protocol.js
 */
object NaviProtocol {

    const val MANEUVER_STRAIGHT = 0
    const val MANEUVER_SLIGHT_LEFT = 1
    const val MANEUVER_LEFT = 2
    const val MANEUVER_SHARP_LEFT = 3
    const val MANEUVER_SLIGHT_RIGHT = 4
    const val MANEUVER_RIGHT = 5
    const val MANEUVER_SHARP_RIGHT = 6
    const val MANEUVER_UTURN_LEFT = 7
    const val MANEUVER_UTURN_RIGHT = 8
    const val MANEUVER_ROUNDABOUT_1 = 9
    const val MANEUVER_ARRIVE = 16

    data class NavState(
        val seq: Int,
        val ts: Long,
        val lat: Double,
        val lon: Double,
        val headingDeg: Float,
        val maneuver: Int,
        val nextManeuver: Int,
        val distToTurnM: Double,
        val remainingDistM: Double,
        val etaSec: Long,
        val progressPct: Int,
        val speedMps: Float,
        val currentStreet: String,
        val nextStreet: String,
        val roundaboutExit: Int = 0,
        val paused: Boolean = false,
        val gpsLost: Boolean = false,
        val rerouting: Boolean = false,
        val dayTheme: Boolean = false,
        val lowBattery: Boolean = false,
        val hapticCue: String? = null
    )

    fun computeAdaptiveIntervalMs(
        speedMps: Float,
        distToTurnM: Double,
        lowBattery: Boolean,
        gpsLost: Boolean
    ): Long {
        if (gpsLost) return 2000L
        val base = when {
            speedMps < 0.4f -> 2500L
            distToTurnM <= 60.0 -> 350L
            distToTurnM <= 200.0 -> 600L
            speedMps > 15f -> 800L
            else -> 1200L
        }
        return if (lowBattery) maxOf(1500L, base * 2L) else base
    }

    fun encodeCompactRoute(points: List<Pair<Double, Double>>): JSONArray {
        val arr = JSONArray()
        if (points.isEmpty()) return arr
        var prevLat = (points[0].first * 1e5).roundToInt()
        var prevLon = (points[0].second * 1e5).roundToInt()
        arr.put(prevLat)
        arr.put(prevLon)
        for (i in 1 until points.size) {
            val lat = (points[i].first * 1e5).roundToInt()
            val lon = (points[i].second * 1e5).roundToInt()
            arr.put(lat - prevLat)
            arr.put(lon - prevLon)
            prevLat = lat
            prevLon = lon
        }
        return arr
    }

    fun buildRouteInitJson(
        seq: Int,
        routeId: String,
        travelMode: String,
        imperialUnits: Boolean,
        destination: String,
        totalDistM: Double,
        routePoints: List<Pair<Double, Double>>
    ): String {
        val obj = JSONObject()
        obj.put("v", 1)
        obj.put("k", "init")
        obj.put("q", seq)
        obj.put("t", System.currentTimeMillis())
        obj.put("id", routeId)
        obj.put("tm", travelMode)
        obj.put("u", if (imperialUnits) 1 else 0)
        obj.put("dst", destination.take(28))
        obj.put("td", totalDistM.roundToInt())
        obj.put("r", encodeCompactRoute(routePoints))
        return obj.toString()
    }

    fun buildDeltaTickJson(cur: NavState, prev: NavState?): String {
        val obj = JSONObject()
        obj.put("v", 1)
        obj.put("k", "tick")
        obj.put("q", cur.seq)
        obj.put("t", cur.ts)
        obj.put("la", (cur.lat * 1e5).roundToInt())
        obj.put("lo", (cur.lon * 1e5).roundToInt())
        obj.put("hd", cur.headingDeg.roundToInt() % 360)
        obj.put("dm", cur.distToTurnM.roundToInt())
        obj.put("rd", cur.remainingDistM.roundToInt())
        obj.put("et", cur.etaSec)

        if (prev == null || prev.maneuver != cur.maneuver) obj.put("m", cur.maneuver)
        if (prev == null || prev.nextManeuver != cur.nextManeuver) obj.put("nm", cur.nextManeuver)
        if (prev == null || prev.nextStreet != cur.nextStreet) obj.put("ns", cur.nextStreet.take(26))
        if (prev == null || prev.currentStreet != cur.currentStreet) obj.put("cs", cur.currentStreet.take(26))
        if (prev == null || prev.roundaboutExit != cur.roundaboutExit) obj.put("ex", cur.roundaboutExit)
        if (prev == null || prev.progressPct != cur.progressPct) obj.put("pg", cur.progressPct.coerceIn(0, 100))
        if (prev == null || (prev.speedMps * 10).roundToInt() != (cur.speedMps * 10).roundToInt()) {
            obj.put("sp", (cur.speedMps * 10).roundToInt())
        }
        if (cur.hapticCue != null) obj.put("hp", cur.hapticCue)
        if (prev == null || prev.paused != cur.paused) obj.put("ps", if (cur.paused) 1 else 0)
        if (prev == null || prev.gpsLost != cur.gpsLost) obj.put("gl", if (cur.gpsLost) 1 else 0)
        if (prev == null || prev.rerouting != cur.rerouting) obj.put("rr", if (cur.rerouting) 1 else 0)
        if (prev == null || prev.dayTheme != cur.dayTheme) obj.put("th", if (cur.dayTheme) 1 else 0)
        if (prev == null || prev.lowBattery != cur.lowBattery) obj.put("lb", if (cur.lowBattery) 1 else 0)

        return obj.toString()
    }
}
