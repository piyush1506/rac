package com.apexpass.racing.core

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

data class Vec3(val x: Float, val y: Float, val z: Float) {
    operator fun plus(o: Vec3) = Vec3(x + o.x, y + o.y, z + o.z)
    operator fun minus(o: Vec3) = Vec3(x - o.x, y - o.y, z - o.z)
    operator fun times(s: Float) = Vec3(x * s, y * s, z * s)
    fun length(): Float = sqrt(x * x + y * y + z * z)
    fun normalized(): Vec3 {
        val len = length().takeIf { it > 1e-6f } ?: 1f
        return Vec3(x / len, y / len, z / len)
    }
    fun cross(o: Vec3) = Vec3(
        y * o.z - z * o.y,
        z * o.x - x * o.z,
        x * o.y - y * o.x,
    )
}

enum class TrackFeatureKind { TUNNEL, BRIDGE }

data class TrackSegmentFeature(
    val startT: Float,
    val endT: Float,
    val kind: TrackFeatureKind,
)

data class TrackDefinition(
    val id: TrackId,
    val name: String,
    val formatLabel: String,
    val tagline: String,
    val isLoop: Boolean,
    val defaultLaps: Int,
    val roadWidth: Float,
    val halfWidth: Float,
    val controlPoints: List<Vec3>,
    val features: List<TrackSegmentFeature>,
    val sampleCount: Int,
)

data class TrackSample(
    val t: Float,
    val sMeters: Float,
    val pos: Vec3,
    val tangent: Vec3,
    val right: Vec3,
    val up: Vec3,
    val curvature: Float,
    val pitch: Float,
)

data class TrackBounds(
    val minX: Float,
    val maxX: Float,
    val minZ: Float,
    val maxZ: Float,
    val minY: Float,
    val maxY: Float,
)

data class BuiltTrackData(
    val def: TrackDefinition,
    val samples: List<TrackSample>,
    val totalLength: Float,
    val bounds: TrackBounds,
)

data class TrackProjection(
    val sample: TrackSample,
    val t: Float,
    val lateral: Float,
    val distSq: Float,
)

data class TerrainSample(
    val height: Float,
    val nearDist: Float,
)

object Tracks {
    val TRACK_DEFS: List<TrackDefinition> = listOf(
        TrackDefinition(
            id = TrackId.SUMMIT_PASS,
            name = "Redline Summit Pass",
            formatLabel = "Point-to-Point",
            tagline = "Switchbacks, tunnel & summit finish",
            isLoop = false,
            defaultLaps = 1,
            roadWidth = 24.0f,
            halfWidth = 12.0f,
            sampleCount = 720,
            features = listOf(
                TrackSegmentFeature(0.34f, 0.43f, TrackFeatureKind.TUNNEL),
                TrackSegmentFeature(0.63f, 0.72f, TrackFeatureKind.BRIDGE),
            ),
            controlPoints = listOf(
                Vec3(0f, 8f, 0f),
                Vec3(0f, 10f, -95f),
                Vec3(26f, 15f, -195f),
                Vec3(112f, 24f, -265f),
                Vec3(176f, 34f, -200f),
                Vec3(142f, 42f, -98f),
                Vec3(205f, 50f, -25f),
                Vec3(325f, 58f, -60f),
                Vec3(392f, 66f, -165f),
                Vec3(332f, 74f, -275f),
                Vec3(235f, 80f, -365f),
                Vec3(270f, 86f, -475f),
                Vec3(395f, 90f, -530f),
                Vec3(515f, 88f, -465f),
                Vec3(560f, 80f, -340f),
                Vec3(645f, 76f, -245f),
                Vec3(760f, 82f, -270f),
                Vec3(830f, 94f, -375f),
                Vec3(795f, 106f, -495f),
                Vec3(855f, 114f, -600f),
                Vec3(960f, 118f, -640f),
            ),
        ),
        TrackDefinition(
            id = TrackId.COL_DE_APEX,
            name = "Col de Apex Loop",
            formatLabel = "2-Lap Circuit",
            tagline = "Fast banked alpine circuit & viaduct",
            isLoop = true,
            defaultLaps = 2,
            roadWidth = 24.8f,
            halfWidth = 12.4f,
            sampleCount = 640,
            features = listOf(
                TrackSegmentFeature(0.25f, 0.34f, TrackFeatureKind.BRIDGE),
                TrackSegmentFeature(0.68f, 0.76f, TrackFeatureKind.TUNNEL),
            ),
            controlPoints = listOf(
                Vec3(0f, 18f, 0f),
                Vec3(0f, 20f, -130f),
                Vec3(68f, 30f, -248f),
                Vec3(188f, 44f, -282f),
                Vec3(300f, 56f, -210f),
                Vec3(332f, 52f, -85f),
                Vec3(405f, 42f, 18f),
                Vec3(392f, 32f, 145f),
                Vec3(282f, 24f, 228f),
                Vec3(148f, 20f, 208f),
                Vec3(48f, 18f, 122f),
            ),
        ),
    )

