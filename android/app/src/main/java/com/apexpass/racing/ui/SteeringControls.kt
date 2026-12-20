package com.apexpass.racing.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.apexpass.racing.core.TouchInputState
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.hypot

/**
 * Ergonomic landscape multi-touch controls:
 * - Bottom-left: Dr. Driving-style rotatable steering wheel with self-centering spring & tap-hub horn
 * - Bottom-right: Independent pointer-ID Gas, Brake/Rev, Drift, and Nitro pedals
 */
@Composable
fun SteeringControls(
    input: TouchInputState,
    nitroPct: Float,
    nitroActive: Boolean,
    drifting: Boolean,
    onHorn: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Box(modifier = modifier.fillMaxSize().padding(horizontal = 20.dp, vertical = 14.dp)) {
        // Bottom-left: Interactive Dr. Driving steering wheel
        DrDrivingWheel(
            modifier = Modifier.align(Alignment.BottomStart),
            onSteerChange = { steer -> input.steer = steer },
            onHorn = onHorn,
        )

        // Bottom-right: Multi-touch Gas, Brake, Drift, Nitro pedals
        Column(
            modifier = Modifier.align(Alignment.BottomEnd),
            horizontalAlignment = Alignment.End,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                TouchPedal(
                    label = "NITRO",
                    subLabel = "${(nitroPct * 100).toInt()}%",
                    activeColor = ApexColors.Cyan,
                    baseColor = Color(0xCC0A1C24),
                    width = 86.dp,
                    height = 60.dp,
                    highlighted = nitroActive,
                    onPressChanged = { input.nitro = it },
                )
                TouchPedal(
                    label = "DRIFT",
                    subLabel = "SLIDE",
                    activeColor = ApexColors.Amber,
                    baseColor = Color(0xCC1E180B),
                    width = 86.dp,
                    height = 60.dp,
                    highlighted = drifting,
                    onPressChanged = { input.drift = it },
                )
            }
            Row(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.Bottom,
            ) {
                TouchPedal(
                    label = "BRAKE",
                    subLabel = "REV",
                    activeColor = ApexColors.CorsaRed,
                    baseColor = Color(0xCC241013),
                    width = 82.dp,
                    height = 84.dp,
                    highlighted = false,
                    onPressChanged = { input.brake = it },
                )
                TouchPedal(
                    label = "GAS",
                    subLabel = "DRIVE",
                    activeColor = Color(0xFF22C55E),
                    baseColor = Color(0xCC102218),
                    width = 96.dp,
                    height = 112.dp,
                    highlighted = false,
                    onPressChanged = { input.throttle = it },
                )
            }
        }
    }
}

