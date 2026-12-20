package com.apexpass.racing.core

import android.content.Context
import org.json.JSONObject

class PrefsStore(context: Context) {
    private val prefs = context.getSharedPreferences("apex_pass_prefs_v1", Context.MODE_PRIVATE)

    fun load(): PlayerPrefs {
        val bestTimes = HashMap<TrackId, Long>()
        val bestRaw = prefs.getString("best_times_json", null)
        if (!bestRaw.isNullOrBlank()) {
            try {
                val obj = JSONObject(bestRaw)
                for (track in TrackId.entries) {
                    if (obj.has(track.wireId)) {
                        val ms = obj.optLong(track.wireId, -1L)
                        if (ms > 0L) bestTimes[track] = ms
                    }
                }
            } catch (_: Exception) {
                // Ignore corrupted saved record JSON
            }
        }

        val savedPaint = prefs.getString("paint_hex", "#F59E0B") ?: "#F59E0B"
        val validPaint = if (Regex("^#[0-9a-fA-F]{6}$").matches(savedPaint)) savedPaint else "#F59E0B"
        val savedName = (prefs.getString("name", "Driver") ?: "Driver").trim().take(18).ifEmpty { "Driver" }
        val savedUrl = (prefs.getString("server_url", GameCatalog.DEFAULT_SERVER_URL)
            ?: GameCatalog.DEFAULT_SERVER_URL).trim().ifEmpty { GameCatalog.DEFAULT_SERVER_URL }

        return PlayerPrefs(
            name = savedName,
            carId = CarId.fromWire(prefs.getString("car_id", null)),
            paintHex = validPaint,
            trackId = TrackId.fromWire(prefs.getString("track_id", null)),
            timeOfDay = TimeOfDay.fromWire(prefs.getString("time_of_day", null)),
            qualityPreset = QualityPreset.fromWire(prefs.getString("quality_preset", null)),
            cameraMode = CameraMode.fromWire(prefs.getString("camera_mode", null)),
            muted = prefs.getBoolean("muted", false),
            hapticsEnabled = prefs.getBoolean("haptics", true),
            serverUrl = savedUrl,
            bestTimesMs = bestTimes,
        )
    }

    fun save(p: PlayerPrefs) {
        val bestObj = JSONObject()
        p.bestTimesMs.forEach { (trackId, ms) ->
            bestObj.put(trackId.wireId, ms)
        }
        prefs.edit()
            .putString("name", p.name.trim().take(18).ifEmpty { "Driver" })
            .putString("car_id", p.carId.wireId)
            .putString("paint_hex", p.paintHex)
            .putString("track_id", p.trackId.wireId)
            .putString("time_of_day", p.timeOfDay.wireId)
            .putString("quality_preset", p.qualityPreset.wireId)
            .putString("camera_mode", p.cameraMode.wireId)
            .putBoolean("muted", p.muted)
            .putBoolean("haptics", p.hapticsEnabled)
            .putString("server_url", p.serverUrl.trim().ifEmpty { GameCatalog.DEFAULT_SERVER_URL })
            .putString("best_times_json", bestObj.toString())
            .apply()
    }
}