    private val trackCache = HashMap<TrackId, BuiltTrackData>()

    fun getTrackDef(id: TrackId): TrackDefinition =
        TRACK_DEFS.firstOrNull { it.id == id } ?: TRACK_DEFS[0]

    private fun catmullRom(p0: Float, p1: Float, p2: Float, p3: Float, t: Float): Float {
        val t2 = t * t
        val t3 = t2 * t
        return 0.5f * (
            2f * p1 +
                (-p0 + p2) * t +
                (2f * p0 - 5f * p1 + 4f * p2 - p3) * t2 +
                (-p0 + 3f * p1 - 3f * p2 + p3) * t3
            )
    }

    private fun sampleRawCurve(pts: List<Vec3>, isLoop: Boolean, u: Float): Vec3 {
        val n = pts.size
        val segs = if (isLoop) n else n - 1
        val scaled = u.coerceIn(0f, 1f) * segs
        val i = min(segs - 1, floor(scaled).toInt())
        val localT = scaled - i

        fun get(idx: Int): Vec3 = if (isLoop) {
            pts[((idx % n) + n) % n]
        } else {
            pts[idx.coerceIn(0, n - 1)]
        }

        val p0 = get(i - 1)
        val p1 = get(i)
        val p2 = get(i + 1)
        val p3 = get(i + 2)
        return Vec3(
            catmullRom(p0.x, p1.x, p2.x, p3.x, localT),
            catmullRom(p0.y, p1.y, p2.y, p3.y, localT),
            catmullRom(p0.z, p1.z, p2.z, p3.z, localT),
        )
    }

