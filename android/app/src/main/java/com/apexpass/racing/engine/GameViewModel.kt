package com.apexpass.racing.engine

import android.app.Application
import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.lifecycle.AndroidViewModel
import com.apexpass.racing.audio.AudioSynthEngine
import com.apexpass.racing.core.AppScreen
import com.apexpass.racing.core.CameraMode
import com.apexpass.racing.core.CarId
import com.apexpass.racing.core.GameCatalog
import com.apexpass.racing.core.HudSnapshot
import com.apexpass.racing.core.PlayerPrefs
import com.apexpass.racing.core.PrefsStore
import com.apexpass.racing.core.QualityPreset
import com.apexpass.racing.core.RacerState
import com.apexpass.racing.core.RoomSnapshot
import com.apexpass.racing.core.RoomStatus
import com.apexpass.racing.core.TimeOfDay
import com.apexpass.racing.core.TouchInputState
import com.apexpass.racing.core.TrackId
import com.apexpass.racing.gl.ApexGlRenderer
import com.apexpass.racing.net.MultiplayerClient
import com.apexpass.racing.net.MultiplayerListener
import com.apexpass.racing.net.RaceTickRacer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlin.math.abs

class GameViewModel(application: Application) : AndroidViewModel(application), MultiplayerListener {
    private val prefsStore = PrefsStore(application)
    private var prefs: PlayerPrefs = prefsStore.load()
    private val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val vm = application.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
        vm?.defaultVibrator
    } else {
        @Suppress("DEPRECATION")
        application.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }

    val input = TouchInputState()
    val audio = AudioSynthEngine()
    val mpClient = MultiplayerClient(prefs.serverUrl, this)

    val sim = RaceSimulation(
        input = input,
        audio = audio,
        onHapticTick = ::triggerHaptic,
        onSendNetState = { p ->
            mpClient.sendRaceState(
                s = p.s,
                t = p.t,
                lap = p.lap,
                lateral = p.lateral,
                speedKmh = (abs(p.speedMs) * 3.6f).toInt(),
                heading = p.heading,
                pitch = p.pitch,
                steer = p.steerVisual,
                drifting = p.drifting,
                nitroActive = p.nitroActive,
                topSpeedKmh = p.topSpeedKmh,
                driftTimeSec = p.driftTimeSec,
            )
        },
        onSoloFinished = { results, newRecord, bestMs ->
            if (newRecord) {
                val updated = prefs.bestTimesMs.toMutableMap().apply { put(prefs.trackId, bestMs) }
                prefs = prefs.copy(bestTimesMs = updated)
                prefsStore.save(prefs)
            }
            _hud.update {
                it.copy(
                    screen = AppScreen.RESULTS,
                    finishedResults = results,
                    bestTimeMs = bestMs,
                    newRecord = newRecord,
                )
            }
        },
    )

    val renderer = ApexGlRenderer(sim) { fps -> emitHudFromSim(fps) }

    private val _hud = MutableStateFlow(
        HudSnapshot(
            screen = AppScreen.GARAGE,
            trackId = prefs.trackId,
            timeOfDay = prefs.timeOfDay,
            carId = prefs.carId,
            paintHex = prefs.paintHex,
            qualityPreset = prefs.qualityPreset,
            cameraMode = prefs.cameraMode,
            driverName = prefs.name,
            serverUrl = prefs.serverUrl,
            muted = prefs.muted,
            hapticsEnabled = prefs.hapticsEnabled,
            bestTimeMs = prefs.bestTimesMs[prefs.trackId],
        )
    )
    val hud: StateFlow<HudSnapshot> = _hud.asStateFlow()

    private var myId = ""
    private var currentRoom: RoomSnapshot? = null

    init {
        sim.applyPrefs(prefs)
        renderer.timeOfDay = prefs.timeOfDay
        renderer.quality = prefs.qualityPreset
        renderer.cameraMode = prefs.cameraMode
        audio.setMuted(prefs.muted)
        audio.start()
        mpClient.connect()
    }

    fun selectCar(carId: CarId) {
        val defaultPaint = GameCatalog.getCarSpec(carId).defaultPaint
        prefs = prefs.copy(carId = carId, paintHex = defaultPaint)
        saveAndSyncPrefs()
        if (currentRoom != null && currentRoom?.status == RoomStatus.LOBBY) {
            mpClient.updatePlayer(prefs.name, prefs.carId, prefs.paintHex)
        }
    }

    fun selectPaint(hex: String) {
        prefs = prefs.copy(paintHex = hex)
        saveAndSyncPrefs()
        if (currentRoom != null && currentRoom?.status == RoomStatus.LOBBY) {
            mpClient.updatePlayer(prefs.name, prefs.carId, prefs.paintHex)
        }
    }

    fun selectTrack(trackId: TrackId) {
        prefs = prefs.copy(trackId = trackId)
        saveAndSyncPrefs()
        renderer.requestTrackRebuild(trackId)
        if (currentRoom?.hostId == myId && currentRoom?.status == RoomStatus.LOBBY) {
            mpClient.updateConfig(trackId, prefs.timeOfDay)
        }
    }

    fun selectTimeOfDay(tod: TimeOfDay) {
        prefs = prefs.copy(timeOfDay = tod)
        renderer.timeOfDay = tod
        saveAndSyncPrefs()
        if (currentRoom?.hostId == myId && currentRoom?.status == RoomStatus.LOBBY) {
            mpClient.updateConfig(prefs.trackId, tod)
        }
    }

    fun selectQuality(preset: QualityPreset) {
        prefs = prefs.copy(qualityPreset = preset)
        renderer.requestQualityChange(preset)
        saveAndSyncPrefs()
    }

    fun updateDriverName(name: String) {
        val cleaned = name.take(18)
        prefs = prefs.copy(name = cleaned)
        prefsStore.save(prefs)
        _hud.update { it.copy(driverName = cleaned) }
    }

    fun updateServerUrl(url: String) {
        val cleaned = url.trim().ifEmpty { GameCatalog.DEFAULT_SERVER_URL }
        prefs = prefs.copy(serverUrl = cleaned)
        prefsStore.save(prefs)
        mpClient.updateServerUrl(cleaned)
        _hud.update { it.copy(serverUrl = cleaned, infoToast = "Reconnecting to server...") }
    }

    fun cycleCamera() {
        val next = prefs.cameraMode.next()
        prefs = prefs.copy(cameraMode = next)
        renderer.cameraMode = next
        saveAndSyncPrefs()
    }

    fun toggleMute() {
        val next = !prefs.muted
        prefs = prefs.copy(muted = next)
        audio.setMuted(next)
        saveAndSyncPrefs()
    }

    fun toggleHaptics() {
        val next = !prefs.hapticsEnabled
        prefs = prefs.copy(hapticsEnabled = next)
        saveAndSyncPrefs()
    }

    fun togglePause() {
        if (sim.screen == AppScreen.RACING && !sim.isMultiplayer) {
            sim.paused = !sim.paused
            _hud.update { it.copy(paused = sim.paused) }
        } else if (sim.screen == AppScreen.RACING) {
            _hud.update { it.copy(paused = !it.paused) }
        }
    }

    fun honkHorn() {
        audio.playHorn()
        triggerHaptic(1)
    }

    fun startSoloRace() {
        clearBanner()
        currentRoom = null
        sim.startSoloRace(prefs)
        renderer.requestTrackRebuild(prefs.trackId)
        _hud.update {
            it.copy(
                screen = AppScreen.RACING,
                isMultiplayer = false,
                paused = false,
                room = null,
                roomCode = null,
                newRecord = false,
                countdownSec = 3,
                errorMsg = null,
            )
        }
    }

    fun quickMatch() {
        clearBanner()
        mpClient.quickMatch(prefs.name.ifBlank { "Driver" }, prefs.carId, prefs.paintHex, prefs.trackId, prefs.timeOfDay)
    }

    fun createPrivateRoom() {
        clearBanner()
        mpClient.createRoom(prefs.name.ifBlank { "Driver" }, prefs.carId, prefs.paintHex, prefs.trackId, prefs.timeOfDay)
    }

    fun joinPrivateRoom(code: String) {
        val cleaned = code.trim().uppercase()
        if (cleaned.length < 4) {
            _hud.update { it.copy(errorMsg = "Enter a valid room code.") }
            return
        }
        clearBanner()
        mpClient.joinRoom(cleaned, prefs.name.ifBlank { "Driver" }, prefs.carId, prefs.paintHex)
    }

    fun startMultiplayerRace() {
        mpClient.startRace()
    }

    fun rematch() {
        if (sim.isMultiplayer && currentRoom != null) {
            mpClient.rematch()
        } else {
            startSoloRace()
        }
    }

    fun returnToGarage() {
        if (currentRoom != null) {
            mpClient.leaveRoom()
        }
        currentRoom = null
        sim.returnToGarage()
        _hud.update {
            it.copy(
                screen = AppScreen.GARAGE,
                isMultiplayer = false,
                paused = false,
                room = null,
                roomCode = null,
                errorMsg = null,
            )
        }
    }

    fun clearBanner() {
        _hud.update { it.copy(errorMsg = null, infoToast = null) }
    }

    private fun saveAndSyncPrefs() {
        sim.applyPrefs(prefs)
        prefsStore.save(prefs)
        _hud.update {
            it.copy(
                trackId = prefs.trackId,
                timeOfDay = prefs.timeOfDay,
                carId = prefs.carId,
                paintHex = prefs.paintHex,
                qualityPreset = prefs.qualityPreset,
                cameraMode = prefs.cameraMode,
                muted = prefs.muted,
                hapticsEnabled = prefs.hapticsEnabled,
                bestTimeMs = prefs.bestTimesMs[prefs.trackId],
            )
        }
    }

    private fun emitHudFromSim(fps: Int) {
        val p = sim.player
        val spec = GameCatalog.getCarSpec(p.carId)
        val kmh = (abs(p.speedMs) * 3.6f).toInt()
        val ratio = (kmh / spec.topSpeedKmh).coerceIn(0f, 1.3f)
        val gearNum = when {
            p.speedMs < -0.5f -> "R"
            kmh < 42 -> "1"
            kmh < 88 -> "2"
            kmh < 138 -> "3"
            kmh < 192 -> "4"
            kmh < 245 -> "5"
            else -> "6"
        }
        val rpm = if (p.speedMs < -0.5f) 0.45f else ((ratio * 5.4f) % 1f).coerceIn(0.18f, 0.98f)
        val progressPct = ((p.s / sim.totalLaps.coerceAtLeast(1)) * 100f).toInt().coerceIn(0, 100)

        _hud.update {
            it.copy(
                fps = fps,
                countdownSec = sim.countdownSec,
                raceElapsedMs = sim.raceElapsedMs,
                position = p.position,
                totalRacers = sim.cars.size.coerceAtLeast(1),
                lap = p.lap,
                totalLaps = sim.totalLaps,
                progressPct = progressPct,
                speedKmh = kmh,
                rpmPct = if (p.nitroActive) 0.98f else rpm,
                gear = gearNum,
                nitroPct = sim.nitroPct,
                nitroActive = p.nitroActive,
                drifting = p.drifting,
                wrongWay = sim.wrongWay,
                steerVisual = p.steerVisual,
                topSpeedKmh = p.topSpeedKmh,
                driftTimeSec = p.driftTimeSec,
                minimapDots = if (sim.screen == AppScreen.RACING) sim.getMinimapDots() else emptyList(),
            )
        }
    }

    private fun triggerHaptic(strength: Int) {
        if (!prefs.hapticsEnabled) return
        val v = vibrator ?: return
        try {
            val ms = if (strength >= 2) 65L else 22L
            val amp = if (strength >= 2) 190 else 95
            v.vibrate(VibrationEffect.createOneShot(ms, amp))
        } catch (_: Exception) {
        }
    }

    // --- MultiplayerListener callbacks ---

    override fun onConnectionChange(connected: Boolean) {
        _hud.update { it.copy(connected = connected) }
    }

    override fun onWelcome(id: String) {
        myId = id
        _hud.update { it.copy(myId = id) }
    }

    override fun onRoomSnapshot(room: RoomSnapshot) {
        currentRoom = room
        renderer.timeOfDay = room.timeOfDay
        if (room.trackId != sim.track.def.id) {
            renderer.requestTrackRebuild(room.trackId)
        }
        sim.syncMultiplayerRoom(room, myId)

        val nextScreen = when (room.status) {
            RoomStatus.LOBBY -> AppScreen.LOBBY
            RoomStatus.COUNTDOWN, RoomStatus.RACING -> AppScreen.RACING
            RoomStatus.FINISHED -> AppScreen.RESULTS
        }
        sim.screen = nextScreen
        if (room.status == RoomStatus.COUNTDOWN) {
            sim.countdownSec = room.countdownSec
        } else if (room.status == RoomStatus.RACING && sim.countdownSec > 0) {
            sim.countdownSec = 0
            audio.playCountdownBeep(true)
            triggerHaptic(2)
        }

        _hud.update {
            it.copy(
                screen = nextScreen,
                isMultiplayer = true,
                trackId = room.trackId,
                timeOfDay = room.timeOfDay,
                room = room,
                roomCode = room.code,
                countdownSec = sim.countdownSec,
                errorMsg = null,
            )
        }
    }

    override fun onCountdown(sec: Int) {
        if (sec != sim.countdownSec && sec in 1..3) {
            audio.playCountdownBeep(false)
            triggerHaptic(1)
        }
        sim.countdownSec = sec
        _hud.update { it.copy(countdownSec = sec) }
    }

    override fun onTick(raceElapsedMs: Long, racers: List<RaceTickRacer>) {
        sim.applyNetworkTick(raceElapsedMs, racers, myId)
    }

    override fun onRacerFinished(racerId: String, name: String, finishTimeMs: Long) {
        if (racerId == myId) {
            audio.playFinishFanfare()
            triggerHaptic(2)
            _hud.update { it.copy(infoToast = "Finished!") }
        }
    }

    override fun onRaceFinished(room: RoomSnapshot) {
        currentRoom = room
        sim.screen = AppScreen.RESULTS
        val myResult = room.racers.firstOrNull { it.id == myId }
        val prevBest = prefs.bestTimesMs[room.trackId]
        val myMs = myResult?.finishTimeMs
        val newRec = myMs != null && (prevBest == null || myMs < prevBest)
        val bestMs = if (newRec && myMs != null) {
            val map = prefs.bestTimesMs.toMutableMap().apply { put(room.trackId, myMs) }
            prefs = prefs.copy(bestTimesMs = map)
            prefsStore.save(prefs)
            myMs
        } else {
            prevBest
        }
        _hud.update {
            it.copy(
                screen = AppScreen.RESULTS,
                room = room,
                finishedResults = room.racers.sortedBy { r -> r.position },
                bestTimeMs = bestMs,
                newRecord = newRec,
            )
        }
    }

    override fun onRoomLeft() {
        currentRoom = null
        sim.returnToGarage()
        _hud.update {
            it.copy(screen = AppScreen.GARAGE, isMultiplayer = false, room = null, roomCode = null)
        }
    }

    override fun onError(message: String) {
        _hud.update { it.copy(errorMsg = message) }
    }

    override fun onCleared() {
        super.onCleared()
        mpClient.dispose()
        audio.release()
    }
}
