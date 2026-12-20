package com.apexpass.racing.core

import android.graphics.Color
import kotlin.math.abs
import kotlin.math.floor

enum class TrackId(val wireId: String) {
    SUMMIT_PASS("summit-pass"),
    COL_DE_APEX("col-de-apex");

    companion object {
        fun fromWire(value: String?): TrackId =
            entries.firstOrNull { it.wireId == value } ?: SUMMIT_PASS
    }
}

enum class TimeOfDay(val wireId: String) {
    DAY("day"),
    SUNSET("sunset"),
    NIGHT("night");

    companion object {
        fun fromWire(value: String?): TimeOfDay =
            entries.firstOrNull { it.wireId == value } ?: SUNSET
    }
}

enum class CarId(val wireId: String) {
    VALKYRIE_GT("valkyrie-gt"),
    APEX_STRADALE("apex-stradale"),
    SUMMIT_V12("summit-v12"),
    KURO_RALLY("kuro-rally");

    companion object {
        fun fromWire(value: String?): CarId =
            entries.firstOrNull { it.wireId == value } ?: APEX_STRADALE
    }
}

enum class CameraMode(val wireId: String, val label: String) {
    CHASE("chase", "Chase"),
    COCKPIT("cockpit", "Cockpit"),
    HOOD("hood", "Hood");

    fun next(): CameraMode = entries[(ordinal + 1) % entries.size]

    companion object {
        fun fromWire(value: String?): CameraMode =
            entries.firstOrNull { it.wireId == value } ?: CHASE
    }
}

enum class QualityPreset(
    val wireId: String,
    val label: String,
    val subtitle: String,
    val renderScale: Float,
    val shadowMapSize: Int,
    val pcfShadows: Boolean,
    val enableNormalMaps: Boolean,
    val enableClearcoat: Boolean,
    val enableReflections: Boolean,
    val maxParticles: Int,
    val drawDistance: Float,
    val foliageStride: Int,
    val anisotropy: Float,
) {
    LOW(
        wireId = "low",
        label = "Low",
        subtitle = "Max FPS · Battery saver",
        renderScale = 0.72f,
        shadowMapSize = 0,
        pcfShadows = false,
        enableNormalMaps = false,
        enableClearcoat = false,
        enableReflections = false,
        maxParticles = 96,
        drawDistance = 680f,
        foliageStride = 4,
        anisotropy = 1f,
    ),
    MEDIUM(
        wireId = "medium",
        label = "Medium",
        subtitle = "Balanced mobile 60 FPS",
        renderScale = 0.85f,
        shadowMapSize = 1024,
        pcfShadows = false,
        enableNormalMaps = true,
        enableClearcoat = false,
        enableReflections = true,
        maxParticles = 180,
        drawDistance = 880f,
        foliageStride = 2,
        anisotropy = 2f,
    ),
    HIGH(
        wireId = "high",
        label = "High",
        subtitle = "Asphalt PBR · Soft shadows",
        renderScale = 1.0f,
        shadowMapSize = 1536,
        pcfShadows = true,
        enableNormalMaps = true,
        enableClearcoat = true,
        enableReflections = true,
        maxParticles = 300,
        drawDistance = 1150f,
        foliageStride = 1,
        anisotropy = 4f,
    ),
    ULTRA(
        wireId = "ultra",
        label = "Ultra",
        subtitle = "Full reflections · 2K shadows",
        renderScale = 1.0f,
        shadowMapSize = 2048,
        pcfShadows = true,
        enableNormalMaps = true,
        enableClearcoat = true,
        enableReflections = true,
        maxParticles = 440,
        drawDistance = 1400f,
        foliageStride = 1,
        anisotropy = 8f,
    );

    companion object {
        fun fromWire(value: String?): QualityPreset =
            entries.firstOrNull { it.wireId == value } ?: HIGH
    }
}

enum class AppScreen {
    GARAGE,
    LOBBY,
    RACING,
    RESULTS,
}

enum class RoomStatus(val wireId: String) {
    LOBBY("lobby"),
    COUNTDOWN("countdown"),
    RACING("racing"),
    FINISHED("finished");

    companion object {
        fun fromWire(value: String?): RoomStatus =
            entries.firstOrNull { it.wireId == value } ?: LOBBY
    }
}

enum class BodyStyle { COUPE, EXOTIC, HYPER, RALLY }

data class CarStats(
    val speed: Int,
    val accel: Int,
    val handling: Int,
    val nitro: Int,
)