    @Synchronized
    fun getBuiltTrack(id: TrackId): BuiltTrackData {
        trackCache[id]?.let { return it }

        val def = getTrackDef(id)
        val denseCount = 2400
        val rawPts = ArrayList<Vec3>(denseCount + 1)
        val cumLen = FloatArray(denseCount + 1)

        for (i in 0..denseCount) {
            val p = sampleRawCurve(def.controlPoints, def.isLoop, i.toFloat() / denseCount)
            rawPts.add(p)
            if (i > 0) {
                val prev = rawPts[i - 1]
                cumLen[i] = cumLen[i - 1] + (p - prev).length()
            }
        }
        val totalLength = cumLen[denseCount]

        val n = def.sampleCount
        val positions = ArrayList<Vec3>(n)
        var denseIdx = 0
        var minX = Float.POSITIVE_INFINITY
        var maxX = Float.NEGATIVE_INFINITY
        var minZ = Float.POSITIVE_INFINITY
        var maxZ = Float.NEGATIVE_INFINITY
        var minY = Float.POSITIVE_INFINITY
        var maxY = Float.NEGATIVE_INFINITY

        for (i in 0 until n) {
            val targetLen = if (def.isLoop) {
                (i.toFloat() / n) * totalLength
            } else {
                (i.toFloat() / (n - 1)) * totalLength
            }
            while (denseIdx < denseCount - 1 && cumLen[denseIdx + 1] < targetLen) {
                denseIdx++
            }
            val segStart = cumLen[denseIdx]
            val segEnd = cumLen[denseIdx + 1]
            val alpha = if (segEnd > segStart) (targetLen - segStart) / (segEnd - segStart) else 0f
            val a = rawPts[denseIdx]
            val b = rawPts[denseIdx + 1]
            val p = Vec3(
                a.x + (b.x - a.x) * alpha,
                a.y + (b.y - a.y) * alpha,
                a.z + (b.z - a.z) * alpha,
            )
            positions.add(p)
            if (p.x < minX) minX = p.x
            if (p.x > maxX) maxX = p.x
            if (p.z < minZ) minZ = p.z
            if (p.z > maxZ) maxZ = p.z
            if (p.y < minY) minY = p.y
            if (p.y > maxY) maxY = p.y
        }

        val samples = ArrayList<TrackSample>(n)
        val worldUp = Vec3(0f, 1f, 0f)
        val ds = max(0.5f, totalLength / n)

        for (i in 0 until n) {
            val prevIdx = if (def.isLoop) (i - 1 + n) % n else max(0, i - 1)
            val nextIdx = if (def.isLoop) (i + 1) % n else min(n - 1, i + 1)
            val prev = positions[prevIdx]
            val curr = positions[i]
            val next = positions[nextIdx]

            val tangent = (next - prev).normalized()
            val horizLen = hypot(tangent.x, tangent.z).coerceAtLeast(1e-5f)
            val pitch = atan2(tangent.y, horizLen)
            val right = tangent.cross(worldUp).normalized()
            val up = right.cross(tangent).normalized()

            val hPrev = atan2(curr.x - prev.x, curr.z - prev.z)
            val hNext = atan2(next.x - curr.x, next.z - curr.z)
            var dh = hNext - hPrev
            if (dh > PI.toFloat()) dh -= (PI * 2.0).toFloat()
            if (dh < -PI.toFloat()) dh += (PI * 2.0).toFloat()
            val curvature = dh / ds

            val t = if (def.isLoop) i.toFloat() / n else i.toFloat() / (n - 1)
            samples.add(
                TrackSample(
                    t = t,
                    sMeters = t * totalLength,
                    pos = curr,
                    tangent = tangent,
                    right = right,
                    up = up,
                    curvature = curvature,
                    pitch = pitch,
                )
            )
        }

        val built = BuiltTrackData(
            def = def,
            samples = samples,
            totalLength = totalLength,
            bounds = TrackBounds(minX, maxX, minZ, maxZ, minY, maxY),
        )
        trackCache[id] = built
        return built
    }

    fun sampleTrackAt(track: BuiltTrackData, tRaw: Float): TrackSample {
        val samples = track.samples
        val def = track.def
        val n = samples.size
        val t = if (def.isLoop) ((tRaw % 1f) + 1f) % 1f else tRaw.coerceIn(0f, 1f)
        val fIdx = if (def.isLoop) t * n else t * (n - 1)
        val i0 = floor(fIdx).toInt() % n
        val i1 = if (def.isLoop) (i0 + 1) % n else min(n - 1, i0 + 1)
        val alpha = fIdx - floor(fIdx)
        val a = samples[i0]
        val b = samples[i1]
        return TrackSample(
            t = t,
            sMeters = t * track.totalLength,
            pos = Vec3(
                a.pos.x + (b.pos.x - a.pos.x) * alpha,
                a.pos.y + (b.pos.y - a.pos.y) * alpha,
                a.pos.z + (b.pos.z - a.pos.z) * alpha,
            ),
            tangent = Vec3(
                a.tangent.x + (b.tangent.x - a.tangent.x) * alpha,
                a.tangent.y + (b.tangent.y - a.tangent.y) * alpha,
                a.tangent.z + (b.tangent.z - a.tangent.z) * alpha,
            ).normalized(),
            right = Vec3(
                a.right.x + (b.right.x - a.right.x) * alpha,
                a.right.y + (b.right.y - a.right.y) * alpha,
                a.right.z + (b.right.z - a.right.z) * alpha,
            ).normalized(),
            up = Vec3(
                a.up.x + (b.up.x - a.up.x) * alpha,
                a.up.y + (b.up.y - a.up.y) * alpha,
                a.up.z + (b.up.z - a.up.z) * alpha,
            ).normalized(),
            curvature = a.curvature + (b.curvature - a.curvature) * alpha,
            pitch = a.pitch + (b.pitch - a.pitch) * alpha,
        )
    }

