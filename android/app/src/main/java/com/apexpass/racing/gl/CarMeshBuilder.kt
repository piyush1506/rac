package com.apexpass.racing.gl

import com.apexpass.racing.core.BodyStyle
import com.apexpass.racing.core.CarId
import com.apexpass.racing.core.GameCatalog

class CarMeshBundle(
    val bodyMesh: GlMesh,
    val carbonMesh: GlMesh,
    val glassMesh: GlMesh,
    val wheelMesh: GlMesh,
    val headlightMesh: GlMesh,
    val taillightMesh: GlMesh,
    val flameMesh: GlMesh,
    val shadowMesh: GlMesh,
    val beamMesh: GlMesh,
    val wheelOffsets: List<FloatArray>, // [x, y, z, isFront]
) {
    fun release() {
        bodyMesh.release()
        carbonMesh.release()
        glassMesh.release()
        wheelMesh.release()
        headlightMesh.release()
        taillightMesh.release()
        flameMesh.release()
        shadowMesh.release()
        beamMesh.release()
    }
}

object CarMeshBuilder {
    fun build(carId: CarId): CarMeshBundle {
        val spec = GameCatalog.getCarSpec(carId)
        val style = spec.bodyStyle

        val width = when (style) {
            BodyStyle.HYPER -> 2.12f
            BodyStyle.EXOTIC -> 2.04f
            BodyStyle.RALLY -> 1.98f
            BodyStyle.COUPE -> 1.96f
        }
        val length = when (style) {
            BodyStyle.HYPER -> 4.78f
            BodyStyle.EXOTIC -> 4.52f
            BodyStyle.RALLY -> 4.30f
            BodyStyle.COUPE -> 4.56f
        }
        val cabinH = when (style) {
            BodyStyle.HYPER -> 0.44f
            BodyStyle.EXOTIC -> 0.48f
            BodyStyle.RALLY -> 0.62f
            BodyStyle.COUPE -> 0.52f
        }

        // 1. Clearcoat painted body hull
        val body = MeshBuilder()
        body.addBox(0f, 0.52f, 0f, width, 0.42f, length, topScaleX = 0.94f, topScaleZ = 0.96f)
        // Sculpted front hood wedge
        body.addBox(
            0f, 0.66f, length * 0.25f,
            width * 0.88f, 0.26f, length * 0.34f,
            topScaleX = 0.90f, topScaleZ = 0.72f, topOffsetZ = -0.14f,
        )
        // Rear deck & wide haunches
        body.addBox(
            0f, 0.72f, -length * 0.28f,
            width * 0.96f, 0.32f, length * 0.32f,
            topScaleX = 0.88f, topScaleZ = 0.76f, topOffsetZ = 0.08f,
        )
        // Roof cap
        body.addBox(
            0f, 0.72f + cabinH + 0.04f, -0.18f,
            width * 0.66f, 0.12f, length * 0.30f,
            topScaleX = 0.92f, topScaleZ = 0.88f,
        )
        // Fender flares
        val fz = length * 0.30f
        val rz = -length * 0.30f
        for (sx in floatArrayOf(-1f, 1f)) {
            body.addBox(sx * width * 0.48f, 0.56f, fz, 0.22f, 0.34f, 0.92f, topScaleX = 0.72f, topScaleZ = 0.82f)
            body.addBox(sx * width * 0.49f, 0.58f, rz, 0.24f, 0.36f, 0.98f, topScaleX = 0.72f, topScaleZ = 0.82f)
        }

        // 2. Carbon aero kit (splitter, canards, side scoops, multi-fin diffuser, twin-layer GT wing, quad exhausts)
        val carbon = MeshBuilder()
        // Front splitter + front center radiator intake grille
        carbon.addBox(0f, 0.22f, length * 0.48f, width * 1.05f, 0.08f, 0.58f)
        carbon.addBox(0f, 0.39f, length * 0.47f, width * 0.48f, 0.20f, 0.14f, r = 0.08f, g = 0.10f, b = 0.13f)
        // Hood louvers & center racing stripe
        carbon.addBox(0f, 0.78f, length * 0.24f, 0.28f, 0.04f, length * 0.30f, r = 0.12f, g = 0.14f, b = 0.18f)
        // Side skirts, canards, aero winglets, mid-engine scoops, mirrors
        for (sx in floatArrayOf(-1f, 1f)) {
            carbon.addBox(sx * width * 0.50f, 0.25f, 0f, 0.18f, 0.10f, length * 0.62f)
            carbon.addBox(sx * (width * 0.53f), 0.33f, -0.88f, 0.06f, 0.22f, 0.32f)
            carbon.addBox(sx * (width * 0.52f), 0.42f, length * 0.39f, 0.20f, 0.05f, 0.34f)
            carbon.addBox(sx * (width * 0.35f), 0.38f, length * 0.46f, 0.32f, 0.18f, 0.14f, r = 0.08f, g = 0.10f, b = 0.13f)
            carbon.addBox(sx * (width * 0.48f), 0.66f, -0.58f, 0.14f, 0.34f, 0.85f)
            carbon.addBox(sx * (width * 0.23f), 0.79f, length * 0.27f, 0.22f, 0.04f, 0.34f, r = 0.08f, g = 0.10f, b = 0.13f)
            carbon.addBox(sx * (width * 0.47f), 0.86f, 0.44f, 0.14f, 0.04f, 0.06f)
            carbon.addBox(sx * (width * 0.55f), 0.93f, 0.42f, 0.24f, 0.10f, 0.17f)
            // Rear brake vents beside taillight bar
            carbon.addBox(sx * (width * 0.32f), 0.50f, -length * 0.48f, 0.34f, 0.18f, 0.10f, r = 0.08f, g = 0.10f, b = 0.13f)
        }
        // Rear louvered engine bay slats & valve covers
        carbon.addBox(0f, 0.90f, -length * 0.24f, 0.68f, 0.18f, 0.82f, r = 0.36f, g = 0.40f, b = 0.46f)
        for (lv in 0 until 3) {
            carbon.addBox(0f, 1.00f - lv * 0.03f, -length * 0.18f - lv * 0.24f, 0.94f, 0.04f, 0.10f)
        }
        // Multi-fin aggressive rear diffuser
        carbon.addBox(0f, 0.26f, -length * 0.47f, width * 0.98f, 0.20f, 0.38f)
        for (fx in floatArrayOf(-0.54f, -0.27f, 0.27f, 0.54f)) {
            carbon.addBox(fx, 0.26f, -length * 0.49f, 0.04f, 0.22f, 0.38f)
        }
        // Quad burnt-titanium exhaust tips
        for (sx in floatArrayOf(-1f, 1f)) {
            for (ex in floatArrayOf(0.36f, 0.54f)) {
                carbon.addBox(sx * ex, 0.34f, -length * 0.50f, 0.12f, 0.12f, 0.22f, r = 0.58f, g = 0.77f, b = 0.99f)
            }
        }
        // Twin-layer swan-neck GT wing & pylons + hyper shark fin / rally roof scoop
        val wingH = when (style) {
            BodyStyle.HYPER -> 1.26f
            BodyStyle.RALLY -> 1.32f
            BodyStyle.EXOTIC -> 1.15f
            BodyStyle.COUPE -> 1.09f
        }
        carbon.addBox(-0.46f, (0.82f + wingH) * 0.5f, -length * 0.43f, 0.07f, wingH - 0.78f, 0.24f)
        carbon.addBox(0.46f, (0.82f + wingH) * 0.5f, -length * 0.43f, 0.07f, wingH - 0.78f, 0.24f)
        carbon.addBox(0f, wingH, -length * 0.45f, width * 1.04f, 0.05f, 0.40f)
        carbon.addBox(0f, wingH + 0.08f, -length * 0.48f, width * 1.0f, 0.04f, 0.18f)
        carbon.addBox(-width * 0.52f, wingH + 0.02f, -length * 0.45f, 0.05f, 0.30f, 0.48f)
        carbon.addBox(width * 0.52f, wingH + 0.02f, -length * 0.45f, 0.05f, 0.30f, 0.48f)
        if (style == BodyStyle.HYPER) {
            carbon.addBox(0f, 1.12f, -1.24f, 0.05f, 0.32f, 1.08f)
            carbon.addBox(0f, 0.72f + cabinH + 0.14f, -0.58f, 0.32f, 0.12f, 0.44f)
        }
        if (style == BodyStyle.RALLY) {
            carbon.addBox(0f, 0.86f, 1.16f, 0.48f, 0.11f, 0.54f)
            carbon.addBox(0f, 0.72f + cabinH + 0.12f, -0.22f, 0.28f, 0.10f, 0.38f)
        }

        // 3. Tinted glass canopy
        val glass = MeshBuilder()
        glass.addBox(
            0f, 0.72f + cabinH * 0.52f, -0.04f,
            width * 0.78f, cabinH, length * 0.48f,
            topScaleX = 0.82f, topScaleZ = 0.62f, topOffsetZ = -0.14f,
        )

        // 4. Forged 10-spoke alloy wheel + tire + rotor + painted caliper + center-lock nut
        val wheel = MeshBuilder()
        wheel.addCylinderX(0f, 0f, 0f, 0.365f, 0.31f, segments = 20, r = 0.09f, g = 0.10f, b = 0.12f)
        wheel.addCylinderX(0f, 0f, 0f, 0.25f, 0.325f, segments = 16, r = 0.68f, g = 0.72f, b = 0.78f)
        wheel.addBox(0f, 0f, 0f, 0.345f, 0.45f, 0.045f, r = 0.84f, g = 0.87f, b = 0.92f)
        wheel.addBox(0f, 0f, 0f, 0.345f, 0.045f, 0.45f, r = 0.84f, g = 0.87f, b = 0.92f)
        wheel.addCylinderX(0f, 0f, 0f, 0.075f, 0.36f, segments = 10, r = 0.96f, g = 0.62f, b = 0.05f)
        // Brake caliper accent
        val calR = if (style == BodyStyle.HYPER) 0.05f else 0.94f
        val calG = if (style == BodyStyle.HYPER) 0.72f else 0.22f
        val calB = if (style == BodyStyle.HYPER) 0.85f else 0.22f
        wheel.addBox(0f, 0.14f, 0.09f, 0.27f, 0.12f, 0.14f, r = calR, g = calG, b = calB)

        // 5. Blade LED headlights + lower DRL fangs
        val hl = MeshBuilder()
        hl.addBox(-width * 0.34f, 0.62f, length * 0.49f, 0.44f, 0.08f, 0.10f, r = 1f, g = 0.98f, b = 0.90f)
        hl.addBox(width * 0.34f, 0.62f, length * 0.49f, 0.44f, 0.08f, 0.10f, r = 1f, g = 0.98f, b = 0.90f)
        hl.addBox(-width * 0.35f, 0.48f, length * 0.49f, 0.22f, 0.04f, 0.08f, r = 0.88f, g = 0.96f, b = 1f)
        hl.addBox(width * 0.35f, 0.48f, length * 0.49f, 0.22f, 0.04f, 0.08f, r = 0.88f, g = 0.96f, b = 1f)

        // 6. Full-width LED taillight strip + central F1 diffuser brake strobe
        val tl = MeshBuilder()
        tl.addBox(0f, 0.70f, -length * 0.50f, width * 0.84f, 0.08f, 0.08f, r = 1f, g = 0.15f, b = 0.15f)
        tl.addBox(0f, 0.28f, -length * 0.51f, 0.14f, 0.10f, 0.06f, r = 1f, g = 0.12f, b = 0.12f)

        // 7. Twin cyan Nitro exhaust flame cones
        val flame = MeshBuilder()
        flame.addCone(-0.45f, 0f, 0f, 0.16f, 1.55f, segments = 8, r = 0.12f, g = 0.88f, b = 1f)
        flame.addCone(0.45f, 0f, 0f, 0.16f, 1.55f, segments = 8, r = 0.12f, g = 0.88f, b = 1f)

        // 8. Grounded under-car contact shadow decal (CCW upward-facing for GL_BACK culling)
        val shadow = MeshBuilder()
        val sw = width * 0.62f
        val sl = length * 0.56f
        shadow.addQuad(
            com.apexpass.racing.core.Vec3(-sw, 0.045f, -sl),
            com.apexpass.racing.core.Vec3(-sw, 0.045f, sl),
            com.apexpass.racing.core.Vec3(sw, 0.045f, sl),
            com.apexpass.racing.core.Vec3(sw, 0.045f, -sl),
            com.apexpass.racing.core.Vec3(0f, 1f, 0f),
            0f, 0f, 1f, 1f, 0.02f, 0.03f, 0.04f,
        )

        // 9. Twin additive headlight ground projection cones (CCW upward-facing, flush on road)
        val beam = MeshBuilder()
        for (sx in floatArrayOf(-1f, 1f)) {
            val ox = sx * width * 0.34f
            beam.addQuad(
                com.apexpass.racing.core.Vec3(ox - 0.20f, 0.06f, length * 0.52f),
                com.apexpass.racing.core.Vec3(ox - 1.85f, 0.06f, length * 0.52f + 14f),
                com.apexpass.racing.core.Vec3(ox + 1.85f, 0.06f, length * 0.52f + 14f),
                com.apexpass.racing.core.Vec3(ox + 0.20f, 0.06f, length * 0.52f),
                com.apexpass.racing.core.Vec3(0f, 1f, 0f),
                0f, 0f, 1f, 1f, 1f, 0.96f, 0.85f,
            )
        }

        val wx = width * 0.51f
        val wheelOffsets = listOf(
            floatArrayOf(-wx, 0.36f, fz, 1f),
            floatArrayOf(wx, 0.36f, fz, 1f),
            floatArrayOf(-wx, 0.36f, rz, 0f),
            floatArrayOf(wx, 0.36f, rz, 0f),
        )

        return CarMeshBundle(
            bodyMesh = body.build(),
            carbonMesh = carbon.build(),
            glassMesh = glass.build(),
            wheelMesh = wheel.build(),
            headlightMesh = hl.build(),
            taillightMesh = tl.build(),
            flameMesh = flame.build(),
            shadowMesh = shadow.build(),
            beamMesh = beam.build(),
            wheelOffsets = wheelOffsets,
        )
    }
}
