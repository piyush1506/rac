package com.apexpass.racing

import android.opengl.GLSurfaceView
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.apexpass.racing.core.AppScreen
import com.apexpass.racing.engine.GameViewModel
import com.apexpass.racing.ui.ApexPassTheme
import com.apexpass.racing.ui.GarageScreen
import com.apexpass.racing.ui.LobbyScreen
import com.apexpass.racing.ui.RaceHudOverlay
import com.apexpass.racing.ui.ResultsScreen

class MainActivity : ComponentActivity() {
    private val vm: GameViewModel by viewModels()
    private var glView: GLSurfaceView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemBars()

        setContent {
            ApexPassTheme {
                val hud by vm.hud.collectAsState()

                Box(modifier = Modifier.fillMaxSize()) {
                    // Fullscreen hardware-accelerated OpenGL ES 3.0 3D mountain engine
                    AndroidView(
                        modifier = Modifier.fillMaxSize(),
                        factory = { ctx ->
                            GLSurfaceView(ctx).apply {
                                setEGLContextClientVersion(3)
                                preserveEGLContextOnPause = true
                                setRenderer(vm.renderer)
                                renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
                                val scale = hud.qualityPreset.renderScale
                                if (scale < 0.99f) {
                                    val dm = resources.displayMetrics
                                    holder.setFixedSize((dm.widthPixels * scale).toInt(), (dm.heightPixels * scale).toInt())
                                }
                                glView = this
                            }
                        },
                        update = { view ->
                            val scale = hud.qualityPreset.renderScale
                            val dm = view.resources.displayMetrics
                            val targetW = (dm.widthPixels * scale).toInt().coerceAtLeast(320)
                            val targetH = (dm.heightPixels * scale).toInt().coerceAtLeast(240)
                            if (view.width > 0 && scale < 0.99f && view.holder.surfaceFrame.width() != targetW) {
                                view.holder.setFixedSize(targetW, targetH)
                            } else if (scale >= 0.99f && view.holder.surfaceFrame.width() != dm.widthPixels) {
                                view.holder.setSizeFromLayout()
                            }
                        },
                    )

                    when (hud.screen) {
                        AppScreen.GARAGE -> GarageScreen(
                            hud = hud,
                            onSelectCar = vm::selectCar,
                            onSelectPaint = vm::selectPaint,
                            onSelectTrack = vm::selectTrack,
                            onSelectTime = vm::selectTimeOfDay,
                            onSelectQuality = vm::selectQuality,
                            onUpdateDriverName = vm::updateDriverName,
                            onUpdateServerUrl = vm::updateServerUrl,
                            onToggleMute = vm::toggleMute,
                            onToggleHaptics = vm::toggleHaptics,
                            onStartSolo = vm::startSoloRace,
                            onQuickMatch = vm::quickMatch,
                            onCreateRoom = vm::createPrivateRoom,
                            onJoinRoom = vm::joinPrivateRoom,
                            onDismissBanner = vm::clearBanner,
                        )
                        AppScreen.LOBBY -> LobbyScreen(
                            hud = hud,
                            onSelectTrack = vm::selectTrack,
                            onSelectTime = vm::selectTimeOfDay,
                            onStartRace = vm::startMultiplayerRace,
                            onLeave = vm::returnToGarage,
                        )
                        AppScreen.RACING -> RaceHudOverlay(
                            hud = hud,
                            input = vm.input,
                            onCycleCamera = vm::cycleCamera,
                            onToggleMute = vm::toggleMute,
                            onTogglePause = vm::togglePause,
                            onSelectQuality = vm::selectQuality,
                            onHorn = vm::honkHorn,
                            onRestartSolo = vm::startSoloRace,
                            onExitGarage = vm::returnToGarage,
                        )
                        AppScreen.RESULTS -> ResultsScreen(
                            hud = hud,
                            onRematch = vm::rematch,
                            onBackToGarage = vm::returnToGarage,
                        )
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        glView?.onResume()
    }

    override fun onPause() {
        glView?.onPause()
        super.onPause()
    }

    private fun hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }
}
