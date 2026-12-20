package com.apexpass.racing.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Color as AndroidColor
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.apexpass.racing.core.GameCatalog
import com.apexpass.racing.core.HudSnapshot
import com.apexpass.racing.core.TimeOfDay
import com.apexpass.racing.core.TrackId
import com.apexpass.racing.core.Tracks

@Composable
fun LobbyScreen(
    hud: HudSnapshot,
    onSelectTrack: (TrackId) -> Unit,
    onSelectTime: (TimeOfDay) -> Unit,
    onStartRace: () -> Unit,
    onLeave: () -> Unit,
) {
    val room = hud.room ?: return
    val isHost = room.hostId == hud.myId
    val ctx = LocalContext.current

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0x99070A0F))
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier
                .width(640.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(ApexColors.SurfaceSolid)
                .border(1.dp, ApexColors.Hairline, RoundedCornerShape(18.dp))
                .padding(22.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("MULTIPLAYER LOBBY", color = ApexColors.Amber, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.4.sp)
                    Text("Room ${room.code}", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Black)
                }
                Button(
                    onClick = {
                        val cb = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                        cb?.setPrimaryClip(ClipData.newPlainText("Apex Pass Room", room.code))
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1E293B), contentColor = ApexColors.Cyan),
                    shape = RoundedCornerShape(10.dp),
                ) {
                    Text("COPY CODE", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
            }

            if (isHost) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Tracks.TRACK_DEFS.forEach { tr ->
                        val active = room.trackId == tr.id
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) ApexColors.Amber else Color(0xFF1E293B))
                                .clickable { onSelectTrack(tr.id) }
                                .padding(horizontal = 12.dp, vertical = 7.dp),
                        ) {
                            Text(tr.name, color = if (active) ApexColors.Obsidian else Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                    Spacer(modifier = Modifier.width(6.dp))
                    TimeOfDay.entries.forEach { tod ->
                        val active = room.timeOfDay == tod
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) ApexColors.Cyan else Color(0xFF1E293B))
                                .clickable { onSelectTime(tod) }
                                .padding(horizontal = 10.dp, vertical = 7.dp),
                        ) {
                            Text(GameCatalog.getTimePreset(tod).name, color = if (active) ApexColors.Obsidian else Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            } else {
                Text(
                    "${Tracks.getTrackDef(room.trackId).name} · ${GameCatalog.getTimePreset(room.timeOfDay).name} · Host controls setup",
                    color = ApexColors.TextMuted,
                    fontSize = 12.sp,
                )
            }

            // Connected racers + remaining AI fill slots up to 6
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                for (slot in 0 until 6) {
                    val r = room.racers.getOrNull(slot)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(Color(0xFF0E141C))
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (r != null) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Box(
                                    modifier = Modifier
                                        .size(12.dp)
                                        .clip(CircleShape)
                                        .background(Color(AndroidColor.parseColor(r.paintHex))),
                                )
                                Text(r.name, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            }
                            Text(
                                "${GameCatalog.getCarSpec(r.carId).name}${if (r.id == room.hostId) " · Host" else ""}",
                                color = ApexColors.Amber,
                                fontSize = 11.sp,
                            )
                        } else {
                            Text("Slot ${slot + 1} — Auto-filled with AI racer at launch", color = ApexColors.TextMuted, fontSize = 12.sp)
                        }
                    }
                }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.End)) {
                Button(
                    onClick = onLeave,
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1E293B), contentColor = Color.White),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.height(44.dp),
                ) { Text("LEAVE", fontWeight = FontWeight.Bold) }

                Button(
                    onClick = onStartRace,
                    enabled = isHost,
                    colors = ButtonDefaults.buttonColors(containerColor = ApexColors.Amber, contentColor = ApexColors.Obsidian),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.height(44.dp),
                ) { Text(if (isHost) "START RACE NOW" else "WAITING FOR HOST", fontWeight = FontWeight.Black) }
            }
        }
    }
}