    fun projectOntoTrack(
        track: BuiltTrackData,
        wx: Float,
        wz: Float,
        hintT: Float,
        windowSteps: Int = 26,
    ): TrackProjection {
        val samples = track.samples
        val def = track.def
        val n = samples.size
        val clampedHint = if (def.isLoop) ((hintT % 1f) + 1f) % 1f else hintT.coerceIn(0f, 1f)
        val centerIdx = floor(clampedHint * if (def.isLoop) n else n - 1).toInt()

        var bestIdx = centerIdx.coerceIn(0, n - 1)
        var bestDistSq = Float.POSITIVE_INFINITY
        for (d in -windowSteps..windowSteps) {
            var idx = centerIdx + d
            if (def.isLoop) {
                idx = ((idx % n) + n) % n
            } else if (idx < 0 || idx >= n) {
                continue
            }
            val sp = samples[idx].pos
            val dx = wx - sp.x
            val dz = wz - sp.z
            val dSq = dx * dx + dz * dz
            if (dSq < bestDistSq) {
                bestDistSq = dSq
                bestIdx = idx
            }
        }

        val curr = samples[bestIdx]
        val nextIdx = if (def.isLoop) (bestIdx + 1) % n else min(n - 1, bestIdx + 1)
        val prevIdx = if (def.isLoop) (bestIdx - 1 + n) % n else max(0, bestIdx - 1)
        val dNext = hypot(wx - samples[nextIdx].pos.x, wz - samples[nextIdx].pos.z)
        val dPrev = hypot(wx - samples[prevIdx].pos.x, wz - samples[prevIdx].pos.z)

        val segT = if (def.isLoop) 1f / n else 1f / (n - 1)
        var refinedT = curr.t
        if (dNext < dPrev && nextIdx != bestIdx) {
            val a = curr.pos
            val b = samples[nextIdx].pos
            val abx = b.x - a.x
            val abz = b.z - a.z
            val lenSq = (abx * abx + abz * abz).coerceAtLeast(1e-5f)
            val frac = (((wx - a.x) * abx + (wz - a.z) * abz) / lenSq).coerceIn(0f, 1f)
            refinedT = if (def.isLoop) (curr.t + frac * segT) % 1f else min(1f, curr.t + frac * segT)
        } else if (prevIdx != bestIdx) {
            val a = samples[prevIdx].pos
            val b = curr.pos
            val abx = b.x - a.x
            val abz = b.z - a.z
            val lenSq = (abx * abx + abz * abz).coerceAtLeast(1e-5f)
            val frac = (((wx - a.x) * abx + (wz - a.z) * abz) / lenSq).coerceIn(0f, 1f)
            refinedT = if (def.isLoop) {
                (samples[prevIdx].t + frac * segT + 1f) % 1f
            } else {
                max(0f, samples[prevIdx].t + frac * segT)
            }
        }

        val sample = sampleTrackAt(track, refinedT)
        val dx = wx - sample.pos.x
        val dz = wz - sample.pos.z
        val lateral = dx * sample.right.x + dz * sample.right.z
        return TrackProjection(sample, refinedT, lateral, bestDistSq)
    }

    fun isFeatureAt(def: TrackDefinition, t: Float, kind: TrackFeatureKind): Boolean =
        def.features.any { it.kind == kind && t >= it.startT && t <= it.endT }

    private fun smoothstep(edge0: Float, edge1: Float, x: Float): Float {
        val denom = if (edge1 - edge0 == 0f) 1f else edge1 - edge0
        val t = ((x - edge0) / denom).coerceIn(0f, 1f)
        return t * t * (3f - 2f * t)
    }

    fun getRiverSurfaceY(track: BuiltTrackData): Float {
        val bridge = track.def.features.firstOrNull { it.kind == TrackFeatureKind.BRIDGE }
        if (bridge != null) {
            val mid = sampleTrackAt(track, (bridge.startT + bridge.endT) * 0.5f)
            return mid.pos.y - 24f
        }
        return track.bounds.minY - 22f
    }

