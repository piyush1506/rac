package com.apexpass.racing.gl

import com.apexpass.racing.core.BuiltTrackData
import com.apexpass.racing.core.TrackFeatureKind
import com.apexpass.racing.core.Tracks
import com.apexpass.racing.core.Vec3
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

class MountainWorldBundle(
    val roadMesh: GlMesh,
    val curbMesh: GlMesh,
    val terrainMesh: GlMesh,
    val guardrailMesh: GlMesh,
    val tunnelMesh: GlMesh,
    val bridgeMesh: GlMesh,
    val foliageMesh: GlMesh,
    val bannerMesh: GlMesh,
    val lampEmissiveMesh: GlMesh,
    val tunnelEmissiveMesh: GlMesh,
) {
    fun release() {
        roadMesh.release()
        curbMesh.release()
        terrainMesh.release()
        guardrailMesh.release()
        tunnelMesh.release()
        bridgeMesh.release()
        foliageMesh.release()
        bannerMesh.release()
        lampEmissiveMesh.release()
        tunnelEmissiveMesh.release()
    }
}

object MountainWorldBuilder {
    fun build(track: BuiltTrackData, foliageStride: Int): MountainWorldBundle {
        val samples = track.samples
        val n = samples.size
        val hw = track.def.halfWidth

        val road = MeshBuilder()
        val curb = MeshBuilder()
        val rail = MeshBuilder()
        val tunnel = MeshBuilder()
        val bridge = MeshBuilder()
        val lampGlow = MeshBuilder()
        val tunnelGlow = MeshBuilder()

        val segCount = if (track.def.isLoop) n else n - 1
        for (i in 0 until segCount) {
            val a = samples[i]
            val b = samples[(i + 1) % n]
            val v0 = a.sMeters / 18f
            val v1 = if (track.def.isLoop && i == n - 1) track.totalLength / 18f else b.sMeters / 18f

            val aL = a.pos - a.right * hw
            val aR = a.pos + a.right * hw
            val bL = b.pos - b.right * hw
            val bR = b.pos + b.right * hw

            // Main asphalt ribbon
            road.addQuad(aL, aR, bR, bL, a.up, 0f, v0, 1f, v1)

            // Retaining road skirts to prevent floating gaps on steep slopes
            val drop = 4.2f
            val aLb = aL - Vec3(0f, drop, 0f)
            val bLb = bL - Vec3(0f, drop, 0f)
            val aRb = aR - Vec3(0f, drop, 0f)
            val bRb = bR - Vec3(0f, drop, 0f)
            rail.addQuad(aL, bL, bLb, aLb, a.right * -1f, 0f, 0f, 1f, 1f, 0.28f, 0.30f, 0.33f)
            rail.addQuad(bR, aR, aRb, bRb, a.right, 0f, 0f, 1f, 1f, 0.28f, 0.30f, 0.33f)

            // Red/white racing apex curbs on bends & entire track shoulders
            val curbW = 1.05f
            val inCurve = abs(a.curvature) > 0.0045f
            if (inCurve || i % 2 == 0) {
                val c0L = a.pos - a.right * (hw + curbW) + Vec3(0f, 0.05f, 0f)
                val c1L = a.pos - a.right * (hw - 0.1f) + Vec3(0f, 0.05f, 0f)
                val c2L = b.pos - b.right * (hw - 0.1f) + Vec3(0f, 0.05f, 0f)
                val c3L = b.pos - b.right * (hw + curbW) + Vec3(0f, 0.05f, 0f)
                curb.addQuad(c0L, c1L, c2L, c3L, a.up, 0f, v0 * 2f, 1f, v1 * 2f)

                val c0R = a.pos + a.right * (hw - 0.1f) + Vec3(0f, 0.05f, 0f)
                val c1R = a.pos + a.right * (hw + curbW) + Vec3(0f, 0.05f, 0f)
                val c2R = b.pos + b.right * (hw + curbW) + Vec3(0f, 0.05f, 0f)
                val c3R = b.pos + b.right * (hw - 0.1f) + Vec3(0f, 0.05f, 0f)
                curb.addQuad(c0R, c1R, c2R, c3R, a.up, 0f, v0 * 2f, 1f, v1 * 2f)
            }

            // Steel guardrails
            val railOff = hw + 1.1f
            val rH0 = 0.42f
            val rH1 = 0.92f
            for (side in floatArrayOf(-1f, 1f)) {
                val p0 = a.pos + a.right * (side * railOff) + Vec3(0f, rH0, 0f)
                val p1 = b.pos + b.right * (side * railOff) + Vec3(0f, rH0, 0f)
                val p2 = b.pos + b.right * (side * railOff) + Vec3(0f, rH1, 0f)
                val p3 = a.pos + a.right * (side * railOff) + Vec3(0f, rH1, 0f)
                val nrm = a.right * (-side)
                rail.addQuad(p0, p1, p2, p3, nrm, 0f, 0f, 1f, 1f, 0.72f, 0.76f, 0.80f)
                rail.addQuad(p1, p0, p3, p2, a.right * side, 0f, 0f, 1f, 1f, 0.62f, 0.66f, 0.72f)
            }

            // Posts & street lamps
            if (i % 4 == 0) {
                for (side in floatArrayOf(-1f, 1f)) {
                    val pp = a.pos + a.right * (side * railOff)
                    rail.addBox(pp.x, pp.y + 0.55f, pp.z, 0.22f, 1.1f, 0.22f, 0.45f, 0.48f, 0.52f)
                }
            }

            val isTunnel = Tracks.isFeatureAt(track.def, a.t, TrackFeatureKind.TUNNEL)
            val isBridge = Tracks.isFeatureAt(track.def, a.t, TrackFeatureKind.BRIDGE)

            if (isTunnel) {
                // Arched mountain rock tunnel walls & roof
                val tW = hw + 2.2f
                val tH = 8.4f
                val archSegs = 6
                for (k in 0 until archSegs) {
                    val ang0 = (k.toFloat() / archSegs) * PI.toFloat()
                    val ang1 = ((k + 1).toFloat() / archSegs) * PI.toFloat()
                    val x0 = -cos(ang0) * tW; val y0 = sin(ang0) * tH
                    val x1 = -cos(ang1) * tW; val y1 = sin(ang1) * tH
                    val q0 = a.pos + a.right * x0 + Vec3(0f, y0, 0f)
                    val q1 = a.pos + a.right * x1 + Vec3(0f, y1, 0f)
                    val q2 = b.pos + b.right * x1 + Vec3(0f, y1, 0f)
                    val q3 = b.pos + b.right * x0 + Vec3(0f, y0, 0f)
                    val inward = (a.right * (-x0 - x1) + Vec3(0f, -y0 - y1, 0f)).normalized()
                    tunnel.addQuad(q0, q3, q2, q1, inward, k.toFloat() / archSegs, v0 * 2f, (k + 1f) / archSegs, v1 * 2f, 0.55f, 0.54f, 0.52f)
                    tunnel.addQuad(q0, q1, q2, q3, inward * -1f, k.toFloat() / archSegs, v0 * 2f, (k + 1f) / archSegs, v1 * 2f, 0.48f, 0.46f, 0.44f)
                }
                if (i % 5 == 0) {
                    val lp = a.pos + Vec3(0f, tH - 0.55f, 0f)
                    tunnelGlow.addBox(lp.x, lp.y, lp.z, 5.2f, 0.24f, 1.4f, 1f, 0.72f, 0.28f)
                }
            } else if (i % 16 == 0) {
                val side = if ((i / 16) % 2 == 0) 1f else -1f
                val lp = a.pos + a.right * (side * (hw + 2.0f))
                rail.addBox(lp.x, lp.y + 4.0f, lp.z, 0.28f, 8.0f, 0.28f, 0.28f, 0.31f, 0.36f)
                val head = lp - a.right * (side * 1.4f) + Vec3(0f, 7.8f, 0f)
                rail.addBox((lp.x + head.x) * 0.5f, head.y + 0.1f, (lp.z + head.z) * 0.5f, 1.5f, 0.22f, 0.28f, 0.25f, 0.28f, 0.32f)
                lampGlow.addBox(head.x, head.y - 0.08f, head.z, 0.9f, 0.18f, 0.5f, 1f, 0.85f, 0.58f)
            }

            if (isBridge && i % 10 == 0) {
                // Concrete viaduct piers reaching into the gorge + tall suspension pylons
                for (side in floatArrayOf(-1f, 1f)) {
                    val pp = a.pos + a.right * (side * (hw - 0.4f))
                    bridge.addCylinderY(pp.x, pp.y - 52f, pp.z, 2.2f, 1.5f, 52f, segments = 8, 0.62f, 0.65f, 0.68f)
                }
                if (i % 20 == 0) {
                    for (side in floatArrayOf(-1f, 1f)) {
                        val tp = a.pos + a.right * (side * (hw + 1.8f))
                        bridge.addBox(tp.x, tp.y + 13f, tp.z, 1.6f, 26f, 1.6f, 0.78f, 0.80f, 0.84f)
                        // Aviation warning beacon atop bridge tower
                        lampGlow.addBox(tp.x, tp.y + 26.6f, tp.z, 0.6f, 0.6f, 0.6f, 1f, 0.25f, 0.18f)
                        // Vertical steel hanger cables linking pylon height to bridge deck
                        for (cOff in floatArrayOf(-4f, 4f)) {
                            val anchor = a.pos + a.right * (side * (hw + 1.2f)) + a.tangent * cOff
                            rail.addBox(anchor.x, anchor.y + 8.5f, anchor.z, 0.16f, 17f, 0.16f, 0.82f, 0.85f, 0.90f)
                        }
                    }
                    val cross = a.pos + Vec3(0f, 23f, 0f)
                    bridge.addBox(cross.x, cross.y, cross.z, (hw + 2f) * 2f, 1.4f, 1.4f, 0.78f, 0.80f, 0.84f)
                }
            }
        }

        // Distant valley city glow clusters below mountain passes (dramatic at Sunset/Night)
        val valleyRng = Random(512)
        val vcx = (track.bounds.minX + track.bounds.maxX) * 0.5f
        val vcz = (track.bounds.minZ + track.bounds.maxZ) * 0.5f
        for (c in 0 until 48) {
            val ang = valleyRng.nextFloat() * (PI * 2.0).toFloat()
            val rad = 180f + valleyRng.nextFloat() * 340f
            val lx = vcx + cos(ang) * rad
            val lz = vcz + sin(ang) * rad
            val ly = track.bounds.minY - 26f + valleyRng.nextFloat() * 8f
            val sz = 1.4f + valleyRng.nextFloat() * 2.0f
            val warm = valleyRng.nextFloat() > 0.3f
            lampGlow.addBox(
                lx, ly, lz, sz, sz * 0.7f, sz,
                if (warm) 1f else 0.72f,
                if (warm) 0.82f else 0.92f,
                if (warm) 0.48f else 1f,
            )
        }

        // Start & Finish gantry arches
        val banner = MeshBuilder()
        val gantryIndices = if (track.def.isLoop) listOf(0) else listOf(0, n - 4)
        for (gi in gantryIndices) {
            val sp = samples[gi]
            val pL = sp.pos - sp.right * (hw + 1.6f)
            val pR = sp.pos + sp.right * (hw + 1.6f)
            rail.addBox(pL.x, pL.y + 4.8f, pL.z, 1.1f, 9.6f, 1.1f, 0.22f, 0.25f, 0.30f)
            rail.addBox(pR.x, pR.y + 4.8f, pR.z, 1.1f, 9.6f, 1.1f, 0.22f, 0.25f, 0.30f)
            val b0 = pL + Vec3(0f, 7.6f, 0f)
            val b1 = pR + Vec3(0f, 7.6f, 0f)
            val b2 = pR + Vec3(0f, 9.8f, 0f)
            val b3 = pL + Vec3(0f, 9.8f, 0f)
            banner.addQuad(b0, b1, b2, b3, sp.tangent * -1f, 0f, 1f, 1f, 0f)
            banner.addQuad(b1, b0, b3, b2, sp.tangent, 0f, 1f, 1f, 0f)
        }

        // Mountain Terrain Heightfield Grid (96x96 vertex-colored alpine stone/grass/snow)
        val terrain = buildTerrainMesh(track)

        // Pine trees & boulders beside the road (respects quality preset stride!)
        val foliage = buildFoliageMesh(track, foliageStride)

        return MountainWorldBundle(
            roadMesh = road.build(),
            curbMesh = curb.build(),
            terrainMesh = terrain,
            guardrailMesh = rail.build(),
            tunnelMesh = tunnel.build(),
            bridgeMesh = bridge.build(),
            foliageMesh = foliage,
            bannerMesh = banner.build(),
            lampEmissiveMesh = lampGlow.build(),
            tunnelEmissiveMesh = tunnelGlow.build(),
        )
    }