data class CarSpec(
    val id: CarId,
    val name: String,
    val classLabel: String,
    val tagline: String,
    val topSpeedKmh: Float,
    val accel: Float,
    val handling: Float,
    val grip: Float,
    val driftCharge: Float,
    val nitroPower: Float,
    val stats: CarStats,
    val defaultPaint: String,
    val bodyStyle: BodyStyle,
)

data class PaintSwatch(
    val id: String,
    val name: String,
    val hex: String,
    val accentHex: String,
)

data class TimeOfDayPreset(
    val id: TimeOfDay,
    val name: String,
    val tagline: String,
    val skyTop: FloatArray,
    val skyHorizon: FloatArray,
    val fogColor: FloatArray,
    val fogDensity: Float,
    val hemiSky: FloatArray,
    val hemiGround: FloatArray,
    val hemiIntensity: Float,
    val sunColor: FloatArray,
    val sunIntensity: Float,
    val sunDir: FloatArray,
    val rimColor: FloatArray,
    val rimIntensity: Float,
    val exposure: Float,
    val headlightAlpha: Float,
    val lampGlow: Float,
    val showStars: Boolean,
    val swatchTopHex: String,
    val swatchBottomHex: String,
)

fun hexToRgb(hex: String): FloatArray {
    val parsed = try {
        Color.parseColor(hex)
    } catch (_: IllegalArgumentException) {
        Color.parseColor("#F59E0B")
    }
    return floatArrayOf(
        Color.red(parsed) / 255f,
        Color.green(parsed) / 255f,
        Color.blue(parsed) / 255f,
    )
}

fun hexToLinearRgb(hex: String): FloatArray {
    val srgb = hexToRgb(hex)
    return floatArrayOf(
        Math.pow(srgb[0].toDouble(), 2.2).toFloat(),
        Math.pow(srgb[1].toDouble(), 2.2).toFloat(),
        Math.pow(srgb[2].toDouble(), 2.2).toFloat(),
    )
}

object GameCatalog {
    const val DEFAULT_SERVER_URL = "wss://ais-pre-qp5lc6q2g53h22fppp36o3-207922927111.asia-east1.run.app/ws"

    val CAR_SPECS: List<CarSpec> = listOf(
        CarSpec(
            id = CarId.VALKYRIE_GT,
            name = "Valkyrie GT",
            classLabel = "GT Coupe",
            tagline = "Balanced grand tourer with crisp turn-in",
            topSpeedKmh = 282f,
            accel = 25.5f,
            handling = 1.0f,
            grip = 1.02f,
            driftCharge = 0.28f,
            nitroPower = 1.34f,
            stats = CarStats(84, 82, 88, 85),
            defaultPaint = "#D92638",
            bodyStyle = BodyStyle.COUPE,
        ),
        CarSpec(
            id = CarId.APEX_STRADALE,
            name = "Apex Stradale",
            classLabel = "Mid-Engine",
            tagline = "Razor hairpin agility & fast nitro fill",
            topSpeedKmh = 294f,
            accel = 27.5f,
            handling = 1.12f,
            grip = 1.06f,
            driftCharge = 0.34f,
            nitroPower = 1.36f,
            stats = CarStats(89, 90, 94, 91),
            defaultPaint = "#F59E0B",
            bodyStyle = BodyStyle.EXOTIC,
        ),
        CarSpec(
            id = CarId.SUMMIT_V12,
            name = "Summit V12",
            classLabel = "Hypercar",
            tagline = "Long-tail V12 built for peak straight speed",
            topSpeedKmh = 312f,
            accel = 28.5f,
            handling = 0.96f,
            grip = 0.98f,
            driftCharge = 0.25f,
            nitroPower = 1.40f,
            stats = CarStats(98, 93, 82, 95),
            defaultPaint = "#1D4ED8",
            bodyStyle = BodyStyle.HYPER,
        ),
        CarSpec(
            id = CarId.KURO_RALLY,
            name = "Kuro Rally RS",
            classLabel = "AWD Spec",
            tagline = "Unstoppable traction through tight switchbacks",
            topSpeedKmh = 274f,
            accel = 29.0f,
            handling = 1.16f,
            grip = 1.18f,
            driftCharge = 0.32f,
            nitroPower = 1.33f,
            stats = CarStats(80, 95, 96, 86),
            defaultPaint = "#0F766E",
            bodyStyle = BodyStyle.RALLY,
        ),
    )

