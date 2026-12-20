package com.apexpass.racing.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object ApexColors {
    val Obsidian = Color(0xFF0B0F14)
    val SurfaceDark = Color(0xCC0F151D)
    val SurfaceSolid = Color(0xFF141B25)
    val Hairline = Color(0x28FFFFFF)
    val Amber = Color(0xFFF59E0B)
    val AmberDark = Color(0xFFD97706)
    val Cyan = Color(0xFF06B6D4)
    val CorsaRed = Color(0xFFEF4444)
    val TextPrimary = Color(0xFFF8FAFC)
    val TextMuted = Color(0xFF94A3B8)
}

private val ApexScheme = darkColorScheme(
    primary = ApexColors.Amber,
    onPrimary = ApexColors.Obsidian,
    secondary = ApexColors.Cyan,
    background = ApexColors.Obsidian,
    surface = ApexColors.SurfaceSolid,
    error = ApexColors.CorsaRed,
    onBackground = ApexColors.TextPrimary,
    onSurface = ApexColors.TextPrimary,
)

@Composable
fun ApexPassTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = ApexScheme,
        content = content,
    )
}