    private fun buildTerrainMesh(track: BuiltTrackData): GlMesh {
        val mb = MeshBuilder()
        val pad = 340f
        val minX = track.bounds.minX - pad
        val maxX = track.bounds.maxX + pad
        val minZ = track.bounds.minZ - pad
        val maxZ = track.bounds.maxZ + pad
        val grid = 92

        val heights = FloatArray((grid + 1) * (grid + 1))
        val xs = FloatArray(grid + 1)
        val zs = FloatArray(grid + 1)

        for (i in 0..grid) {
            xs[i] = minX + (maxX - minX) * (i.toFloat() / grid)
            zs[i] = minZ + (maxZ - minZ) * (i.toFloat() / grid)
        }
        for (gz in 0..grid) {
            for (gx in 0..grid) {
                val ts = Tracks.getMountainTerrainHeight(track, xs[gx], zs[gz])
                heights[gz * (grid + 1) + gx] = ts.height
            }
        }

        val spanY = (track.bounds.maxY - track.bounds.minY).coerceAtLeast(30f)
        for (gz in 0..grid) {
            for (gx in 0..grid) {
                val h = heights[gz * (grid + 1) + gx]
                val hL = heights[gz * (grid + 1) + (gx - 1).coerceAtLeast(0)]
                val hR = heights[gz * (grid + 1) + (gx + 1).coerceAtMost(grid)]
                val hD = heights[(gz - 1).coerceAtLeast(0) * (grid + 1) + gx]
                val hU = heights[(gz + 1).coerceAtMost(grid) * (grid + 1) + gx]
                val dx = (maxX - minX) / grid
                val dz = (maxZ - minZ) / grid
                val nrm = Vec3(hL - hR, 2f * (dx + dz) * 0.5f, hD - hU).normalized()

                val riverY = Tracks.getRiverSurfaceY(track)
                val elev = (h - track.bounds.minY) / (spanY * 1.45f)
                val isSteep = nrm.y < 0.72f
                val r: Float; val g: Float; val b: Float
                if (h < riverY - 0.5f) {
                    // Wet riverbed stone
                    r = 0.25f; g = 0.28f; b = 0.26f
                } else if (h < riverY + 3.2f && !isSteep) {
                    // Sandy pebbled riverbank
                    r = 0.44f; g = 0.42f; b = 0.34f
                } else if (elev > 0.88f && !isSteep) {
                    // Alpine snowcap
                    r = 0.89f; g = 0.92f; b = 0.96f
                } else if (isSteep || elev > 0.54f) {
                    // Exposed granite cliff rock
                    r = 0.42f; g = 0.44f; b = 0.46f
                } else {
                    // Rich pine moss / alpine meadow turf
                    val patch = 0.5f + 0.5f * sin(xs[gx] * 0.025f + zs[gz] * 0.021f)
                    r = 0.16f + patch * 0.09f; g = 0.29f + patch * 0.11f; b = 0.16f + patch * 0.04f
                }

                mb.addVertex(
                    xs[gx], h, zs[gz],
                    nrm.x, nrm.y, nrm.z,
                    gx * 0.5f, gz * 0.5f,
                    r, g, b,
                )
            }
        }

        val row = grid + 1
        for (gz in 0 until grid) {
            for (gx in 0 until grid) {
                val i0 = gz * row + gx
                val i1 = i0 + 1
                val i2 = i0 + row + 1
                val i3 = i0 + row
                mb.addTriangle(i0, i3, i1)
                mb.addTriangle(i1, i3, i2)
            }
        }

        // Alpine valley river surface cutting cleanly under the suspension bridge gorge
        val riverY = Tracks.getRiverSurfaceY(track)
        mb.addQuad(
            Vec3(minX, riverY, maxZ),
            Vec3(maxX, riverY, maxZ),
            Vec3(maxX, riverY, minZ),
            Vec3(minX, riverY, minZ),
            Vec3(0f, 1f, 0f),
            0f, 0f, 1f, 1f,
            0.09f, 0.38f, 0.48f,
        )

        // 18 monumental distant jagged snow-capped peaks framing the horizon
        val cx = (track.bounds.minX + track.bounds.maxX) * 0.5f
        val cz = (track.bounds.minZ + track.bounds.maxZ) * 0.5f
        val ringR = maxOf(track.bounds.maxX - track.bounds.minX, track.bounds.maxZ - track.bounds.minZ) * 0.78f + 220f
        val rng = Random(77)
        for (k in 0 until 18) {
            val ang = (k.toFloat() / 18f) * (PI * 2.0).toFloat()
            val dist = ringR + rng.nextFloat() * 180f
            val px = cx + cos(ang) * dist
            val pz = cz + sin(ang) * dist
            val h = 230f + rng.nextFloat() * 180f
            val rad = 160f + rng.nextFloat() * 110f
            mb.addCone(px, track.bounds.minY - 60f, pz, rad, h * 0.72f, segments = 7, 0.36f, 0.38f, 0.43f)
            mb.addCone(px, track.bounds.minY - 60f + h * 0.52f, pz, rad * 0.48f, h * 0.50f, segments = 7, 0.90f, 0.93f, 0.97f)
        }

        return mb.build()
    }