    val PAINT_SWATCHES: List<PaintSwatch> = listOf(
        PaintSwatch("corsa-red", "Corsa Red", "#D92638", "#1A1F28"),
        PaintSwatch("solar-amber", "Solar Amber", "#F59E0B", "#151921"),
        PaintSwatch("cobalt-blue", "Cobalt Blue", "#1D4ED8", "#E2E8F0"),
        PaintSwatch("emerald-gt", "Emerald GT", "#0F766E", "#F59E0B"),
        PaintSwatch("pearl-white", "Pearl White", "#E8EDF2", "#DC2626"),
        PaintSwatch("obsidian", "Obsidian", "#1C222B", "#06B6D4"),
        PaintSwatch("titanium", "Titanium", "#64748B", "#F97316"),
    )

    val TIME_PRESETS: List<TimeOfDayPreset> = listOf(
        TimeOfDayPreset(
            id = TimeOfDay.DAY,
            name = "Day",
            tagline = "Crisp alpine sun",
            skyTop = hexToRgb("#2B67A8"),
            skyHorizon = hexToRgb("#C5DCF0"),
            fogColor = hexToRgb("#B7D0E6"),
            fogDensity = 0.0014f,
            hemiSky = hexToRgb("#C6E2FF"),
            hemiGround = hexToRgb("#545E66"),
            hemiIntensity = 0.92f,
            sunColor = hexToRgb("#FFF2D6"),
            sunIntensity = 2.35f,
            sunDir = floatArrayOf(160f, 210f, 120f),
            rimColor = hexToRgb("#8EBCF0"),
            rimIntensity = 0.65f,
            exposure = 1.05f,
            headlightAlpha = 0.08f,
            lampGlow = 0.35f,
            showStars = false,
            swatchTopHex = "#3B82F6",
            swatchBottomHex = "#DCEBF7",
        ),
        TimeOfDayPreset(
            id = TimeOfDay.SUNSET,
            name = "Sunset",
            tagline = "Golden mountain glow",
            skyTop = hexToRgb("#272B59"),
            skyHorizon = hexToRgb("#F28B52"),
            fogColor = hexToRgb("#CF7D5C"),
            fogDensity = 0.0018f,
            hemiSky = hexToRgb("#F7A477"),
            hemiGround = hexToRgb("#323447"),
            hemiIntensity = 0.85f,
            sunColor = hexToRgb("#FF964F"),
            sunIntensity = 2.45f,
            sunDir = floatArrayOf(-220f, 68f, -140f),
            rimColor = hexToRgb("#7B8CDE"),
            rimIntensity = 0.85f,
            exposure = 1.06f,
            headlightAlpha = 0.24f,
            lampGlow = 0.85f,
            showStars = false,
            swatchTopHex = "#312E81",
            swatchBottomHex = "#F97316",
        ),
        TimeOfDayPreset(
            id = TimeOfDay.NIGHT,
            name = "Night",
            tagline = "Headlights & glowing peaks",
            skyTop = hexToRgb("#070B14"),
            skyHorizon = hexToRgb("#162540"),
            fogColor = hexToRgb("#0E192D"),
            fogDensity = 0.0021f,
            hemiSky = hexToRgb("#3B588C"),
            hemiGround = hexToRgb("#111622"),
            hemiIntensity = 0.64f,
            sunColor = hexToRgb("#8AB4F8"),
            sunIntensity = 0.88f,
            sunDir = floatArrayOf(120f, 180f, -180f),
            rimColor = hexToRgb("#3B82F6"),
            rimIntensity = 0.56f,
            exposure = 1.18f,
            headlightAlpha = 0.44f,
            lampGlow = 1.25f,
            showStars = true,
            swatchTopHex = "#090E1C",
            swatchBottomHex = "#1E3A5F",
        ),
    )

    fun getCarSpec(id: CarId): CarSpec =
        CAR_SPECS.firstOrNull { it.id == id } ?: CAR_SPECS[0]

    fun getTimePreset(id: TimeOfDay): TimeOfDayPreset =
        TIME_PRESETS.firstOrNull { it.id == id } ?: TIME_PRESETS[1]
}

