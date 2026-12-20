package com.apexpass.racing.engine

import com.apexpass.racing.audio.AudioSynthEngine
import com.apexpass.racing.core.AppScreen
import com.apexpass.racing.core.BuiltTrackData
import com.apexpass.racing.core.CarId
import com.apexpass.racing.core.GameCatalog
import com.apexpass.racing.core.MinimapCarDot
import com.apexpass.racing.core.PlayerPrefs
import com.apexpass.racing.core.RacerState
import com.apexpass.racing.core.RoomSnapshot
import com.apexpass.racing.core.TouchInputState
import com.apexpass.racing.core.Tracks
import com.apexpass.racing.core.Vec3
import com.apexpass.racing.net.RaceTickRacer
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

class ActiveCarEntity(
    val id: String,
    val name: String,
    val isPlayer: Boolean,
    val isAI: Boolean,
    var carId: CarId,
    var paintHex: String,
    var x: Float = 0f,
    var y: Float = 0f,
    var z: Float = 0f,
    var heading: Float = 0f,
    var pitch: Float = 0f,
    var roll: Float = 0f,
    var steerVisual: Float = 0f,
    var wheelSpin: Float = 0f,
    var speedMs: Float = 0f,
    var t: Float = 0f,
    var s: Float = 0f,
    var lap: Int = 1,
    var lateral: Float = 0f,
    var drifting: Boolean = false,
    var nitroActive: Boolean = false,
    var braking: Boolean = false,
    var finished: Boolean = false,
    var finishTimeMs: Long? = null,
    var topSpeedKmh: Int = 0,
    var driftTimeSec: Float = 0f,
    var position: Int = 1,
    // AI tuning
    var aiSkill: Float = 0.88f,
    var aiLaneTarget: Float = 0f,
    var aiLaneTimer: Float = 1f,
    var aiNitroTimer: Float = 0f,
    // Network smoothing target
    var netTargetX: Float = 0f,
    var netTargetY: Float = 0f,
    var netTargetZ: Float = 0f,
    var netTargetHeading: Float = 0f,
    var netTargetPitch: Float = 0f,
)

class Particle(
    var active: Boolean = false,
    var x: Float = 0f,
    var y: Float = 0f,
    var z: Float = 0f,
    var vx: Float = 0f,
    var vy: Float = 0f,
    var vz: Float = 0f,
    var size: Float = 1f,
    var life: Float = 0f,
    var maxLife: Float = 1f,
    var r: Float = 1f,
    var g: Float = 1f,
    var b: Float = 1f,
    var a: Float = 1f,
)

/**
 * Pure simulation core driven at clamped dt from the GL thread.
 * Handles spline road physics, slope gravity, drift-charged nitro, collisions,
 * offline 5-AI grid, and smooth online rival interpolation.
 */