    fun getMountainTerrainHeight(track: BuiltTrackData, wx: Float, wz: Float): TerrainSample {
        var bestDistSq = Float.POSITIVE_INFINITY
        var bestRoadY = track.bounds.minY
        var bestT = 0f
        val samples = track.samples
        var i = 0
        while (i < samples.size) {
            val p = samples[i].pos
            val dx = wx - p.x
            val dz = wz - p.z
            val dSq = dx * dx + dz * dz
            if (dSq < bestDistSq) {
                bestDistSq = dSq
                bestRoadY = p.y
                bestT = samples[i].t
            }
            i += 4
        }
        val nearDist = sqrt(bestDistSq)

        val n1 = sin(wx * 0.0046f + 1.2f) * cos(wz * 0.0042f - 0.5f)
        val n2 = sin(wx * 0.011f - wz * 0.009f + 2.4f) * 0.55f
        val n3 = cos(wx * 0.022f + wz * 0.018f - 1.1f) * 0.28f
        val n4 = sin(wx * 0.044f - wz * 0.039f + 0.7f) * 0.14f
        val ridge = (1f - abs(n1)) * 96f + (1f - abs(n2)) * 42f + n3 * 16f + n4 * 7f

        val biasWave = sin(wx * 0.0031f + wz * 0.0027f + n1 * 0.8f)
        val mountainBias = -0.32f + 1.32f * smoothstep(-0.65f, 0.55f, biasWave)

        val riverY = getRiverSurfaceY(track)
        val bridge = track.def.features.firstOrNull { it.kind == TrackFeatureKind.BRIDGE }
        val rcx = if (bridge != null) sampleTrackAt(track, (bridge.startT + bridge.endT) * 0.5f).pos.x else (track.bounds.minX + track.bounds.maxX) * 0.5f
        val rx = wx - rcx
        val meander = sin(wz * 0.0075f + 0.4f) * 85f + cos(wz * 0.0032f) * 55f
        val distToRiver = abs(rx - meander)

        val isBridge = isFeatureAt(track.def, bestT, TrackFeatureKind.BRIDGE)
        val isTunnel = isFeatureAt(track.def, bestT, TrackFeatureKind.TUNNEL)

        val clearW = track.def.halfWidth + 5.2f
        val slopeBlend = smoothstep(clearW, clearW + 125f, nearDist)
        val farPeakBoost = smoothstep(90f, 320f, nearDist) * 78f
        val targetH = bestRoadY + mountainBias * (ridge * 0.85f + 16f) + farPeakBoost - 6f
        var h = (bestRoadY - 0.95f) * (1f - slopeBlend) + targetH * slopeBlend

        if (isBridge && nearDist < 88f) {
            val gBlend = 1f - smoothstep(0f, 88f, nearDist)
            val bedY = riverY - 6.5f + (1f - gBlend) * 9f
            h = h * (1f - gBlend * 0.95f) + bedY * (gBlend * 0.95f)
        } else if (nearDist > clearW + 8f && distToRiver < 130f && biasWave < 0.2f) {
            val bankBlend = (1f - smoothstep(26f, 130f, distToRiver)) * smoothstep(clearW + 8f, clearW + 52f, nearDist)
            val valleyMask = 1f - smoothstep(-0.25f, 0.25f, biasWave)
            val channelBlend = bankBlend * valleyMask * 0.88f
            val riverbedY = riverY - 5.5f + smoothstep(0f, 42f, distToRiver) * 5.2f + n4 * 1.4f
            h = h * (1f - channelBlend) + riverbedY * channelBlend
        }

        if (isTunnel && nearDist < 68f) {
            val tBlend = 1f - smoothstep(0f, 68f, nearDist)
            val domeY = bestRoadY + 13f + 32f * tBlend + n3 * 5f
            h = max(h, bestRoadY * (1f - tBlend) + domeY * tBlend)
        }
        return TerrainSample(h, nearDist)
    }
}
