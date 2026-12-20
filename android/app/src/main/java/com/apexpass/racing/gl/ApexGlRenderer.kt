package com.apexpass.racing.gl

import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import com.apexpass.racing.core.AppScreen
import com.apexpass.racing.core.CameraMode
import com.apexpass.racing.core.CarId
import com.apexpass.racing.core.GameCatalog
import com.apexpass.racing.core.QualityPreset
import com.apexpass.racing.core.TimeOfDay
import com.apexpass.racing.core.TrackId
import com.apexpass.racing.core.hexToLinearRgb
import com.apexpass.racing.engine.ActiveCarEntity
import com.apexpass.racing.engine.RaceSimulation
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

class ApexGlRenderer(
    private val sim: RaceSimulation,
    private val onHudTick: (fps: Int) -> Unit,
) : GLSurfaceView.Renderer {

    @Volatile var timeOfDay: TimeOfDay = TimeOfDay.SUNSET
    @Volatile var quality: QualityPreset = QualityPreset.HIGH
    @Volatile var cameraMode: CameraMode = CameraMode.CHASE
    @Volatile private var rebuildWorldFlag = false
    @Volatile private var rebuildShadowFlag = false
    @Volatile private var pendingTrackId: TrackId = TrackId.SUMMIT_PASS

    private var pbrProg = 0
    private var shadowProg = 0
    private var skyProg = 0
    private var particleProg = 0

    private var textures: PbrTextureSet? = null
    private var world: MountainWorldBundle? = null
    private var builtTrackId: TrackId? = null
    private var builtFoliageStride: Int = -1
    private val carMeshes = HashMap<CarId, CarMeshBundle>()
    private var skyMesh: GlMesh? = null

    private var shadowFbo = 0
    private var shadowTex = 0
    private var currentShadowSize = 0

    private var particleVao = 0
    private var particleVbo = 0
    private lateinit var particleFloatBuf: FloatBuffer
    private val particleFloats = FloatArray(440 * 8) // x,y,z,size,r,g,b,a

    private var viewW = 1280
    private var viewH = 720

    private val projMat = FloatArray(16)
    private val viewMat = FloatArray(16)
    private val viewProjMat = FloatArray(16)
    private val viewNoTrans = FloatArray(16)
    private val viewProjNoTrans = FloatArray(16)
    private val lightProjMat = FloatArray(16)
    private val lightViewMat = FloatArray(16)
    private val lightViewProjMat = FloatArray(16)
    private val modelMat = FloatArray(16)
    private val wheelMat = FloatArray(16)
    private val normalMat = FloatArray(9)
    private val identityMat = FloatArray(16).apply { Matrix.setIdentityM(this, 0) }
    private val identityNormal = floatArrayOf(1f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 1f)

    // Smooth camera state
    private var camX = 0f
    private var camY = 12f
    private var camZ = 10f
    private var camFov = 62f
    private var garageAngle = 0.65f

    private var lastFrameNs = 0L
    private var fpsAccumSec = 0f
    private var fpsFrames = 0
    private var currentFps = 60
    private var hudEmitTimer = 0f

    // Cached PBR uniform locations
    private var uModel = 0
    private var uNormalMat = 0
    private var uViewProj = 0
    private var uLightViewProj = 0
    private var uCamPos = 0
    private var uBaseColor = 0
    private var uMetallic = 0
    private var uRoughness = 0
    private var uClearcoat = 0
    private var uClearcoatRoughness = 0
    private var uEmissive = 0
    private var uAlpha = 0
    private var uUvScaleX = 0
    private var uUvScaleY = 0
    private var uUseAlbedoMap = 0
    private var uUseNormalMap = 0
    private var uUseRoughnessMap = 0
    private var uEnableNormalQuality = 0
    private var uEnableClearcoatQuality = 0
    private var uEnableReflections = 0
    private var uAlbedoMap = 0
    private var uNormalMap = 0
    private var uRoughnessMap = 0
    private var uShadowMap = 0
    private var uShadowEnabled = 0
    private var uShadowPcf = 0
    private var uShadowTexel = 0
    private var uSunDir = 0
    private var uSunColor = 0
    private var uSunIntensity = 0
    private var uHemiSky = 0
    private var uHemiGround = 0
    private var uHemiIntensity = 0
    private var uRimColor = 0
    private var uRimIntensity = 0
    private var uSkyTop = 0
    private var uSkyHorizon = 0
    private var uFogColor = 0
    private var uFogDensity = 0
    private var uExposure = 0
    private var uHeadlightPos = 0
    private var uHeadlightDir = 0
    private var uHeadlightStrength = 0

    fun requestTrackRebuild(trackId: TrackId) {
        pendingTrackId = trackId
        rebuildWorldFlag = true
    }

    fun requestQualityChange(preset: QualityPreset) {
        val prev = quality
        quality = preset
        if (prev.shadowMapSize != preset.shadowMapSize) rebuildShadowFlag = true
        if (prev.foliageStride != preset.foliageStride) rebuildWorldFlag = true
    }

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)
        GLES30.glDepthFunc(GLES30.GL_LEQUAL)
        GLES30.glEnable(GLES30.GL_CULL_FACE)
        GLES30.glCullFace(GLES30.GL_BACK)

        pbrProg = Shaders.linkProgram(Shaders.PBR_VERT, Shaders.PBR_FRAG, "pbr")
        shadowProg = Shaders.linkProgram(Shaders.SHADOW_VERT, Shaders.SHADOW_FRAG, "shadow")
        skyProg = Shaders.linkProgram(Shaders.SKY_VERT, Shaders.SKY_FRAG, "sky")
        particleProg = Shaders.linkProgram(Shaders.PARTICLE_VERT, Shaders.PARTICLE_FRAG, "particle")
        cachePbrUniforms()

        textures = ProceduralTextures.createAll(quality.anisotropy)
        for (id in CarId.entries) {
            carMeshes[id] = CarMeshBuilder.build(id)
        }
        skyMesh = buildSkyCube()
        initParticleBuffer()
        ensureShadowFbo(quality.shadowMapSize)

        pendingTrackId = sim.track.def.id
        rebuildWorldNow()
        lastFrameNs = System.nanoTime()
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        viewW = width.coerceAtLeast(1)
        viewH = height.coerceAtLeast(1)
        GLES30.glViewport(0, 0, viewW, viewH)
    }

    override fun onDrawFrame(gl: GL10?) {
        val nowNs = System.nanoTime()
        val dt = ((nowNs - lastFrameNs) / 1_000_000_000f).coerceIn(0.001f, 0.05f)
        lastFrameNs = nowNs

        fpsAccumSec += dt
        fpsFrames++
        if (fpsAccumSec >= 0.5f) {
            currentFps = (fpsFrames / fpsAccumSec).toInt().coerceIn(1, 120)
            fpsAccumSec = 0f
            fpsFrames = 0
        }

        val q = quality
        if (rebuildWorldFlag || builtTrackId != sim.track.def.id || builtFoliageStride != q.foliageStride) {
            pendingTrackId = sim.track.def.id
            rebuildWorldNow()
            rebuildWorldFlag = false
        }
        if (rebuildShadowFlag) {
            ensureShadowFbo(q.shadowMapSize)
            rebuildShadowFlag = false
        }

        sim.step(dt, q.maxParticles)

        val tod = GameCatalog.getTimePreset(timeOfDay)
        updateCamera(dt)

        // 1. Directional shadow map pass (skipped cleanly on LOW tier)
        if (q.shadowMapSize > 0 && shadowFbo != 0) {
            renderShadowPass(tod, q.shadowMapSize)
        } else {
            Matrix.setIdentityM(lightViewProjMat, 0)
        }

        // 2. Main PBR frame pass
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
        GLES30.glViewport(0, 0, viewW, viewH)
        GLES30.glClearColor(tod.fogColor[0], tod.fogColor[1], tod.fogColor[2], 1f)
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT)

        val aspect = viewW.toFloat() / viewH.toFloat()
        Matrix.perspectiveM(projMat, 0, camFov, aspect, 0.35f, q.drawDistance)
        Matrix.multiplyMM(viewProjMat, 0, projMat, 0, viewMat, 0)

        // Copy view without translation for skybox
        System.arraycopy(viewMat, 0, viewNoTrans, 0, 16)
        viewNoTrans[12] = 0f; viewNoTrans[13] = 0f; viewNoTrans[14] = 0f
        Matrix.multiplyMM(viewProjNoTrans, 0, projMat, 0, viewNoTrans, 0)

        renderWorld(tod, q)
        renderCars(tod, q)
        renderSkyDome(tod)
        renderParticles(q.maxParticles)

        hudEmitTimer += dt
        if (hudEmitTimer >= 0.033f) {
            hudEmitTimer = 0f
            onHudTick(currentFps)
        }
    }

    private fun updateCamera(dt: Float) {
        val p = sim.player
        val targetFov = when {
            sim.screen == AppScreen.GARAGE -> 50f
            p.nitroActive -> 78f
            cameraMode == CameraMode.HOOD -> 72f
            cameraMode == CameraMode.COCKPIT -> 68f
            else -> 62f + (p.speedMs / 85f).coerceIn(0f, 1f) * 9f
        }
        camFov += (targetFov - camFov) * (dt * 7f).coerceAtMost(1f)

        val fx = sin(p.heading)
        val fz = cos(p.heading)
        val rx = cos(p.heading)
        val rz = -sin(p.heading)

        if (sim.screen == AppScreen.GARAGE) {
            garageAngle += dt * 0.28f
            val dist = 7.4f
            val tx = p.x + cos(garageAngle) * dist
            val tz = p.z + sin(garageAngle) * dist
            val ty = p.y + 2.55f
            camX += (tx - camX) * (dt * 6f).coerceAtMost(1f)
            camY += (ty - camY) * (dt * 6f).coerceAtMost(1f)
            camZ += (tz - camZ) * (dt * 6f).coerceAtMost(1f)
            Matrix.setLookAtM(viewMat, 0, camX, camY, camZ, p.x, p.y + 0.95f, p.z, 0f, 1f, 0f)
            return
        }

        when (cameraMode) {
            CameraMode.CHASE -> {
                val dist = if (p.nitroActive) 8.4f else 7.6f
                val tx = p.x - fx * dist
                val tz = p.z - fz * dist
                val ty = p.y + 3.05f - sin(p.pitch) * 1.4f
                val k = (dt * 10f).coerceAtMost(1f)
                camX += (tx - camX) * k
                camY += (ty - camY) * k
                camZ += (tz - camZ) * k
                val bankUpX = -rx * p.roll * 0.85f
                Matrix.setLookAtM(
                    viewMat, 0,
                    camX, camY, camZ,
                    p.x + fx * 10f, p.y + 1.25f + sin(p.pitch) * 5f, p.z + fz * 10f,
                    bankUpX, 1f, rz * p.roll * 0.85f,
                )
            }
            CameraMode.COCKPIT -> {
                camX = p.x + fx * 0.28f
                camY = p.y + 1.18f
                camZ = p.z + fz * 0.28f
                Matrix.setLookAtM(
                    viewMat, 0,
                    camX, camY, camZ,
                    p.x + fx * 28f, p.y + 1.05f + sin(p.pitch) * 16f, p.z + fz * 28f,
                    -rx * p.roll * 0.5f, 1f, rz * p.roll * 0.5f,
                )
            }
            CameraMode.HOOD -> {
                camX = p.x + fx * 1.35f
                camY = p.y + 1.04f
                camZ = p.z + fz * 1.35f
                Matrix.setLookAtM(
                    viewMat, 0,
                    camX, camY, camZ,
                    p.x + fx * 30f, p.y + 0.92f + sin(p.pitch) * 16f, p.z + fz * 30f,
                    -rx * p.roll * 0.4f, 1f, rz * p.roll * 0.4f,
                )
            }
        }
    }

    private fun renderShadowPass(tod: com.apexpass.racing.core.TimeOfDayPreset, size: Int) {
        val p = sim.player
        val sLen = kotlin.math.sqrt(
            tod.sunDir[0] * tod.sunDir[0] + tod.sunDir[1] * tod.sunDir[1] + tod.sunDir[2] * tod.sunDir[2]
        ).coerceAtLeast(1f)
        val dx = tod.sunDir[0] / sLen
        val dy = tod.sunDir[1] / sLen
        val dz = tod.sunDir[2] / sLen

        val ortho = 70f
        Matrix.orthoM(lightProjMat, 0, -ortho, ortho, -ortho, ortho, 10f, 360f)
        Matrix.setLookAtM(
            lightViewMat, 0,
            p.x + dx * 120f, p.y + dy * 120f, p.z + dz * 120f,
            p.x, p.y, p.z,
            0f, 1f, 0f,
        )
        Matrix.multiplyMM(lightViewProjMat, 0, lightProjMat, 0, lightViewMat, 0)

        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, shadowFbo)
        GLES30.glViewport(0, 0, size, size)
        GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT)
        GLES30.glUseProgram(shadowProg)
        val locLvp = GLES30.glGetUniformLocation(shadowProg, "uLightViewProj")
        val locM = GLES30.glGetUniformLocation(shadowProg, "uModel")
        GLES30.glUniformMatrix4fv(locLvp, 1, false, lightViewProjMat, 0)

        world?.let { w ->
            GLES30.glUniformMatrix4fv(locM, 1, false, identityMat, 0)
            w.guardrailMesh.draw()
            w.tunnelMesh.draw()
            w.bridgeMesh.draw()
            w.foliageMesh.draw()
        }

        for (c in sim.cars) {
            val bundle = carMeshes[c.carId] ?: continue
            buildCarModelMatrix(c, modelMat)
            GLES30.glUniformMatrix4fv(locM, 1, false, modelMat, 0)
            bundle.bodyMesh.draw()
            bundle.carbonMesh.draw()
        }
    }

    private fun renderWorld(tod: com.apexpass.racing.core.TimeOfDayPreset, q: QualityPreset) {
        val w = world ?: return
        val tex = textures ?: return
        val p = sim.player

        GLES30.glUseProgram(pbrProg)
        GLES30.glUniformMatrix4fv(uViewProj, 1, false, viewProjMat, 0)
        GLES30.glUniformMatrix4fv(uLightViewProj, 1, false, lightViewProjMat, 0)
        GLES30.glUniform3f(uCamPos, camX, camY, camZ)
        GLES30.glUniform3fv(uSunDir, 1, tod.sunDir, 0)
        GLES30.glUniform3fv(uSunColor, 1, tod.sunColor, 0)
        GLES30.glUniform1f(uSunIntensity, tod.sunIntensity)
        GLES30.glUniform3fv(uHemiSky, 1, tod.hemiSky, 0)
        GLES30.glUniform3fv(uHemiGround, 1, tod.hemiGround, 0)
        GLES30.glUniform1f(uHemiIntensity, tod.hemiIntensity)
        GLES30.glUniform3fv(uRimColor, 1, tod.rimColor, 0)
        GLES30.glUniform1f(uRimIntensity, tod.rimIntensity)
        GLES30.glUniform3fv(uSkyTop, 1, tod.skyTop, 0)
        GLES30.glUniform3fv(uSkyHorizon, 1, tod.skyHorizon, 0)
        GLES30.glUniform3fv(uFogColor, 1, tod.fogColor, 0)
        GLES30.glUniform1f(uFogDensity, tod.fogDensity)
        GLES30.glUniform1f(uExposure, tod.exposure)

        val fx = sin(p.heading); val fz = cos(p.heading)
        GLES30.glUniform3f(uHeadlightPos, p.x + fx * 2.1f, p.y + 0.9f, p.z + fz * 2.1f)
        GLES30.glUniform3f(uHeadlightDir, fx, sin(p.pitch) - 0.08f, fz)
        GLES30.glUniform1f(uHeadlightStrength, tod.headlightAlpha * 4.5f)

        GLES30.glUniform1i(uEnableNormalQuality, if (q.enableNormalMaps) 1 else 0)
        GLES30.glUniform1i(uEnableClearcoatQuality, if (q.enableClearcoat) 1 else 0)
        GLES30.glUniform1i(uEnableReflections, if (q.enableReflections) 1 else 0)

        val hasShadow = q.shadowMapSize > 0 && shadowTex != 0
        GLES30.glUniform1i(uShadowEnabled, if (hasShadow) 1 else 0)
        GLES30.glUniform1i(uShadowPcf, if (q.pcfShadows) 1 else 0)
        GLES30.glUniform1f(uShadowTexel, if (hasShadow) 1f / q.shadowMapSize else 1f)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE3)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, shadowTex)
        GLES30.glUniform1i(uShadowMap, 3)

        GLES30.glUniformMatrix4fv(uModel, 1, false, identityMat, 0)
        GLES30.glUniformMatrix3fv(uNormalMat, 1, false, identityNormal, 0)
        GLES30.glUniform1f(uAlpha, 1f)
        GLES30.glUniform3f(uEmissive, 0f, 0f, 0f)
        GLES30.glUniform1f(uClearcoat, 0f)
        GLES30.glUniform1f(uClearcoatRoughness, 0.2f)

        // Asphalt road
        bindTex(0, tex.asphaltAlbedo, uAlbedoMap, uUseAlbedoMap, true)
        bindTex(1, tex.asphaltNormal, uNormalMap, uUseNormalMap, true)
        bindTex(2, tex.asphaltRoughness, uRoughnessMap, uUseRoughnessMap, true)
        GLES30.glUniform3f(uBaseColor, 1f, 1f, 1f)
        GLES30.glUniform1f(uMetallic, 0.08f)
        GLES30.glUniform1f(uRoughness, 0.56f)
        GLES30.glUniform1f(uUvScaleX, 1f); GLES30.glUniform1f(uUvScaleY, 1f)
        w.roadMesh.draw()

        // Apex curbs
        bindTex(0, tex.curbAlbedo, uAlbedoMap, uUseAlbedoMap, true)
        GLES30.glUniform1i(uUseNormalMap, 0)
        GLES30.glUniform1i(uUseRoughnessMap, 0)
        GLES30.glUniform1f(uRoughness, 0.72f)
        w.curbMesh.draw()

        // Mountain terrain with rock albedo + normal
        bindTex(0, tex.rockAlbedo, uAlbedoMap, uUseAlbedoMap, true)
        bindTex(1, tex.rockNormal, uNormalMap, uUseNormalMap, true)
        GLES30.glUniform1f(uMetallic, 0.02f)
        GLES30.glUniform1f(uRoughness, 0.88f)
        w.terrainMesh.draw()

        // Tunnel walls
        GLES30.glUniform3f(uBaseColor, 0.65f, 0.63f, 0.60f)
        w.tunnelMesh.draw()

        // Guardrails & steel posts
        GLES30.glUniform1i(uUseAlbedoMap, 0)
        GLES30.glUniform1i(uUseNormalMap, 0)
        GLES30.glUniform3f(uBaseColor, 1f, 1f, 1f)
        GLES30.glUniform1f(uMetallic, 0.72f)
        GLES30.glUniform1f(uRoughness, 0.34f)
        w.guardrailMesh.draw()

        // Suspension bridge concrete piers & pylons
        GLES30.glUniform1f(uMetallic, 0.08f)
        GLES30.glUniform1f(uRoughness, 0.78f)
        w.bridgeMesh.draw()

        // Alpine pines & boulders
        GLES30.glUniform1f(uMetallic, 0.0f)
        GLES30.glUniform1f(uRoughness, 0.86f)
        w.foliageMesh.draw()

        // Start/Finish checkered gantry banner
        bindTex(0, tex.bannerAlbedo, uAlbedoMap, uUseAlbedoMap, true)
        GLES30.glUniform1f(uRoughness, 0.45f)
        GLES30.glUniform3f(uEmissive, 0.14f, 0.10f, 0.04f)
        w.bannerMesh.draw()

        // Emissive street lamps & tunnel amber strips
        GLES30.glUniform1i(uUseAlbedoMap, 0)
        val g = tod.lampGlow * 1.4f
        GLES30.glUniform3f(uEmissive, 1.0f * g, 0.78f * g, 0.42f * g)
        w.lampEmissiveMesh.draw()
        GLES30.glUniform3f(uEmissive, 1.4f, 0.78f, 0.24f)
        w.tunnelEmissiveMesh.draw()
        GLES30.glUniform3f(uEmissive, 0f, 0f, 0f)
    }

    private fun renderCars(tod: com.apexpass.racing.core.TimeOfDayPreset, q: QualityPreset) {
        val tex = textures ?: return
        GLES30.glUseProgram(pbrProg)
        GLES30.glUniform1i(uUseNormalMap, 0)
        GLES30.glUniform1i(uUseRoughnessMap, 0)

        for (c in sim.cars) {
            val bundle = carMeshes[c.carId] ?: continue
            // Hide own exterior hull in Hood view for clean unobstructed road view
            if (c.isPlayer && sim.screen == AppScreen.RACING && cameraMode == CameraMode.HOOD) continue

            buildCarModelMatrix(c, modelMat)
            computeNormalMatrix(modelMat, normalMat)
            GLES30.glUniformMatrix4fv(uModel, 1, false, modelMat, 0)
            GLES30.glUniformMatrix3fv(uNormalMat, 1, false, normalMat, 0)

            // 1. Metallic clearcoat body paint
            val paintRgb = hexToLinearRgb(c.paintHex)
            GLES30.glUniform1i(uUseAlbedoMap, 0)
            GLES30.glUniform3fv(uBaseColor, 1, paintRgb, 0)
            GLES30.glUniform1f(uMetallic, 0.78f)
            GLES30.glUniform1f(uRoughness, 0.22f)
            GLES30.glUniform1f(uClearcoat, 1.0f)
            GLES30.glUniform1f(uClearcoatRoughness, 0.06f)
            GLES30.glUniform3f(uEmissive, 0f, 0f, 0f)
            GLES30.glUniform1f(uAlpha, 1f)
            bundle.bodyMesh.draw()

            // 2. Carbon fiber aero kit
            bindTex(0, tex.carbonAlbedo, uAlbedoMap, uUseAlbedoMap, true)
            GLES30.glUniform3f(uBaseColor, 0.85f, 0.88f, 0.92f)
            GLES30.glUniform1f(uMetallic, 0.35f)
            GLES30.glUniform1f(uRoughness, 0.32f)
            GLES30.glUniform1f(uClearcoat, 0.6f)
            GLES30.glUniform1f(uUvScaleX, 4f); GLES30.glUniform1f(uUvScaleY, 4f)
            bundle.carbonMesh.draw()
            GLES30.glUniform1f(uUvScaleX, 1f); GLES30.glUniform1f(uUvScaleY, 1f)

            // 3. Tinted glass canopy
            GLES30.glUniform1i(uUseAlbedoMap, 0)
            GLES30.glUniform3f(uBaseColor, 0.05f, 0.08f, 0.12f)
            GLES30.glUniform1f(uMetallic, 0.2f)
            GLES30.glUniform1f(uRoughness, 0.08f)
            GLES30.glUniform1f(uClearcoat, 1.0f)
            bundle.glassMesh.draw()

            // 4. Emissive headlights & brake-reactive taillights
            val hlBoost = 0.8f + tod.headlightAlpha * 3.8f
            GLES30.glUniform3f(uEmissive, hlBoost, hlBoost * 0.96f, hlBoost * 0.85f)
            bundle.headlightMesh.draw()
            val tlBoost = if (c.braking) 3.6f else 1.2f
            GLES30.glUniform3f(uEmissive, tlBoost, 0.08f, 0.06f)
            bundle.taillightMesh.draw()
            GLES30.glUniform3f(uEmissive, 0f, 0f, 0f)

            // 5. Four spinning & steering wheels
            GLES30.glUniform3f(uBaseColor, 1f, 1f, 1f)
            GLES30.glUniform1f(uMetallic, 0.45f)
            GLES30.glUniform1f(uRoughness, 0.42f)
            GLES30.glUniform1f(uClearcoat, 0f)
            val spinDeg = Math.toDegrees(c.wheelSpin.toDouble()).toFloat()
            val steerDeg = Math.toDegrees((-c.steerVisual * 0.42f).toDouble()).toFloat()
            for (wo in bundle.wheelOffsets) {
                System.arraycopy(modelMat, 0, wheelMat, 0, 16)
                Matrix.translateM(wheelMat, 0, wo[0], wo[1], wo[2])
                if (wo[3] > 0.5f) Matrix.rotateM(wheelMat, 0, steerDeg, 0f, 1f, 0f)
                Matrix.rotateM(wheelMat, 0, spinDeg, 1f, 0f, 0f)
                computeNormalMatrix(wheelMat, normalMat)
                GLES30.glUniformMatrix4fv(uModel, 1, false, wheelMat, 0)
                GLES30.glUniformMatrix3fv(uNormalMat, 1, false, normalMat, 0)
                bundle.wheelMesh.draw()
            }

            // 6. Twin cyan Nitro exhaust flames
            if (c.nitroActive) {
                System.arraycopy(modelMat, 0, wheelMat, 0, 16)
                Matrix.translateM(wheelMat, 0, 0f, 0.30f, -2.30f)
                Matrix.rotateM(wheelMat, 0, -90f, 1f, 0f, 0f)
                val pulse = 0.85f + sin(System.nanoTime() * 0.00000004).toFloat() * 0.25f
                Matrix.scaleM(wheelMat, 0, 1f, pulse, 1f)
                GLES30.glUniformMatrix4fv(uModel, 1, false, wheelMat, 0)
                GLES30.glUniform3f(uEmissive, 0.25f, 2.2f, 3.2f)
                bundle.flameMesh.draw()
                GLES30.glUniform3f(uEmissive, 0f, 0f, 0f)
            }

            // 7. Grounded contact shadow decal & volumetric headlight road cones
            GLES30.glUniformMatrix4fv(uModel, 1, false, modelMat, 0)
            GLES30.glEnable(GLES30.GL_BLEND)
            GLES30.glDepthMask(false)
            GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA)
            GLES30.glUniform1f(uAlpha, 0.56f)
            GLES30.glUniform3f(uBaseColor, 0f, 0f, 0f)
            GLES30.glUniform3f(uEmissive, 0f, 0f, 0f)
            bundle.shadowMesh.draw()

            if (tod.headlightAlpha > 0.12f) {
                GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE)
                GLES30.glUniform1f(uAlpha, tod.headlightAlpha * 0.20f)
                GLES30.glUniform3f(uEmissive, 0.85f, 0.9f, 1.0f)
                bundle.beamMesh.draw()
                GLES30.glUniform3f(uEmissive, 0f, 0f, 0f)
            }
            GLES30.glUniform1f(uAlpha, 1f)
            GLES30.glDepthMask(true)
            GLES30.glDisable(GLES30.GL_BLEND)
        }
    }

    private fun renderSkyDome(tod: com.apexpass.racing.core.TimeOfDayPreset) {
        val mesh = skyMesh ?: return
        GLES30.glDisable(GLES30.GL_CULL_FACE)
        GLES30.glUseProgram(skyProg)
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(skyProg, "uViewProjNoTrans"), 1, false, viewProjNoTrans, 0)
        GLES30.glUniform3fv(GLES30.glGetUniformLocation(skyProg, "uSkyTop"), 1, tod.skyTop, 0)
        GLES30.glUniform3fv(GLES30.glGetUniformLocation(skyProg, "uSkyHorizon"), 1, tod.skyHorizon, 0)
        GLES30.glUniform3fv(GLES30.glGetUniformLocation(skyProg, "uSunDir"), 1, tod.sunDir, 0)
        GLES30.glUniform3fv(GLES30.glGetUniformLocation(skyProg, "uSunColor"), 1, tod.sunColor, 0)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(skyProg, "uShowStars"), if (tod.showStars) 1f else 0f)
        mesh.draw()
        GLES30.glEnable(GLES30.GL_CULL_FACE)
    }

    private fun renderParticles(maxParticles: Int) {
        val tex = textures ?: return
        var count = 0
        val cap = maxParticles.coerceAtMost(sim.particles.size)
        for (i in 0 until cap) {
            val p = sim.particles[i]
            if (!p.active) continue
            val lifeFrac = (p.life / p.maxLife).coerceIn(0f, 1f)
            val o = count * 8
            particleFloats[o] = p.x
            particleFloats[o + 1] = p.y
            particleFloats[o + 2] = p.z
            particleFloats[o + 3] = p.size * (1.2f - lifeFrac * 0.35f)
            particleFloats[o + 4] = p.r
            particleFloats[o + 5] = p.g
            particleFloats[o + 6] = p.b
            particleFloats[o + 7] = p.a * lifeFrac
            count++
        }
        if (count == 0) return

        particleFloatBuf.position(0)
        particleFloatBuf.put(particleFloats, 0, count * 8)
        particleFloatBuf.position(0)

        GLES30.glEnable(GLES30.GL_BLEND)
        GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA)
        GLES30.glDepthMask(false)

        GLES30.glUseProgram(particleProg)
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(particleProg, "uViewProj"), 1, false, viewProjMat, 0)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(particleProg, "uPointScale"), viewH * 0.72f)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex.smokeSprite)
        GLES30.glUniform1i(GLES30.glGetUniformLocation(particleProg, "uSprite"), 0)

        GLES30.glBindVertexArray(particleVao)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, particleVbo)
        GLES30.glBufferSubData(GLES30.GL_ARRAY_BUFFER, 0, count * 8 * 4, particleFloatBuf)
        GLES30.glDrawArrays(GLES30.GL_POINTS, 0, count)
        GLES30.glBindVertexArray(0)

        GLES30.glDepthMask(true)
        GLES30.glDisable(GLES30.GL_BLEND)
    }

    private fun buildCarModelMatrix(c: ActiveCarEntity, out: FloatArray) {
        Matrix.setIdentityM(out, 0)
        Matrix.translateM(out, 0, c.x, c.y, c.z)
        Matrix.rotateM(out, 0, Math.toDegrees(c.heading.toDouble()).toFloat(), 0f, 1f, 0f)
        Matrix.rotateM(out, 0, Math.toDegrees((-c.pitch).toDouble()).toFloat(), 1f, 0f, 0f)
        Matrix.rotateM(out, 0, Math.toDegrees(c.roll.toDouble()).toFloat(), 0f, 0f, 1f)
    }

    private fun computeNormalMatrix(m: FloatArray, out: FloatArray) {
        out[0] = m[0]; out[1] = m[1]; out[2] = m[2]
        out[3] = m[4]; out[4] = m[5]; out[5] = m[6]
        out[6] = m[8]; out[7] = m[9]; out[8] = m[10]
    }

    private fun bindTex(unit: Int, texId: Int, samplerLoc: Int, flagLoc: Int, enabled: Boolean) {
        if (!enabled || texId == 0) {
            GLES30.glUniform1i(flagLoc, 0)
            return
        }
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + unit)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texId)
        GLES30.glUniform1i(samplerLoc, unit)
        GLES30.glUniform1i(flagLoc, 1)
    }

    private fun rebuildWorldNow() {
        world?.release()
        world = MountainWorldBuilder.build(sim.track, quality.foliageStride)
        builtTrackId = sim.track.def.id
        builtFoliageStride = quality.foliageStride
    }

    private fun ensureShadowFbo(size: Int) {
        if (shadowFbo != 0) {
            GLES30.glDeleteFramebuffers(1, intArrayOf(shadowFbo), 0)
            shadowFbo = 0
        }
        if (shadowTex != 0) {
            GLES30.glDeleteTextures(1, intArrayOf(shadowTex), 0)
            shadowTex = 0
        }
        currentShadowSize = size
        if (size <= 0) return

        val texs = IntArray(1)
        GLES30.glGenTextures(1, texs, 0)
        shadowTex = texs[0]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, shadowTex)
        GLES30.glTexImage2D(
            GLES30.GL_TEXTURE_2D, 0, GLES30.GL_DEPTH_COMPONENT24,
            size, size, 0, GLES30.GL_DEPTH_COMPONENT, GLES30.GL_UNSIGNED_INT, null,
        )
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)

        val fbos = IntArray(1)
        GLES30.glGenFramebuffers(1, fbos, 0)
        shadowFbo = fbos[0]
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, shadowFbo)
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_TEXTURE_2D, shadowTex, 0)
        GLES30.glDrawBuffers(1, intArrayOf(GLES30.GL_NONE), 0)
        GLES30.glReadBuffer(GLES30.GL_NONE)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
    }

    private fun initParticleBuffer() {
        particleFloatBuf = ByteBuffer.allocateDirect(particleFloats.size * 4)
            .order(ByteOrder.nativeOrder()).asFloatBuffer()
        val vaos = IntArray(1)
        GLES30.glGenVertexArrays(1, vaos, 0)
        particleVao = vaos[0]
        val vbos = IntArray(1)
        GLES30.glGenBuffers(1, vbos, 0)
        particleVbo = vbos[0]

        GLES30.glBindVertexArray(particleVao)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, particleVbo)
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, particleFloats.size * 4, null, GLES30.GL_DYNAMIC_DRAW)
        val stride = 8 * 4
        GLES30.glEnableVertexAttribArray(0)
        GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, 0)
        GLES30.glEnableVertexAttribArray(1)
        GLES30.glVertexAttribPointer(1, 1, GLES30.GL_FLOAT, false, stride, 12)
        GLES30.glEnableVertexAttribArray(2)
        GLES30.glVertexAttribPointer(2, 4, GLES30.GL_FLOAT, false, stride, 16)
        GLES30.glBindVertexArray(0)
    }

    private fun buildSkyCube(): GlMesh {
        val mb = MeshBuilder()
        mb.addBox(0f, 0f, 0f, 2f, 2f, 2f)
        return mb.build()
    }

    private fun cachePbrUniforms() {
        uModel = GLES30.glGetUniformLocation(pbrProg, "uModel")
        uNormalMat = GLES30.glGetUniformLocation(pbrProg, "uNormalMat")
        uViewProj = GLES30.glGetUniformLocation(pbrProg, "uViewProj")
        uLightViewProj = GLES30.glGetUniformLocation(pbrProg, "uLightViewProj")
        uCamPos = GLES30.glGetUniformLocation(pbrProg, "uCamPos")
        uBaseColor = GLES30.glGetUniformLocation(pbrProg, "uBaseColor")
        uMetallic = GLES30.glGetUniformLocation(pbrProg, "uMetallic")
        uRoughness = GLES30.glGetUniformLocation(pbrProg, "uRoughness")
        uClearcoat = GLES30.glGetUniformLocation(pbrProg, "uClearcoat")
        uClearcoatRoughness = GLES30.glGetUniformLocation(pbrProg, "uClearcoatRoughness")
        uEmissive = GLES30.glGetUniformLocation(pbrProg, "uEmissive")
        uAlpha = GLES30.glGetUniformLocation(pbrProg, "uAlpha")
        uUvScaleX = GLES30.glGetUniformLocation(pbrProg, "uUvScaleX")
        uUvScaleY = GLES30.glGetUniformLocation(pbrProg, "uUvScaleY")
        uUseAlbedoMap = GLES30.glGetUniformLocation(pbrProg, "uUseAlbedoMap")
        uUseNormalMap = GLES30.glGetUniformLocation(pbrProg, "uUseNormalMap")
        uUseRoughnessMap = GLES30.glGetUniformLocation(pbrProg, "uUseRoughnessMap")
        uEnableNormalQuality = GLES30.glGetUniformLocation(pbrProg, "uEnableNormalQuality")
        uEnableClearcoatQuality = GLES30.glGetUniformLocation(pbrProg, "uEnableClearcoatQuality")
        uEnableReflections = GLES30.glGetUniformLocation(pbrProg, "uEnableReflections")
        uAlbedoMap = GLES30.glGetUniformLocation(pbrProg, "uAlbedoMap")
        uNormalMap = GLES30.glGetUniformLocation(pbrProg, "uNormalMap")
        uRoughnessMap = GLES30.glGetUniformLocation(pbrProg, "uRoughnessMap")
        uShadowMap = GLES30.glGetUniformLocation(pbrProg, "uShadowMap")
        uShadowEnabled = GLES30.glGetUniformLocation(pbrProg, "uShadowEnabled")
        uShadowPcf = GLES30.glGetUniformLocation(pbrProg, "uShadowPcf")
        uShadowTexel = GLES30.glGetUniformLocation(pbrProg, "uShadowTexel")
        uSunDir = GLES30.glGetUniformLocation(pbrProg, "uSunDir")
        uSunColor = GLES30.glGetUniformLocation(pbrProg, "uSunColor")
        uSunIntensity = GLES30.glGetUniformLocation(pbrProg, "uSunIntensity")
        uHemiSky = GLES30.glGetUniformLocation(pbrProg, "uHemiSky")
        uHemiGround = GLES30.glGetUniformLocation(pbrProg, "uHemiGround")
        uHemiIntensity = GLES30.glGetUniformLocation(pbrProg, "uHemiIntensity")
        uRimColor = GLES30.glGetUniformLocation(pbrProg, "uRimColor")
        uRimIntensity = GLES30.glGetUniformLocation(pbrProg, "uRimIntensity")
        uSkyTop = GLES30.glGetUniformLocation(pbrProg, "uSkyTop")
        uSkyHorizon = GLES30.glGetUniformLocation(pbrProg, "uSkyHorizon")
        uFogColor = GLES30.glGetUniformLocation(pbrProg, "uFogColor")
        uFogDensity = GLES30.glGetUniformLocation(pbrProg, "uFogDensity")
        uExposure = GLES30.glGetUniformLocation(pbrProg, "uExposure")
        uHeadlightPos = GLES30.glGetUniformLocation(pbrProg, "uHeadlightPos")
        uHeadlightDir = GLES30.glGetUniformLocation(pbrProg, "uHeadlightDir")
        uHeadlightStrength = GLES30.glGetUniformLocation(pbrProg, "uHeadlightStrength")
    }
}