data class RacerState(
    val id: String,
    val name: String,
    val isAI: Boolean,
    val carId: CarId,
    val paintHex: String,
    val ready: Boolean = true,
    val s: Float = 0f,
    val lap: Int = 1,
    val t: Float = 0f,
    val lateral: Float = 0f,
    val speedKmh: Int = 0,
    val heading: Float = 0f,
    val pitch: Float = 0f,
    val steer: Float = 0f,
    val drifting: Boolean = false,
    val nitroActive: Boolean = false,
    val finished: Boolean = false,
    val finishTimeMs: Long? = null,
    val topSpeedKmh: Int = 0,
    val driftTimeSec: Float = 0f,
    val position: Int = 1,
    val connected: Boolean = true,
    val gridSlot: Int = 0,
)

data class RoomSnapshot(
    val code: String,
    val isPrivate: Boolean,
    val trackId: TrackId,
    val timeOfDay: TimeOfDay,
    val laps: Int,
    val status: RoomStatus,
    val hostId: String,
    val countdownSec: Int,
    val raceElapsedMs: Long,
    val racers: List<RacerState>,
)

data class PlayerPrefs(
    val name: String = "Driver",
    val carId: CarId = CarId.APEX_STRADALE,
    val paintHex: String = "#F59E0B",
    val trackId: TrackId = TrackId.SUMMIT_PASS,
    val timeOfDay: TimeOfDay = TimeOfDay.SUNSET,
    val qualityPreset: QualityPreset = QualityPreset.HIGH,
    val cameraMode: CameraMode = CameraMode.CHASE,
    val muted: Boolean = false,
    val hapticsEnabled: Boolean = true,
    val serverUrl: String = GameCatalog.DEFAULT_SERVER_URL,
    val bestTimesMs: Map<TrackId, Long> = emptyMap(),
)

data class TouchInputState(
    @Volatile var steer: Float = 0f,       // -1 (left) .. +1 (right)
    @Volatile var throttle: Boolean = false,
    @Volatile var brake: Boolean = false,
    @Volatile var drift: Boolean = false,
    @Volatile var nitro: Boolean = false,
)

data class MinimapCarDot(
    val x: Float,
    val z: Float,
    val isPlayer: Boolean,
    val colorHex: String,
)

data class HudSnapshot(
    val screen: AppScreen = AppScreen.GARAGE,
    val trackId: TrackId = TrackId.SUMMIT_PASS,
    val timeOfDay: TimeOfDay = TimeOfDay.SUNSET,
    val carId: CarId = CarId.APEX_STRADALE,
    val paintHex: String = "#F59E0B",
    val qualityPreset: QualityPreset = QualityPreset.HIGH,
    val cameraMode: CameraMode = CameraMode.CHASE,
    val driverName: String = "Driver",
    val serverUrl: String = GameCatalog.DEFAULT_SERVER_URL,
    val muted: Boolean = false,
    val hapticsEnabled: Boolean = true,
    val paused: Boolean = false,
    val isMultiplayer: Boolean = false,
    val connected: Boolean = false,
    val roomCode: String? = null,
    val room: RoomSnapshot? = null,
    val myId: String = "",
    val countdownSec: Int = 0,
    val raceElapsedMs: Long = 0L,
    val position: Int = 1,
    val totalRacers: Int = 6,
    val lap: Int = 1,
    val totalLaps: Int = 1,
    val progressPct: Int = 0,
    val speedKmh: Int = 0,
    val rpmPct: Float = 0f,
    val gear: String = "1",
    val nitroPct: Float = 0.4f,
    val nitroActive: Boolean = false,
    val drifting: Boolean = false,
    val wrongWay: Boolean = false,
    val steerVisual: Float = 0f,
    val topSpeedKmh: Int = 0,
    val driftTimeSec: Float = 0f,
    val bestTimeMs: Long? = null,
    val newRecord: Boolean = false,
    val finishedResults: List<RacerState> = emptyList(),
    val minimapDots: List<MinimapCarDot> = emptyList(),
    val errorMsg: String? = null,
    val infoToast: String? = null,
    val fps: Int = 60,
)

fun formatRaceTime(ms: Long?): String {
    if (ms == null || ms < 0L) return "--:--.--"
    val totalSec = ms / 1000.0
    val mins = floor(totalSec / 60.0).toInt()
    val secs = floor(totalSec % 60.0).toInt()
    val hundredths = ((ms % 1000L) / 10L).toInt()
    return "%d:%02d.%02d".format(mins, secs, hundredths)
}

fun formatTimeGap(deltaMs: Long): String {
    val sec = abs(deltaMs) / 1000.0
    return "+%.2fs".format(sec)
}

fun formatOrdinal(pos: Int): String = when (pos) {
    1 -> "1st"
    2 -> "2nd"
    3 -> "3rd"
    else -> "${pos}th"
}
