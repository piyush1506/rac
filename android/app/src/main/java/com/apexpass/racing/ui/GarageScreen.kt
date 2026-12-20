package com.apexpass.racing.ui

import android.graphics.Color as AndroidColor
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.apexpass.racing.core.CarId
import com.apexpass.racing.core.GameCatalog
import com.apexpass.racing.core.HudSnapshot
import com.apexpass.racing.core.QualityPreset
import com.apexpass.racing.core.TimeOfDay
import com.apexpass.racing.core.TrackId
import com.apexpass.racing.core.Tracks
import com.apexpass.racing.core.formatRaceTime

@Composable
fun GarageScreen(
    hud: HudSnapshot,
    onSelectCar: (CarId) -> Unit,
    onSelectPaint: (String) -> Unit,
    onSelectTrack: (TrackId) -> Unit,
    onSelectTime: (TimeOfDay) -> Unit,
    onSelectQuality: (QualityPreset) -> Unit,
    onUpdateDriverName: (String) -> Unit,
    onUpdateServerUrl: (String) -> Unit,
    onToggleMute: () -> Unit,
    onToggleHaptics: () -> Unit,
    onStartSolo: () -> Unit,
    onQuickMatch: () -> Unit,
    onCreateRoom: () -> Unit,
    onJoinRoom: (String) -> Unit,
    onDismissBanner: () -> Unit,
) {
    var showSettings by remember { mutableStateOf(false) }
    var showJoinModal by remember { mutableStateOf(false) }
    var joinCode by remember { mutableStateOf("") }
    var draftName by remember(hud.driverName) { mutableStateOf(hud.driverName) }
    var draftUrl by remember(hud.serverUrl) { mutableStateOf(hud.serverUrl) }

    val activeCar = GameCatalog.getCarSpec(hud.carId)

    Box(modifier = Modifier.fillMaxSize()) {
        // Subtle edge readability scrims while keeping the 3D supercar showroom bright & centered
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(84.dp)
                .align(Alignment.TopCenter)
                .background(Brush.verticalGradient(listOf(Color(0xBB070A0F), Color.Transparent))),
        )
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(175.dp)
                .align(Alignment.BottomCenter)
                .background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xE8070A0F)))),
        )

        // Top Bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 22.dp, vertical = 12.dp)
                .align(Alignment.TopCenter),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "APEX PASS",
                color = Color.White,
                fontSize = 24.sp,
                fontWeight = FontWeight.Black,
                letterSpacing = 2.sp,
            )

            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = if (hud.connected) "Online Ready · ${hud.fps} FPS" else "Offline Mode · ${hud.fps} FPS",
                    color = if (hud.connected) ApexColors.Cyan else ApexColors.TextMuted,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                IconButton(onClick = onToggleMute) {
                    Icon(
                        imageVector = if (hud.muted) Icons.Default.VolumeOff else Icons.Default.VolumeUp,
                        contentDescription = "Audio",
                        tint = Color.White,
                    )
                }
                IconButton(onClick = { showSettings = !showSettings }) {
                    Icon(Icons.Default.Settings, contentDescription = "Settings", tint = Color.White)
                }
            }
        }

        // Inline car stats strip on upper-left
        Column(
            modifier = Modifier
                .align(Alignment.TopStart)
                .padding(start = 22.dp, top = 66.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(ApexColors.SurfaceDark)
                .border(1.dp, ApexColors.Hairline, RoundedCornerShape(12.dp))
                .padding(12.dp)
                .width(210.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(activeCar.name, color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
            Text(
                "${activeCar.classLabel} · ${activeCar.topSpeedKmh.toInt()} km/h",
                color = ApexColors.Amber,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
            )
            StatBar("Speed", activeCar.stats.speed, ApexColors.Amber)
            StatBar("Accel", activeCar.stats.accel, ApexColors.Cyan)
            StatBar("Grip", activeCar.stats.handling, Color(0xFF34D399))
            StatBar("Nitro", activeCar.stats.nitro, Color(0xFF60A5FA))
        }

        // Paint swatches + Track/Time/Quality selectors + Mode CTAs along bottom
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.BottomCenter)
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            // Row 1: Car picker + Paint swatches
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    GameCatalog.CAR_SPECS.forEach { car ->
                        val active = car.id == hud.carId
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) ApexColors.Amber else ApexColors.SurfaceDark)
                                .border(1.dp, if (active) ApexColors.Amber else ApexColors.Hairline, RoundedCornerShape(8.dp))
                                .clickable { onSelectCar(car.id) }
                                .padding(horizontal = 12.dp, vertical = 7.dp),
                        ) {
                            Text(
                                text = car.name,
                                color = if (active) ApexColors.Obsidian else Color.White,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    GameCatalog.PAINT_SWATCHES.forEach { sw ->
                        val selected = hud.paintHex.equals(sw.hex, ignoreCase = true)
                        Box(
                            modifier = Modifier
                                .size(24.dp)
                                .clip(CircleShape)
                                .background(Color(AndroidColor.parseColor(sw.hex)))
                                .border(if (selected) 2.5.dp else 1.dp, if (selected) Color.White else ApexColors.Hairline, CircleShape)
                                .clickable { onSelectPaint(sw.hex) },
                        )
                    }
                }
            }

            // Row 2: Track + Lighting + Graphics Quality Preset
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Tracks.TRACK_DEFS.forEach { tr ->
                    val active = tr.id == hud.trackId
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (active) Color(0xFF1E293B) else ApexColors.SurfaceDark)
                            .border(1.dp, if (active) ApexColors.Amber else ApexColors.Hairline, RoundedCornerShape(8.dp))
                            .clickable { onSelectTrack(tr.id) }
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                    ) {
                        Text(
                            "${tr.name} · ${tr.formatLabel}",
                            color = if (active) ApexColors.Amber else Color.White,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }

                Spacer(modifier = Modifier.width(6.dp))

                TimeOfDay.entries.forEach { tod ->
                    val active = tod == hud.timeOfDay
                    val preset = GameCatalog.getTimePreset(tod)
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (active) ApexColors.Cyan.copy(alpha = 0.25f) else ApexColors.SurfaceDark)
                            .border(1.dp, if (active) ApexColors.Cyan else ApexColors.Hairline, RoundedCornerShape(8.dp))
                            .clickable { onSelectTime(tod) }
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                    ) {
                        Text(preset.name, color = if (active) ApexColors.Cyan else Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }

                Spacer(modifier = Modifier.width(6.dp))

                QualityPreset.entries.forEach { q ->
                    val active = q == hud.qualityPreset
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (active) Color.White else ApexColors.SurfaceDark)
                            .border(1.dp, if (active) Color.White else ApexColors.Hairline, RoundedCornerShape(8.dp))
                            .clickable { onSelectQuality(q) }
                            .padding(horizontal = 9.dp, vertical = 6.dp),
                    ) {
                        Text(q.label, color = if (active) ApexColors.Obsidian else ApexColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }

            // Row 3: Primary launch CTAs
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Button(
                    onClick = onQuickMatch,
                    colors = ButtonDefaults.buttonColors(containerColor = ApexColors.Amber, contentColor = ApexColors.Obsidian),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1.2f).height(46.dp),
                ) {
                    Text("QUICK MATCH", fontWeight = FontWeight.Black, letterSpacing = 0.8.sp)
                }
                Button(
                    onClick = onStartSolo,
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1E293B), contentColor = Color.White),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f).height(46.dp),
                ) {
                    Text("SOLO VS AI", fontWeight = FontWeight.Bold)
                }
                Button(
                    onClick = onCreateRoom,
                    colors = ButtonDefaults.buttonColors(containerColor = ApexColors.Cyan.copy(alpha = 0.22f), contentColor = ApexColors.Cyan),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(0.95f).height(46.dp),
                ) {
                    Text("CREATE ROOM", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
                Button(
                    onClick = { showJoinModal = true },
                    colors = ButtonDefaults.buttonColors(containerColor = ApexColors.SurfaceSolid, contentColor = Color.White),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(0.85f).height(46.dp),
                ) {
                    Text("JOIN CODE", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
                hud.bestTimeMs?.let { best ->
                    Column(horizontalAlignment = Alignment.End) {
                        Text("BEST", color = ApexColors.TextMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        Text(formatRaceTime(best), color = ApexColors.Amber, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        // Settings Drawer (Driver Name, Quality Info, Server URL, Haptics)
        if (showSettings) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xAA000000))
                    .clickable { showSettings = false },
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    modifier = Modifier
                        .width(420.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(ApexColors.SurfaceSolid)
                        .border(1.dp, ApexColors.Hairline, RoundedCornerShape(16.dp))
                        .clickable(enabled = false) {}
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text("Driver & Graphics Settings", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                    OutlinedTextField(
                        value = draftName,
                        onValueChange = { draftName = it.take(18) },
                        label = { Text("Driver Name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = ApexColors.Amber,
                            focusedLabelColor = ApexColors.Amber,
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White,
                        ),
                    )
                    OutlinedTextField(
                        value = draftUrl,
                        onValueChange = { draftUrl = it },
                        label = { Text("Multiplayer WebSocket URL") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = ApexColors.Cyan,
                            focusedLabelColor = ApexColors.Cyan,
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White,
                        ),
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Haptic Feedback", color = Color.White, fontSize = 13.sp)
                        Switch(checked = hud.hapticsEnabled, onCheckedChange = { onToggleHaptics() })
                    }
                    Text(
                        "Quality: ${hud.qualityPreset.label} — ${hud.qualityPreset.subtitle}",
                        color = ApexColors.TextMuted,
                        fontSize = 11.sp,
                    )
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        Button(
                            onClick = {
                                onUpdateDriverName(draftName.ifBlank { "Driver" })
                                onUpdateServerUrl(draftUrl)
                                showSettings = false
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = ApexColors.Amber, contentColor = ApexColors.Obsidian),
                        ) {
                            Text("Save", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // Join Room Code Modal
        if (showJoinModal) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xAA000000))
                    .clickable { showJoinModal = false },
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    modifier = Modifier
                        .width(340.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(ApexColors.SurfaceSolid)
                        .border(1.dp, ApexColors.Hairline, RoundedCornerShape(16.dp))
                        .clickable(enabled = false) {}
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text("Join Private Room", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                    OutlinedTextField(
                        value = joinCode,
                        onValueChange = { joinCode = it.uppercase().take(6) },
                        label = { Text("Room Code") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = ApexColors.Cyan,
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White,
                        ),
                    )
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.End)) {
                        Button(
                            onClick = { showJoinModal = false },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1E293B), contentColor = Color.White),
                        ) { Text("Cancel") }
                        Button(
                            onClick = {
                                showJoinModal = false
                                onJoinRoom(joinCode)
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = ApexColors.Amber, contentColor = ApexColors.Obsidian),
                        ) { Text("Join", fontWeight = FontWeight.Bold) }
                    }
                }
            }
        }

        // Error / Status toast banner
        val banner = hud.errorMsg ?: hud.infoToast
        if (banner != null) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 56.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (hud.errorMsg != null) ApexColors.CorsaRed else ApexColors.Cyan)
                    .clickable { onDismissBanner() }
                    .padding(horizontal = 16.dp, vertical = 8.dp),
            ) {
                Text(banner, color = if (hud.errorMsg != null) Color.White else ApexColors.Obsidian, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun StatBar(label: String, value: Int, color: Color) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(label, color = ApexColors.TextMuted, fontSize = 10.sp, modifier = Modifier.width(42.dp))
        Box(
            modifier = Modifier
                .weight(1f)
                .height(5.dp)
                .clip(RoundedCornerShape(3.dp))
                .background(Color(0xFF26303D)),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth((value / 100f).coerceIn(0.05f, 1f))
                    .height(5.dp)
                    .clip(RoundedCornerShape(3.dp))
                    .background(color),
            )
        }
    }
}
