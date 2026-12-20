package com.apexpass.racing.ui

import android.graphics.Color as AndroidColor
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.apexpass.racing.core.CameraMode
import com.apexpass.racing.core.HudSnapshot
import com.apexpass.racing.core.QualityPreset
import com.apexpass.racing.core.TouchInputState
import com.apexpass.racing.core.Tracks
import com.apexpass.racing.core.formatOrdinal
import com.apexpass.racing.core.formatRaceTime

@Composable
fun RaceHudOverlay(
    hud: HudSnapshot,
    input: TouchInputState,
    onCycleCamera: () -> Unit,
    onToggleMute: () -> Unit,
    onTogglePause: () -> Unit,
    onSelectQuality: (QualityPreset) -> Unit,
    onHorn: () -> Unit,
    onRestartSolo: () -> Unit,
    onExitGarage: () -> Unit,
) {
    Box(modifier = Modifier.fillMaxSize()) {
        // Cockpit A-pillars & dashboard cowl frame when in Cockpit view
        if (hud.cameraMode == CameraMode.COCKPIT) {
            CockpitFrameOverlay()
        }

        // Cyan Nitro boost edge glow
        if (hud.nitroActive) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .border(
                        width = 6.dp,
                        brush = Brush.radialGradient(listOf(Color.Transparent, ApexColors.Cyan.copy(alpha = 0.72f))),
                        shape = RoundedCornerShape(0.dp),
                    ),
            )
        }

        // Compact Top HUD Bar (<= 12% viewport height)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 10.dp)
                .align(Alignment.TopCenter),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Top,
        ) {
            // Left: Position / Lap / Timer
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(ApexColors.SurfaceDark)
                    .border(1.dp, ApexColors.Hairline, RoundedCornerShape(10.dp))
                    .padding(horizontal = 14.dp, vertical = 7.dp),
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("POS", color = ApexColors.TextMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                    Text(
                        "${formatOrdinal(hud.position)}/${hud.totalRacers}",
                        color = ApexColors.Amber,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Black,
                    )
                }
                if (hud.totalLaps > 1) {
                    Column {
                        Text("LAP", color = ApexColors.TextMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        Text("${hud.lap}/${hud.totalLaps}", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Black)
                    }
                } else {
                    Column {
                        Text("DIST", color = ApexColors.TextMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        Text("${hud.progressPct}%", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Black)
                    }
                }
                Column {
                    Text("TIME", color = ApexColors.TextMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                    Text(formatRaceTime(hud.raceElapsedMs), color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
            }

            // Right: Live vector track minimap + Camera/Mute/Pause
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
                TrackMinimap(hud = hud, modifier = Modifier.size(92.dp, 68.dp))

                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(ApexColors.SurfaceDark)
                        .border(1.dp, ApexColors.Hairline, RoundedCornerShape(10.dp)),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconButton(onClick = onCycleCamera) {
                        Icon(Icons.Default.Videocam, contentDescription = "Camera", tint = ApexColors.Amber)
                    }
                    IconButton(onClick = onToggleMute) {
                        Icon(
                            if (hud.muted) Icons.Default.VolumeOff else Icons.Default.VolumeUp,
                            contentDescription = "Audio",
                            tint = Color.White,
                        )
                    }
                    IconButton(onClick = onTogglePause) {
                        Icon(Icons.Default.Pause, contentDescription = "Pause", tint = Color.White)
                    }
                }
            }
        }

        // Bottom-center compact motorsport telemetry cluster (Speed / Gear / RPM / Nitro)
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 14.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(ApexColors.SurfaceDark)
                .border(1.dp, ApexColors.Hairline, RoundedCornerShape(12.dp))
                .padding(horizontal = 16.dp, vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = hud.gear,
                    color = ApexColors.Amber,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Black,
                )
                Text(
                    text = hud.speedKmh.toString().padStart(3, ' '),
                    color = Color.White,
                    fontSize = 32.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = 1.sp,
                )
                Text(
                    text = "KM/H",
                    color = ApexColors.TextMuted,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(bottom = 5.dp),
                )
            }
            // RPM bar
            Box(
                modifier = Modifier
                    .width(168.dp)
                    .height(5.dp)
                    .clip(RoundedCornerShape(3.dp))
                    .background(Color(0xFF1F2937)),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(hud.rpmPct.coerceIn(0f, 1f))
                        .height(5.dp)
                        .background(if (hud.rpmPct > 0.85f) ApexColors.CorsaRed else ApexColors.Amber),
                )
            }
            // Nitro bar
            Box(
                modifier = Modifier
                    .width(168.dp)
                    .height(5.dp)
                    .clip(RoundedCornerShape(3.dp))
                    .background(Color(0xFF0C222C)),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(hud.nitroPct.coerceIn(0f, 1f))
                        .height(5.dp)
                        .background(ApexColors.Cyan),
                )
            }
        }

        // Wrong way alert
        if (hud.wrongWay) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 86.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(ApexColors.CorsaRed)
                    .padding(horizontal = 18.dp, vertical = 6.dp),
            ) {
                Text("WRONG WAY", color = Color.White, fontWeight = FontWeight.Black, fontSize = 16.sp, letterSpacing = 1.5.sp)
            }
        }

        // Big 3-2-1 countdown
        if (hud.countdownSec > 0) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text(
                    text = hud.countdownSec.toString(),
                    color = ApexColors.Amber,
                    fontSize = 108.sp,
                    fontWeight = FontWeight.Black,
                )
            }
        }

        // Interactive multi-touch Steering Wheel + Pedals
        SteeringControls(
            input = input,
            nitroPct = hud.nitroPct,
            nitroActive = hud.nitroActive,
            drifting = hud.drifting,
            onHorn = onHorn,
        )

        // Pause Modal with instant Graphics Quality Preset switching
        if (hud.paused) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xBB070A0F)),
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    modifier = Modifier
                        .width(380.dp)
                        .clip(RoundedCornerShape(18.dp))
                        .background(ApexColors.SurfaceSolid)
                        .border(1.dp, ApexColors.Hairline, RoundedCornerShape(18.dp))
                        .padding(22.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(if (hud.isMultiplayer) "MENU" else "PAUSED", color = Color.White, fontWeight = FontWeight.Black, fontSize = 22.sp)
                    Text("Graphics Quality (${hud.fps} FPS)", color = ApexColors.TextMuted, fontSize = 12.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        QualityPreset.entries.forEach { q ->
                            val active = q == hud.qualityPreset
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (active) ApexColors.Amber else Color(0xFF1E293B))
                                    .clickable { onSelectQuality(q) }
                                    .padding(horizontal = 12.dp, vertical = 7.dp),
                            ) {
                                Text(q.label, color = if (active) ApexColors.Obsidian else Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = onTogglePause,
                            colors = ButtonDefaults.buttonColors(containerColor = ApexColors.Amber, contentColor = ApexColors.Obsidian),
                            modifier = Modifier.weight(1f),
                        ) { Text("RESUME", fontWeight = FontWeight.Black) }
                        if (!hud.isMultiplayer) {
                            Button(
                                onClick = onRestartSolo,
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1E293B), contentColor = Color.White),
                                modifier = Modifier.weight(1f),
                            ) { Text("RESTART", fontWeight = FontWeight.Bold) }
                        }
                    }
                    Button(
                        onClick = onExitGarage,
                        colors = ButtonDefaults.buttonColors(containerColor = ApexColors.CorsaRed.copy(alpha = 0.25f), contentColor = ApexColors.CorsaRed),
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("EXIT TO GARAGE", fontWeight = FontWeight.Bold) }
                }
            }
        }
    }
}