class RaceSimulation(
    private val input: TouchInputState,
    private val audio: AudioSynthEngine,
    private val onHapticTick: (strength: Int) -> Unit,
    private val onSendNetState: (ActiveCarEntity) -> Unit,
    private val onSoloFinished: (results: List<RacerState>, newRecord: Boolean, bestMs: Long) -> Unit,
) {
    private val aiNames = listOf("K. Takahashi", "M. Rossi", "S. Lindqvist", "A. Verma", "J. Morales", "L. Chen")
    private val aiPaints = listOf("#D92638", "#1D4ED8", "#0F766E", "#E8EDF2", "#F59E0B", "#64748B")

    @Volatile var screen: AppScreen = AppScreen.GARAGE
    @Volatile var paused: Boolean = false
    @Volatile var isMultiplayer: Boolean = false
    @Volatile var track: BuiltTrackData = Tracks.getBuiltTrack(com.apexpass.racing.core.TrackId.SUMMIT_PASS)
    @Volatile var totalLaps: Int = 1
    @Volatile var countdownSec: Int = 0
    @Volatile var raceElapsedMs: Long = 0L
    @Volatile var nitroPct: Float = 0.45f
    @Volatile var wrongWay: Boolean = false

    val cars: MutableList<ActiveCarEntity> = ArrayList(6)
    val player: ActiveCarEntity = ActiveCarEntity(
        id = "local",
        name = "Driver",
        isPlayer = true,
        isAI = false,
        carId = CarId.APEX_STRADALE,
        paintHex = "#F59E0B",
    )

    val particles: Array<Particle> = Array(440) { Particle() }
    private var particleCursor = 0
    private var countdownTimer = 0f
    private var lastBeepSec = 4
    private var netSendTimer = 0f
    private var bestTimeCacheMs: Long? = null
    private var finishSignaled = false
    private val rng = Random(42)

    init {
        cars.add(player)
        placeCarAtSlot(player, 0)
    }

    fun applyPrefs(prefs: PlayerPrefs) {
        player.carId = prefs.carId
        player.paintHex = prefs.paintHex
        bestTimeCacheMs = prefs.bestTimesMs[prefs.trackId]
        if (track.def.id != prefs.trackId) {
            track = Tracks.getBuiltTrack(prefs.trackId)
            totalLaps = track.def.defaultLaps
            if (screen == AppScreen.GARAGE) placeCarAtSlot(player, 0)
        }
    }

    fun startSoloRace(prefs: PlayerPrefs) {
        isMultiplayer = false
        paused = false
        finishSignaled = false
        track = Tracks.getBuiltTrack(prefs.trackId)
        totalLaps = track.def.defaultLaps
        bestTimeCacheMs = prefs.bestTimesMs[prefs.trackId]
        player.carId = prefs.carId
        player.paintHex = prefs.paintHex

        cars.clear()
        resetCarMetrics(player)
        placeCarAtSlot(player, 0)
        cars.add(player)

        for (i in 0 until 5) {
            val spec = GameCatalog.CAR_SPECS[i % GameCatalog.CAR_SPECS.size]
            val ai = ActiveCarEntity(
                id = "ai-solo-$i",
                name = aiNames[i],
                isPlayer = false,
                isAI = true,
                carId = spec.id,
                paintHex = aiPaints[i],
                aiSkill = 0.80f + (i % 4) * 0.048f,
                aiLaneTimer = 1.2f + rng.nextFloat() * 2f,
            )
            placeCarAtSlot(ai, i + 1)
            cars.add(ai)
        }

        nitroPct = 0.45f
        wrongWay = false
        raceElapsedMs = 0L
        countdownSec = 3
        countdownTimer = 3.0f
        lastBeepSec = 4
        clearParticles()
        screen = AppScreen.RACING
    }

    fun syncMultiplayerRoom(room: RoomSnapshot, myId: String) {
        isMultiplayer = true
        track = Tracks.getBuiltTrack(room.trackId)
        totalLaps = room.laps
        val existingById = cars.associateBy { it.id }
        val nextCars = ArrayList<ActiveCarEntity>(room.racers.size)

        for (r in room.racers) {
            if (r.id == myId) {
                if (room.status == com.apexpass.racing.core.RoomStatus.COUNTDOWN) {
                    resetCarMetrics(player)
                    placeCarAtSlot(player, r.gridSlot)
                    nitroPct = 0.45f
                    wrongWay = false
                }
                player.position = r.position
                player.carId = r.carId
                player.paintHex = r.paintHex
                nextCars.add(player)
            } else {
                val ent = existingById[r.id] ?: ActiveCarEntity(
                    id = r.id,
                    name = r.name,
                    isPlayer = false,
                    isAI = r.isAI,
                    carId = r.carId,
                    paintHex = r.paintHex,
                )
                ent.carId = r.carId
                ent.paintHex = r.paintHex
                ent.position = r.position
                ent.finished = r.finished
                ent.finishTimeMs = r.finishTimeMs
                if (room.status == com.apexpass.racing.core.RoomStatus.COUNTDOWN) {
                    resetCarMetrics(ent)
                    placeCarAtSlot(ent, r.gridSlot)
                }
                nextCars.add(ent)
            }
        }
        cars.clear()
        cars.addAll(nextCars)
    }

    fun applyNetworkTick(elapsedMs: Long, tickRacers: List<RaceTickRacer>, myId: String) {
        raceElapsedMs = elapsedMs
        for (tr in tickRacers) {
            if (tr.id == myId) {
                player.position = tr.position
                continue
            }
            val ent = cars.firstOrNull { it.id == tr.id } ?: continue
            val sp = Tracks.sampleTrackAt(track, tr.t)
            ent.netTargetX = sp.pos.x + sp.right.x * tr.lateral
            ent.netTargetY = sp.pos.y
            ent.netTargetZ = sp.pos.z + sp.right.z * tr.lateral
            ent.netTargetHeading = tr.heading
            ent.netTargetPitch = tr.pitch
            ent.t = tr.t
            ent.s = tr.s
            ent.lap = tr.lap
            ent.lateral = tr.lateral
            ent.speedMs = tr.speedKmh / 3.6f
            ent.steerVisual = tr.steer
            ent.drifting = tr.drifting
            ent.nitroActive = tr.nitroActive
            ent.position = tr.position
            ent.finished = tr.finished
            ent.finishTimeMs = tr.finishTimeMs
            ent.topSpeedKmh = tr.topSpeedKmh
            ent.driftTimeSec = tr.driftTimeSec
        }
    }

    fun returnToGarage() {
        isMultiplayer = false
        paused = false
        screen = AppScreen.GARAGE
        audio.updateContinuous(false, 0f, false, false)
        cars.clear()
        resetCarMetrics(player)
        placeCarAtSlot(player, 0)
        cars.add(player)
        clearParticles()
    }

    fun step(dtRaw: Float, maxParticles: Int) {
        val dt = dtRaw.coerceIn(0.001f, 0.05f)
        if (screen != AppScreen.RACING || paused) {
            audio.updateContinuous(false, 0f, false, false)
            return
        }

        if (!isMultiplayer && countdownTimer > 0f) {
            countdownTimer -= dt
            val sec = kotlin.math.ceil(countdownTimer).toInt().coerceIn(0, 3)
            if (sec != lastBeepSec && sec in 1..3) {
                lastBeepSec = sec
                audio.playCountdownBeep(false)
                onHapticTick(1)
            }
            countdownSec = sec
            if (countdownTimer <= 0f) {
                countdownSec = 0
                audio.playCountdownBeep(true)
                onHapticTick(2)
            }
        }

        if (countdownSec > 0) {
            // Engine idle rev during countdown
            val rev = if (input.throttle) 0.45f else 0.08f
            audio.updateContinuous(true, rev, false, false)
            stepParticles(dt)
            return
        }

        if (!isMultiplayer) {
            raceElapsedMs += (dt * 1000f).toLong()
            stepLocalAI(dt)
        } else {
            // Smooth interpolation for remote players & server AI
            for (c in cars) {
                if (c.isPlayer) continue
                val k = (dt * 11f).coerceAtMost(1f)
                c.x += (c.netTargetX - c.x) * k
                c.y += (c.netTargetY - c.y) * k
                c.z += (c.netTargetZ - c.z) * k
                c.heading = lerpAngle(c.heading, c.netTargetHeading, k)
                c.pitch += (c.netTargetPitch - c.pitch) * k
                c.wheelSpin += c.speedMs * dt * 2.8f
                if (c.drifting) emitSmoke(c, maxParticles)
            }
        }

        stepPlayerPhysics(dt, maxParticles)
        resolveCarCollisions()
        recomputePositions()
        stepParticles(dt)

        if (isMultiplayer) {
            netSendTimer += dt
            if (netSendTimer >= 0.055f) {
                netSendTimer = 0f
                onSendNetState(player)
            }
        } else if (player.finished && !finishSignaled) {
            finishSignaled = true
            audio.playFinishFanfare()
            onHapticTick(2)
            val prevBest = bestTimeCacheMs
            val myMs = player.finishTimeMs ?: raceElapsedMs
            val newRecord = prevBest == null || myMs < prevBest
            val bestMs = if (newRecord) myMs else prevBest!!
            val results = cars.sortedWith(
                compareBy<ActiveCarEntity>({ !it.finished }, { it.finishTimeMs ?: Long.MAX_VALUE }, { -it.s })
            ).mapIndexed { idx, c ->
                RacerState(
                    id = c.id,
                    name = c.name,
                    isAI = c.isAI,
                    carId = c.carId,
                    paintHex = c.paintHex,
                    s = c.s,
                    lap = c.lap,
                    t = c.t,
                    lateral = c.lateral,
                    speedKmh = (c.speedMs * 3.6f).toInt(),
                    heading = c.heading,
                    pitch = c.pitch,
                    steer = c.steerVisual,
                    drifting = c.drifting,
                    nitroActive = c.nitroActive,
                    finished = true,
                    finishTimeMs = c.finishTimeMs ?: (raceElapsedMs + ((totalLaps - c.s).coerceAtLeast(0.01f) * 32000f).toLong()),
                    topSpeedKmh = c.topSpeedKmh,
                    driftTimeSec = c.driftTimeSec,
                    position = idx + 1,
                )
            }
            screen = AppScreen.RESULTS
            audio.updateContinuous(false, 0f, false, false)
            onSoloFinished(results, newRecord, bestMs)
        }
    }

    private fun stepPlayerPhysics(dt: Float, maxParticles: Int) {
        val spec = GameCatalog.getCarSpec(player.carId)
        val wantThrottle = input.throttle
        val wantBrake = input.brake
        val wantDrift = input.drift
        val minNitro = if (player.nitroActive) 0.005f else 0.05f
        val wasNitroActive = player.nitroActive
        val wantNitro = input.nitro && nitroPct >= minNitro && !wantBrake

        if (wantNitro) {
            if (!wasNitroActive) onHapticTick(1)
            nitroPct = (nitroPct - dt * 0.24f).coerceAtLeast(0f)
            player.nitroActive = true
        } else {
            player.nitroActive = false
            // Gentle passive regen so Nitro stays engaging
            nitroPct = (nitroPct + dt * 0.032f).coerceAtMost(1f)
        }

        val maxMs = (spec.topSpeedKmh / 3.6f) * if (player.nitroActive) spec.nitroPower else 1f
        val slopeGravity = -sin(player.pitch) * 14f

        if (player.nitroActive && !wasNitroActive && player.speedMs < maxMs * 0.92f) {
            player.speedMs += 3.8f
        }
        if (wantThrottle || player.nitroActive) {
            val accel = spec.accel * (if (player.nitroActive) 2.15f else 1f) + slopeGravity
            player.speedMs += accel * dt
        } else if (wantBrake) {
            if (player.speedMs > 1f) {
                player.speedMs -= 38f * dt
            } else {
                player.speedMs -= 18f * dt
            }
        } else {
            player.speedMs += (slopeGravity - player.speedMs * 0.42f) * dt
        }

        val steerInput = input.steer.coerceIn(-1f, 1f)
        player.steerVisual += (steerInput - player.steerVisual) * (dt * 12f).coerceAtMost(1f)

        val isDrifting = wantDrift && abs(steerInput) > 0.16f && player.speedMs > 18f
        player.drifting = isDrifting
        player.braking = wantBrake && player.speedMs > 0.5f

        if (isDrifting) {
            player.driftTimeSec += dt
            nitroPct = (nitroPct + dt * spec.driftCharge).coerceAtMost(1f)
            player.speedMs *= (1f - dt * 0.08f)
            emitSmoke(player, maxParticles)
        }

        player.speedMs = player.speedMs.coerceIn(-18f, maxMs)
        val turnAuthority = (abs(player.speedMs) / 20f).coerceIn(0f, 1f) * if (player.speedMs >= -0.2f) 1f else -1f
        val turnRate = 1.65f * spec.handling * (if (isDrifting) 1.48f else 1.0f)
        player.heading -= steerInput * turnRate * turnAuthority * dt

        val forwardX = sin(player.heading)
        val forwardZ = cos(player.heading)
        player.x += forwardX * player.speedMs * dt
        player.z += forwardZ * player.speedMs * dt

        // Project onto spline road & enforce guardrail bounds
        val prevT = player.t
        val proj = Tracks.projectOntoTrack(track, player.x, player.z, prevT, 30)
        val limit = track.def.halfWidth - 1.35f
        if (abs(proj.lateral) > limit) {
            val clampedLat = proj.lateral.coerceIn(-limit, limit)
            player.x = proj.sample.pos.x + proj.sample.right.x * clampedLat
            player.z = proj.sample.pos.z + proj.sample.right.z * clampedLat
            val bounceSign = if (proj.lateral > 0f) -1f else 1f
            val tangentHeading = atan2(proj.sample.tangent.x, proj.sample.tangent.z)
            player.heading = lerpAngle(player.heading, tangentHeading + bounceSign * 0.08f, 0.35f)
            if (player.speedMs > 12f) {
                player.speedMs *= 0.88f
                audio.playBump()
                onHapticTick(1)
                emitSparks(player.x, player.y + 0.6f, player.z, maxParticles)
            }
            player.lateral = clampedLat
        } else {
            player.lateral = proj.lateral
        }

        player.y = proj.sample.pos.y
        player.pitch += (proj.sample.pitch - player.pitch) * (dt * 12f).coerceAtMost(1f)
        val targetRoll = (-steerInput * 0.095f * (player.speedMs / 65f).coerceIn(0f, 1.3f))
        player.roll += (targetRoll - player.roll) * (dt * 9f).coerceAtMost(1f)
        player.wheelSpin += player.speedMs * dt * 2.8f

        // Update normalized lap & progress
        val nextT = proj.t
        var dtSpline = nextT - prevT
        if (track.def.isLoop) {
            if (dtSpline < -0.5f) {
                dtSpline += 1f
                if (player.s > 0.5f) player.lap = min(totalLaps, player.lap + 1)
            } else if (dtSpline > 0.5f) {
                dtSpline -= 1f
            }
        }
        player.t = nextT
        player.s = if (track.def.isLoop) {
            (player.lap - 1) + nextT
        } else {
            nextT
        }

        val dotForward = forwardX * proj.sample.tangent.x + forwardZ * proj.sample.tangent.z
        wrongWay = dotForward < -0.35f && player.speedMs > 4f

        val kmh = (abs(player.speedMs) * 3.6f).toInt()
        if (kmh > player.topSpeedKmh) player.topSpeedKmh = kmh

        if (player.s >= totalLaps && !player.finished) {
            player.finished = true
            player.finishTimeMs = raceElapsedMs
        }

        if (player.nitroActive) emitNitroFlameSpark(player, maxParticles)
        audio.updateContinuous(true, (abs(player.speedMs) / (spec.topSpeedKmh / 3.6f)), isDrifting, player.nitroActive)
    }

    private fun stepLocalAI(dt: Float) {
        val half = track.def.halfWidth - 2.2f
        for (ai in cars) {
            if (!ai.isAI || ai.finished) continue
            val spec = GameCatalog.getCarSpec(ai.carId)
            val sp = Tracks.sampleTrackAt(track, ai.t)
            val ahead = Tracks.sampleTrackAt(track, ai.t + 0.032f)
            val turnSeverity = max(abs(sp.curvature), abs(ahead.curvature))

            val rubber = (1f + (player.s - ai.s) * 0.28f).coerceIn(0.90f, 1.09f)
            val baseMax = (spec.topSpeedKmh / 3.6f) * ai.aiSkill * rubber
            val cornerLimit = max(22f, baseMax * (1f - min(0.46f, turnSeverity * 22f)))

            if (turnSeverity < 0.008f && ai.speedMs > baseMax * 0.65f && rng.nextFloat() < 0.02f && ai.aiNitroTimer <= 0f) {
                ai.aiNitroTimer = 1.5f + rng.nextFloat() * 1.4f
            }
            if (ai.aiNitroTimer > 0f) ai.aiNitroTimer = (ai.aiNitroTimer - dt).coerceAtLeast(0f)
            ai.nitroActive = ai.aiNitroTimer > 0f
            ai.drifting = turnSeverity > 0.011f && ai.speedMs > 28f

            val targetMs = min(baseMax * if (ai.nitroActive) 1.18f else 1f, cornerLimit)
            val rate = if (targetMs > ai.speedMs) spec.accel * 0.72f else 26f
            val delta = targetMs - ai.speedMs
            ai.speedMs += kotlin.math.sign(delta) * min(abs(delta), rate * dt)

            ai.aiLaneTimer -= dt
            if (ai.aiLaneTimer <= 0f) {
                ai.aiLaneTimer = 1.8f + rng.nextFloat() * 2.2f
                val apex = if (ahead.curvature > 0.004f) -2.8f else if (ahead.curvature < -0.004f) 2.8f else 0f
                ai.aiLaneTarget = (apex + (rng.nextFloat() - 0.5f) * 4.5f).coerceIn(-half, half)
            }
            ai.lateral += (ai.aiLaneTarget - ai.lateral) * min(1f, dt * 1.8f)

            val ds = (ai.speedMs * dt) / track.totalLength
            ai.s += ds
            if (track.def.isLoop) {
                ai.t = (ai.t + ds) % 1f
                ai.lap = min(totalLaps, floor(ai.s).toInt() + 1)
            } else {
                ai.t = min(1f, ai.s)
                ai.lap = 1
            }

            val updated = Tracks.sampleTrackAt(track, ai.t)
            ai.x = updated.pos.x + updated.right.x * ai.lateral
            ai.y = updated.pos.y
            ai.z = updated.pos.z + updated.right.z * ai.lateral
            ai.heading = atan2(updated.tangent.x, updated.tangent.z)
            ai.pitch = updated.pitch
            ai.steerVisual = (ahead.curvature * 55f).coerceIn(-1f, 1f)
            ai.wheelSpin += ai.speedMs * dt * 2.8f
            val kmh = (ai.speedMs * 3.6f).toInt()
            if (kmh > ai.topSpeedKmh) ai.topSpeedKmh = kmh

            if (ai.s >= totalLaps && !ai.finished) {
                ai.finished = true
                ai.finishTimeMs = raceElapsedMs
            }
        }
    }

    private fun resolveCarCollisions() {
        for (i in cars.indices) {
            val a = cars[i]
            for (j in i + 1 until cars.size) {
                val b = cars[j]
                val dx = b.x - a.x
                val dz = b.z - a.z
                val dist = hypot(dx, dz)
                val minDist = 2.6f
                if (dist > 0.001f && dist < minDist) {
                    val push = (minDist - dist) * 0.5f
                    val nx = dx / dist
                    val nz = dz / dist
                    if (a.isPlayer) {
                        a.x -= nx * push
                        a.z -= nz * push
                        a.speedMs *= 0.94f
                        audio.playBump()
                        onHapticTick(1)
                    }
                    if (b.isPlayer) {
                        b.x += nx * push
                        b.z += nz * push
                        b.speedMs *= 0.94f
                    }
                }
            }
        }
    }

    private fun recomputePositions() {
        val sorted = cars.sortedWith(
            compareBy<ActiveCarEntity>({ !it.finished }, { it.finishTimeMs ?: Long.MAX_VALUE }, { -it.s })
        )
        sorted.forEachIndexed { idx, c -> c.position = idx + 1 }
    }

    fun getMinimapDots(): List<MinimapCarDot> = cars.map {
        MinimapCarDot(it.x, it.z, it.isPlayer, it.paintHex)
    }

    fun getCameraPose(): Pair<Vec3, Vec3> = Vec3(player.x, player.y, player.z) to Vec3(
        sin(player.heading), sin(player.pitch), cos(player.heading)
    )

    private fun placeCarAtSlot(car: ActiveCarEntity, slot: Int) {
        val row = slot / 2
        val side = if (slot % 2 == 0) -1f else 1f
        val lateral = side * 4.2f
        val backMeters = row * 7.5f + 2.5f
        val rawT = if (track.def.isLoop) {
            ((1f - backMeters / track.totalLength) % 1f + 1f) % 1f
        } else {
            max(0.004f, 0.015f - backMeters / track.totalLength)
        }
        val sp = Tracks.sampleTrackAt(track, rawT)
        car.t = rawT
        car.lateral = lateral
        car.x = sp.pos.x + sp.right.x * lateral
        car.y = sp.pos.y
        car.z = sp.pos.z + sp.right.z * lateral
        car.heading = atan2(sp.tangent.x, sp.tangent.z)
        car.pitch = sp.pitch
        car.roll = 0f
    }

    private fun resetCarMetrics(car: ActiveCarEntity) {
        car.speedMs = 0f
        car.s = 0f
        car.lap = 1
        car.drifting = false
        car.nitroActive = false
        car.braking = false
        car.finished = false
        car.finishTimeMs = null
        car.topSpeedKmh = 0
        car.driftTimeSec = 0f
        car.steerVisual = 0f
    }

    private fun spawnParticle(
        x: Float, y: Float, z: Float,
        vx: Float, vy: Float, vz: Float,
        size: Float, life: Float,
        r: Float, g: Float, b: Float, a: Float,
        maxParticles: Int,
    ) {
        val cap = maxParticles.coerceAtMost(particles.size)
        val p = particles[particleCursor % cap]
        particleCursor = (particleCursor + 1) % cap
        p.active = true
        p.x = x; p.y = y; p.z = z
        p.vx = vx; p.vy = vy; p.vz = vz
        p.size = size; p.life = life; p.maxLife = life
        p.r = r; p.g = g; p.b = b; p.a = a
    }

    private fun emitSmoke(c: ActiveCarEntity, maxParticles: Int) {
        val backX = -sin(c.heading) * 1.9f
        val backZ = -cos(c.heading) * 1.9f
        val rightX = cos(c.heading) * 0.85f
        val rightZ = -sin(c.heading) * 0.85f
        val side = if (rng.nextBoolean()) 1f else -1f
        spawnParticle(
            c.x + backX + rightX * side, c.y + 0.28f, c.z + backZ + rightZ * side,
            (rng.nextFloat() - 0.5f) * 2.2f, 1.4f + rng.nextFloat() * 1.6f, (rng.nextFloat() - 0.5f) * 2.2f,
            1.4f + rng.nextFloat() * 0.9f, 0.55f,
            0.84f, 0.87f, 0.90f, 0.52f,
            maxParticles,
        )
    }

    private fun emitSparks(x: Float, y: Float, z: Float, maxParticles: Int) {
        repeat(6) {
            spawnParticle(
                x, y, z,
                (rng.nextFloat() - 0.5f) * 10f, 2f + rng.nextFloat() * 6f, (rng.nextFloat() - 0.5f) * 10f,
                0.55f, 0.35f,
                1f, 0.72f, 0.22f, 0.95f,
                maxParticles,
            )
        }
    }

    private fun emitNitroFlameSpark(c: ActiveCarEntity, maxParticles: Int) {
        val backX = -sin(c.heading) * 2.6f
        val backZ = -cos(c.heading) * 2.6f
        spawnParticle(
            c.x + backX + (rng.nextFloat() - 0.5f) * 0.5f, c.y + 0.35f, c.z + backZ + (rng.nextFloat() - 0.5f) * 0.5f,
            -sin(c.heading) * 8f, 0.4f, -cos(c.heading) * 8f,
            0.8f, 0.22f,
            0.08f, 0.88f, 1f, 0.85f,
            maxParticles,
        )
    }

    private fun stepParticles(dt: Float) {
        for (p in particles) {
            if (!p.active) continue
            p.life -= dt
            if (p.life <= 0f) {
                p.active = false
                continue
            }
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.z += p.vz * dt
        }
    }

    private fun clearParticles() {
        for (p in particles) p.active = false
    }

    private fun lerpAngle(a: Float, b: Float, t: Float): Float {
        var diff = b - a
        while (diff > PI.toFloat()) diff -= (PI * 2.0).toFloat()
        while (diff < -PI.toFloat()) diff += (PI * 2.0).toFloat()
        return a + diff * t
    }
}
