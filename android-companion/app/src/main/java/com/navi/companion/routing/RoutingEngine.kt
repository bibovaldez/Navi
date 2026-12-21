package com.navi.companion.routing

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.URLEncoder
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Multi-modal routing engine (OSRM + OpenStreetMap Nominatim) with offline caching
 * and cross-track missed-turn detection.
 */
class RoutingEngine(private val context: Context) {

    private val client = OkHttpClient()
    private val cacheFile get() = File(context.filesDir, "navi_offline_route_cache.json")

    data class SearchResult(val label: String, val lat: Double, val lon: Double)

    data class RouteStep(
        val maneuverType: String,
        val modifier: String,
        val streetName: String,
        val distanceM: Double,
        val durationSec: Double,
        val roundaboutExit: Int
    )

    data class RoutePlan(
        val destination: String,
        val travelMode: String,
        val totalDistM: Double,
        val totalDurationSec: Double,
        val points: List<Pair<Double, Double>>,
        val steps: List<RouteStep>
    )

    suspend fun searchDestination(query: String): List<SearchResult> = withContext(Dispatchers.IO) {
        val encoded = URLEncoder.encode(query, "UTF-8")
        val req = Request.Builder()
            .url("https://nominatim.openstreetmap.org/search?format=json&limit=5&q=$encoded")
            .header("User-Agent", "NAVI-Band10-Companion/1.0")
            .build()
        client.newCall(req).execute().use { resp ->
            val body = resp.body?.string() ?: return@withContext emptyList()
            val arr = JSONArray(body)
            List(arr.length()) { i ->
                val obj = arr.getJSONObject(i)
                SearchResult(
                    label = obj.optString("display_name").substringBefore(","),
                    lat = obj.getDouble("lat"),
                    lon = obj.getDouble("lon")
                )
            }
        }
    }

    suspend fun calculateRoute(
        originLat: Double,
        originLon: Double,
        dest: SearchResult,
        travelMode: String
    ): RoutePlan? = withContext(Dispatchers.IO) {
        val profile = when (travelMode) {
            "walk" -> "foot"
            "bike" -> "bike"
            else -> "driving"
        }
        val url = "https://router.project-osrm.org/route/v1/$profile/" +
            "$originLon,$originLat;${dest.lon},${dest.lat}?overview=simplified&geometries=geojson&steps=true"
        val req = Request.Builder().url(url).header("User-Agent", "NAVI-Band10-Companion/1.0").build()
        try {
            client.newCall(req).execute().use { resp ->
                val raw = resp.body?.string() ?: return@withContext null
                cacheFile.writeText(raw)
                parseOsrmResponse(raw, dest.label, travelMode)
            }
        } catch (_: Exception) {
            // Offline fallback: load last cached route if available
            if (cacheFile.exists()) parseOsrmResponse(cacheFile.readText(), dest.label, travelMode) else null
        }
    }

    private fun parseOsrmResponse(raw: String, destination: String, travelMode: String): RoutePlan? {
        val root = JSONObject(raw)
        val routes = root.optJSONArray("routes") ?: return null
        if (routes.length() == 0) return null
        val route = routes.getJSONObject(0)
        val coords = route.getJSONObject("geometry").getJSONArray("coordinates")
        val pts = List(coords.length()) { i ->
            val c = coords.getJSONArray(i)
            Pair(c.getDouble(1), c.getDouble(0))
        }
        val stepsList = mutableListOf<RouteStep>()
        val legs = route.optJSONArray("legs")
        if (legs != null && legs.length() > 0) {
            val steps = legs.getJSONObject(0).optJSONArray("steps")
            if (steps != null) {
                for (i in 0 until steps.length()) {
                    val s = steps.getJSONObject(i)
                    val m = s.getJSONObject("maneuver")
                    stepsList.add(
                        RouteStep(
                            maneuverType = m.optString("type", "continue"),
                            modifier = m.optString("modifier", "straight"),
                            streetName = s.optString("name").ifBlank { destination },
                            distanceM = s.optDouble("distance", 0.0),
                            durationSec = s.optDouble("duration", 0.0),
                            roundaboutExit = m.optInt("exit", 0)
                        )
                    )
                }
            }
        }
        return RoutePlan(
            destination = destination,
            travelMode = travelMode,
            totalDistM = route.optDouble("distance", 0.0),
            totalDurationSec = route.optDouble("duration", 0.0),
            points = pts,
            steps = stepsList
        )
    }

    /**
     * Returns true when user drifts more than `thresholdMeters` (default 45m) off the active polyline.
     */
    fun isOffRoute(userLat: Double, userLon: Double, points: List<Pair<Double, Double>>, thresholdMeters: Double = 45.0): Boolean {
        if (points.size < 2) return false
        val mLon = 111320.0 * cos(Math.toRadians(userLat))
        var minDist = Double.MAX_VALUE
        for (i in 0 until points.size - 1) {
            val ax = (points[i].second - userLon) * mLon
            val ay = (points[i].first - userLat) * 111320.0
            val bx = (points[i + 1].second - userLon) * mLon
            val by = (points[i + 1].first - userLat) * 111320.0
            val dx = bx - ax
            val dy = by - ay
            val lenSq = dx * dx + dy * dy
            val t = if (lenSq > 1e-4) (-(ax * dx + ay * dy) / lenSq).coerceIn(0.0, 1.0) else 0.0
            val d = hypot(ax + t * dx, ay + t * dy)
            if (d < minDist) minDist = d
        }
        return minDist > thresholdMeters
    }

    fun haversineMeters(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2) * sin(dLat / 2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2) * sin(dLon / 2)
        return 6371000.0 * 2.0 * atan2(sqrt(a), sqrt(1.0 - a))
    }
}