@Composable
private fun TrackMinimap(hud: HudSnapshot, modifier: Modifier = Modifier) {
    val track = Tracks.getBuiltTrack(hud.trackId)
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(ApexColors.SurfaceDark)
            .border(1.dp, ApexColors.Hairline, RoundedCornerShape(10.dp))
            .padding(6.dp),
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val b = track.bounds
            val spanX = (b.maxX - b.minX).coerceAtLeast(1f)
            val spanZ = (b.maxZ - b.minZ).coerceAtLeast(1f)
            val scale = minOf(size.width / spanX, size.height / spanZ) * 0.88f
            val offX = (size.width - spanX * scale) * 0.5f
            val offZ = (size.height - spanZ * scale) * 0.5f

            val path = Path()
            val samples = track.samples
            for (i in samples.indices step 8) {
                val p = samples[i].pos
                val sx = offX + (p.x - b.minX) * scale
                val sz = offZ + (p.z - b.minZ) * scale
                if (i == 0) path.moveTo(sx, sz) else path.lineTo(sx, sz)
            }
            if (track.def.isLoop) path.close()
            drawPath(path, color = Color(0x88FFFFFF), style = Stroke(width = 3.dp.toPx(), cap = StrokeCap.Round))

            for (dot in hud.minimapDots) {
                val dx = offX + (dot.x - b.minX) * scale
                val dz = offZ + (dot.z - b.minZ) * scale
                val col = if (dot.isPlayer) ApexColors.Amber else Color(AndroidColor.parseColor(dot.colorHex))
                drawCircle(color = col, radius = if (dot.isPlayer) 4.5.dp.toPx() else 3.dp.toPx(), center = Offset(dx, dz))
            }
        }
    }
}

@Composable
private fun CockpitFrameOverlay() {
    Canvas(modifier = Modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height
        // Left & right A-pillars framing the windshield view
        val leftPillar = Path().apply {
            moveTo(0f, 0f); lineTo(w * 0.08f, 0f); lineTo(w * 0.03f, h); lineTo(0f, h); close()
        }
        val rightPillar = Path().apply {
            moveTo(w, 0f); lineTo(w * 0.92f, 0f); lineTo(w * 0.97f, h); lineTo(w, h); close()
        }
        drawPath(leftPillar, color = Color(0xE80A0D12))
        drawPath(rightPillar, color = Color(0xE80A0D12))
        // Upper roof visor & subtle lower dashboard cowl
        drawRect(color = Color(0xCC0A0D12), topLeft = Offset.Zero, size = androidx.compose.ui.geometry.Size(w, h * 0.055f))
        drawRect(color = Color(0xBB0A0D12), topLeft = Offset(0f, h * 0.87f), size = androidx.compose.ui.geometry.Size(w, h * 0.13f))
    }
}