    private fun buildFoliageMesh(track: BuiltTrackData, stride: Int): GlMesh {
        val mb = MeshBuilder()
        val samples = track.samples
        val rng = Random(2026)
        val step = (4 * stride).coerceAtLeast(4)
        val riverY = Tracks.getRiverSurfaceY(track)

        var i = 0
        while (i < samples.size) {
            val sp = samples[i]
            if (Tracks.isFeatureAt(track.def, sp.t, TrackFeatureKind.TUNNEL) ||
                Tracks.isFeatureAt(track.def, sp.t, TrackFeatureKind.BRIDGE)
            ) {
                i += step
                continue
            }
            for (side in floatArrayOf(-1f, 1f)) {
                val dist = track.def.halfWidth + 8.5f + rng.nextFloat() * 42f
                val tx = sp.pos.x + sp.right.x * (side * dist)
                val tz = sp.pos.z + sp.right.z * (side * dist)
                val ts = Tracks.getMountainTerrainHeight(track, tx, tz)
                if (ts.height < riverY + 0.8f) continue
                val ty = ts.height - 1.1f
                val roll = rng.nextFloat()

                if (roll < 0.68f) {
                    val h = 8.2f + rng.nextFloat() * 7.2f
                    val r = 2.7f + rng.nextFloat() * 1.5f
                    val larch = rng.nextFloat() < 0.08f
                    // Anchored bark trunk
                    mb.addCylinderY(tx, ty, tz, 0.42f, 0.22f, h * 0.42f, segments = 6, 0.32f, 0.22f, 0.14f)
                    // 3-tier alpine spruce boughs with slight color variation
                    val cr = if (larch) 0.54f else 0.11f
                    val cg = if (larch) 0.38f else 0.26f
                    val cb = if (larch) 0.11f else 0.15f
                    mb.addCone(tx, ty + h * 0.22f, tz, r, h * 0.40f, segments = 8, cr, cg, cb)
                    mb.addCone(tx, ty + h * 0.44f, tz, r * 0.78f, h * 0.36f, segments = 8, cr * 1.12f, cg * 1.12f, cb * 1.1f)
                    mb.addCone(tx, ty + h * 0.65f, tz, r * 0.54f, h * 0.34f, segments = 7, cr * 1.24f, cg * 1.24f, cb * 1.15f)
                } else if (roll < 0.86f) {
                    val br = 1.4f + rng.nextFloat() * 2.4f
                    mb.addBox(tx, ty + br * 0.42f, tz, br * 1.45f, br * 0.85f, br * 1.2f, 0.44f, 0.46f, 0.48f, topScaleX = 0.65f, topScaleZ = 0.65f)
                } else {
                    // Low alpine bush/shrub cluster
                    val sr = 1.1f + rng.nextFloat() * 1.2f
                    mb.addCone(tx, ty + 0.6f, tz, sr, sr * 1.1f, segments = 6, 0.16f, 0.31f, 0.15f)
                }
            }
            i += step
        }
        return mb.build()
    }
}