@Composable
private fun DrDrivingWheel(
    onSteerChange: (Float) -> Unit,
    onHorn: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var dragging by remember { mutableStateOf(false) }
    var targetAngleDeg by remember { mutableFloatStateOf(0f) }
    val wheelAngleDeg by animateFloatAsState(
        targetValue = targetAngleDeg,
        animationSpec = if (dragging) spring(stiffness = 1400f) else spring(dampingRatio = 0.72f, stiffness = 360f),
        label = "wheelAngle",
    )

    Box(
        modifier = modifier
            .size(168.dp)
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    val cx = size.width / 2f
                    val cy = size.height / 2f
                    val distFromCenter = hypot(down.position.x - cx, down.position.y - cy)

                    if (distFromCenter < minOf(size.width, size.height) * 0.22f) {
                        // Tap center emblem to honk horn
                        onHorn()
                        while (true) {
                            val ev = awaitPointerEvent()
                            val p = ev.changes.firstOrNull { it.id == down.id }
                            if (p == null || !p.pressed) break
                        }
                        return@awaitEachGesture
                    }

                    dragging = true
                    var lastAngle = atan2(down.position.y - cy, down.position.x - cx)
                    var totalDeg = targetAngleDeg

                    while (true) {
                        val event = awaitPointerEvent()
                        val change = event.changes.firstOrNull { it.id == down.id }
                        if (change == null || !change.pressed || event.type == PointerEventType.Release) {
                            break
                        }
                        val currAngle = atan2(change.position.y - cy, change.position.x - cx)
                        var delta = currAngle - lastAngle
                        if (delta > PI.toFloat()) delta -= (PI * 2.0).toFloat()
                        if (delta < -PI.toFloat()) delta += (PI * 2.0).toFloat()
                        lastAngle = currAngle

                        totalDeg = (totalDeg + Math.toDegrees(delta.toDouble()).toFloat()).coerceIn(-135f, 135f)
                        targetAngleDeg = totalDeg
                        onSteerChange((totalDeg / 135f).coerceIn(-1f, 1f))
                        change.consume()
                    }
                    dragging = false
                    targetAngleDeg = 0f
                    onSteerChange(0f)
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val radius = size.minDimension * 0.43f
            val center = Offset(size.width / 2f, size.height / 2f)

            // Outer translucent backing halo
            drawCircle(color = Color(0x55080B10), radius = radius + 12f, center = center)

            rotate(degrees = wheelAngleDeg, pivot = center) {
                // Thick leather steering rim
                drawCircle(
                    color = Color(0xEE18202B),
                    radius = radius,
                    center = center,
                    style = Stroke(width = 22.dp.toPx()),
                )
                // Inner grip rim hairline
                drawCircle(
                    color = Color(0x44FFFFFF),
                    radius = radius - 9.dp.toPx(),
                    center = center,
                    style = Stroke(width = 1.5.dp.toPx()),
                )
                // Top amber centering marker stripe
                drawLine(
                    color = ApexColors.Amber,
                    start = Offset(center.x, center.y - radius - 9.dp.toPx()),
                    end = Offset(center.x, center.y - radius + 9.dp.toPx()),
                    strokeWidth = 6.dp.toPx(),
                    cap = StrokeCap.Round,
                )
                // Three metallic motorsport spokes
                val spokeAngles = floatArrayOf(90f, 200f, 340f)
                for (ang in spokeAngles) {
                    rotate(degrees = ang, pivot = center) {
                        drawLine(
                            color = Color(0xFF334155),
                            start = center,
                            end = Offset(center.x + radius - 6.dp.toPx(), center.y),
                            strokeWidth = 14.dp.toPx(),
                            cap = StrokeCap.Round,
                        )
                    }
                }
                // Center horn hub
                drawCircle(color = Color(0xFF0F172A), radius = 26.dp.toPx(), center = center)
                drawCircle(color = ApexColors.Amber, radius = 26.dp.toPx(), center = center, style = Stroke(width = 2.dp.toPx()))
                drawCircle(color = ApexColors.Cyan, radius = 5.dp.toPx(), center = center)
            }
        }
    }
}

@Composable
private fun TouchPedal(
    label: String,
    subLabel: String,
    activeColor: Color,
    baseColor: Color,
    width: Dp,
    height: Dp,
    highlighted: Boolean,
    onPressChanged: (Boolean) -> Unit,
) {
    var pressed by remember { mutableStateOf(false) }
    val active = pressed || highlighted

    Box(
        modifier = Modifier
            .width(width)
            .height(height)
            .clip(RoundedCornerShape(14.dp))
            .background(if (active) activeColor.copy(alpha = 0.34f) else baseColor)
            .border(
                width = if (active) 2.dp else 1.dp,
                color = if (active) activeColor else ApexColors.Hairline,
                shape = RoundedCornerShape(14.dp),
            )
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    pressed = true
                    onPressChanged(true)
                    while (true) {
                        val ev = awaitPointerEvent()
                        val change = ev.changes.firstOrNull { it.id == down.id }
                        if (change == null || !change.pressed || ev.type == PointerEventType.Release) {
                            break
                        }
                        change.consume()
                    }
                    pressed = false
                    onPressChanged(false)
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = label,
                color = if (active) Color.White else ApexColors.TextPrimary,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 14.sp,
                letterSpacing = 1.sp,
            )
            Text(
                text = subLabel,
                color = if (active) activeColor else ApexColors.TextMuted,
                fontWeight = FontWeight.SemiBold,
                fontSize = 10.sp,
                letterSpacing = 0.8.sp,
            )
        }
    }
}
