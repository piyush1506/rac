package com.apexpass.racing.ui

import android.graphics.Color as AndroidColor
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.apexpass.racing.core.GameCatalog
import com.apexpass.racing.core.HudSnapshot
import com.apexpass.racing.core.formatOrdinal
import com.apexpass.racing.core.formatRaceTime
import com.apexpass.racing.core.formatTimeGap

@Composable
fun ResultsScreen(
    hud: HudSnapshot,
    onRematch: () -> Unit,
    onBackToGarage: () -> Unit,
) {
    val results = hud.finishedResults
    val winnerMs = results.firstOrNull()?.finishTimeMs ?: 0L
    val myResult = results.firstOrNull { if (hud.isMultiplayer) it.id == hud.myId else !it.isAI }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xC2070A0F))
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier
                .width(680.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(ApexColors.SurfaceSolid)
                .border(1.dp, ApexColors.Hairline, RoundedCornerShape(18.dp))
                .padding(22.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = if (hud.newRecord) "NEW PERSONAL RECORD" else "RACE FINISH",
                        color = if (hud.newRecord) ApexColors.Cyan else ApexColors.Amber,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 1.4.sp,
                    )
                    Text(
                        text = myResult?.let { "${formatOrdinal(it.position)} Place" } ?: "Results",
                        color = Color.White,
                        fontSize = 28.sp,
                        fontWeight = FontWeight.Black,
                    )
                }
                myResult?.let { me ->
                    Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                        Column(horizontalAlignment = Alignment.End) {
                            Text("TOP SPEED", color = ApexColors.TextMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                            Text("${me.topSpeedKmh} km/h", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text("DRIFT", color = ApexColors.TextMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                            Text("%.1fs".format(me.driftTimeSec), color = ApexColors.Cyan, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                results.forEachIndexed { idx, r ->
                    val isMe = if (hud.isMultiplayer) r.id == hud.myId else !r.isAI
                    val gapMs = ((r.finishTimeMs ?: winnerMs) - winnerMs).coerceAtLeast(0L)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (isMe) ApexColors.Amber.copy(alpha = 0.16f) else Color(0xFF0E141C))
                            .border(
                                width = if (isMe) 1.dp else 0.dp,
                                color = if (isMe) ApexColors.Amber else Color.Transparent,
                                shape = RoundedCornerShape(8.dp),
                            )
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(
                                text = formatOrdinal(r.position),
                                color = if (idx == 0) ApexColors.Amber else Color.White,
                                fontWeight = FontWeight.Black,
                                fontSize = 13.sp,
                                modifier = Modifier.width(36.dp),
                            )
                            Box(
                                modifier = Modifier
                                    .size(10.dp)
                                    .clip(CircleShape)
                                    .background(Color(AndroidColor.parseColor(r.paintHex))),
                            )
                            Text(r.name, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text(GameCatalog.getCarSpec(r.carId).name, color = ApexColors.TextMuted, fontSize = 11.sp)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(
                                text = if (idx == 0) "LEADER" else formatTimeGap(gapMs),
                                color = if (idx == 0) ApexColors.Cyan else ApexColors.TextMuted,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                            Text(
                                text = formatRaceTime(r.finishTimeMs),
                                color = Color.White,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.End)) {
                Button(
                    onClick = onBackToGarage,
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1E293B), contentColor = Color.White),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.height(44.dp),
                ) { Text("BACK TO GARAGE", fontWeight = FontWeight.Bold) }
                Button(
                    onClick = onRematch,
                    colors = ButtonDefaults.buttonColors(containerColor = ApexColors.Amber, contentColor = ApexColors.Obsidian),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.height(44.dp),
                ) { Text("REMATCH", fontWeight = FontWeight.Black) }
            }
        }
    }
}
