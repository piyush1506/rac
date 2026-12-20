package com.apexpass.racing.gl

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.opengl.GLES30
import android.opengl.GLUtils
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.random.Random

class PbrTextureSet(
    val asphaltAlbedo: Int,
    val asphaltNormal: Int,
    val asphaltRoughness: Int,
    val curbAlbedo: Int,
    val rockAlbedo: Int,
    val rockNormal: Int,
    val carbonAlbedo: Int,
    val bannerAlbedo: Int,
    val smokeSprite: Int,
) {
    fun release() {
        val ids = intArrayOf(
            asphaltAlbedo, asphaltNormal, asphaltRoughness,
            curbAlbedo, rockAlbedo, rockNormal,
            carbonAlbedo, bannerAlbedo, smokeSprite,
        )
        GLES30.glDeleteTextures(ids.size, ids, 0)
    }
}

object ProceduralTextures {
    private const val GL_TEXTURE_MAX_ANISOTROPY_EXT = 0x84FE

    fun createAll(anisotropy: Float): PbrTextureSet {
        val (asphA, asphN, asphR) = buildAsphaltMaps()
        val (rockA, rockN) = buildRockMaps()
        return PbrTextureSet(
            asphaltAlbedo = uploadBitmap(asphA, true, anisotropy),
            asphaltNormal = uploadBitmap(asphN, true, anisotropy),
            asphaltRoughness = uploadBitmap(asphR, true, anisotropy),
            curbAlbedo = uploadBitmap(buildCurbBitmap(), true, anisotropy),
            rockAlbedo = uploadBitmap(rockA, true, anisotropy),
            rockNormal = uploadBitmap(rockN, true, anisotropy),
            carbonAlbedo = uploadBitmap(buildCarbonBitmap(), true, anisotropy),
            bannerAlbedo = uploadBitmap(buildCheckeredBanner(), false, anisotropy),
            smokeSprite = uploadBitmap(buildSoftSprite(), false, 1f),
        )
    }

    private fun uploadBitmap(bmp: Bitmap, repeat: Boolean, anisotropy: Float): Int {
        val ids = IntArray(1)
        GLES30.glGenTextures(1, ids, 0)
        val tex = ids[0]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex)
        val wrap = if (repeat) GLES30.GL_REPEAT else GLES30.GL_CLAMP_TO_EDGE
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, wrap)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, wrap)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, bmp, 0)
        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
        if (anisotropy > 1f) {
            val exts = GLES30.glGetString(GLES30.GL_EXTENSIONS) ?: ""
            if (exts.contains("GL_EXT_texture_filter_anisotropic")) {
                GLES30.glTexParameterf(
                    GLES30.GL_TEXTURE_2D,
                    GL_TEXTURE_MAX_ANISOTROPY_EXT,
                    min(8f, anisotropy),
                )
            }
        }
        bmp.recycle()
        return tex
    }

    private fun buildAsphaltMaps(): Triple<Bitmap, Bitmap, Bitmap> {
        val size = 512
        val albedo = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val rough = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val height = FloatArray(size * size)
        val rng = Random(42)

        for (y in 0 until size) {
            for (x in 0 until size) {
                val u = x.toFloat() / size
                val grain = (rng.nextFloat() - 0.5f) * 26f
                // Subtle worn tire lanes for Asphalt-style sunset sheen
                val tireL = abs(u - 0.30f)
                val tireR = abs(u - 0.70f)
                val wear = (max(0f, 1f - tireL / 0.14f) + max(0f, 1f - tireR / 0.14f)).coerceAtMost(1f)
                val baseVal = (40f - wear * 7f + grain).coerceIn(18f, 92f).toInt()
                albedo.setPixel(x, y, Color.rgb(baseVal, baseVal + 2, baseVal + 5))

                val roughVal = (198f - wear * 78f + grain * 0.9f).coerceIn(65f, 240f).toInt()
                rough.setPixel(x, y, Color.rgb(roughVal, roughVal, roughVal))
                height[y * size + x] = (baseVal / 255f)
            }
        }

        val c = Canvas(albedo)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        // Outer white shoulder lines
        paint.color = Color.rgb(228, 232, 238)
        c.drawRect(size * 0.03f, 0f, size * 0.055f, size.toFloat(), paint)
        c.drawRect(size * 0.945f, 0f, size * 0.97f, size.toFloat(), paint)
        // Racing dashed center line (amber/gold alpine pass stripe)
        paint.color = Color.rgb(245, 170, 32)
        c.drawRect(size * 0.488f, size * 0.12f, size * 0.512f, size * 0.42f, paint)
        c.drawRect(size * 0.488f, size * 0.62f, size * 0.512f, size * 0.92f, paint)

        val normal = heightToNormalBitmap(height, size, 2.2f)
        return Triple(albedo, normal, rough)
    }

    private fun buildCurbBitmap(): Bitmap {
        val size = 256
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val p = Paint()
        for (i in 0 until 4) {
            p.color = if (i % 2 == 0) Color.rgb(218, 36, 46) else Color.rgb(236, 240, 244)
            c.drawRect(0f, i * (size / 4f), size.toFloat(), (i + 1) * (size / 4f), p)
        }
        return bmp
    }

    private fun buildRockMaps(): Pair<Bitmap, Bitmap> {
        val size = 256
        val albedo = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val height = FloatArray(size * size)
        val rng = Random(1337)
        for (y in 0 until size) {
            for (x in 0 until size) {
                val band = kotlin.math.sin(y * 0.08 + kotlin.math.cos(x * 0.05) * 2.2).toFloat()
                val noise = (rng.nextFloat() - 0.5f) * 32f
                val v = (108f + band * 24f + noise).coerceIn(52f, 180f).toInt()
                albedo.setPixel(x, y, Color.rgb(v + 6, v + 3, v - 2))
                height[y * size + x] = v / 255f
            }
        }
        return albedo to heightToNormalBitmap(height, size, 3.0f)
    }

    private fun buildCarbonBitmap(): Bitmap {
        val size = 128
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        for (y in 0 until size) {
            for (x in 0 until size) {
                val cell = ((x / 8) + (y / 8)) % 2
                val v = if (cell == 0) 26 + ((x + y) % 8) else 44 + ((x - y).let { abs(it) % 8 })
                bmp.setPixel(x, y, Color.rgb(v, v + 2, v + 5))
            }
        }
        return bmp
    }

    private fun buildCheckeredBanner(): Bitmap {
        val w = 512
        val h = 128
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val p = Paint()
        p.shader = LinearGradient(0f, 0f, w.toFloat(), 0f, Color.rgb(16, 20, 28), Color.rgb(28, 34, 46), Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), p)
        p.shader = null
        val cell = 32
        for (y in 0 until 4) {
            for (x in 0 until 3) {
                p.color = if ((x + y) % 2 == 0) Color.WHITE else Color.rgb(18, 22, 28)
                c.drawRect((x * cell).toFloat(), (y * cell).toFloat(), ((x + 1) * cell).toFloat(), ((y + 1) * cell).toFloat(), p)
                c.drawRect((w - (x + 1) * cell).toFloat(), (y * cell).toFloat(), (w - x * cell).toFloat(), ((y + 1) * cell).toFloat(), p)
            }
        }
        p.color = Color.rgb(245, 158, 11)
        c.drawRect(96f, 0f, w - 96f, 10f, p)
        c.drawRect(96f, h - 10f, w - 96f, h.toFloat(), p)
        p.color = Color.WHITE
        p.textSize = 44f
        p.isFakeBoldText = true
        p.textAlign = Paint.Align.CENTER
        c.drawText("APEX PASS", w / 2f, h / 2f + 15f, p)
        return bmp
    }

    private fun buildSoftSprite(): Bitmap {
        val size = 128
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.shader = RadialGradient(
            size / 2f, size / 2f, size / 2f,
            intArrayOf(Color.argb(255, 255, 255, 255), Color.argb(140, 255, 255, 255), Color.argb(0, 255, 255, 255)),
            floatArrayOf(0f, 0.42f, 1f),
            Shader.TileMode.CLAMP,
        )
        c.drawCircle(size / 2f, size / 2f, size / 2f, p)
        return bmp
    }

    private fun heightToNormalBitmap(height: FloatArray, size: Int, strength: Float): Bitmap {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        for (y in 0 until size) {
            val y0 = (y - 1 + size) % size
            val y1 = (y + 1) % size
            for (x in 0 until size) {
                val x0 = (x - 1 + size) % size
                val x1 = (x + 1) % size
                val dx = (height[y * size + x1] - height[y * size + x0]) * strength
                val dy = (height[y1 * size + x] - height[y0 * size + x]) * strength
                val dz = 1f
                val len = hypot(hypot(dx, dy), dz).coerceAtLeast(1e-5f)
                val r = ((-dx / len) * 0.5f + 0.5f).coerceIn(0f, 1f) * 255f
                val g = ((-dy / len) * 0.5f + 0.5f).coerceIn(0f, 1f) * 255f
                val b = ((dz / len) * 0.5f + 0.5f).coerceIn(0f, 1f) * 255f
                bmp.setPixel(x, y, Color.rgb(r.toInt(), g.toInt(), b.toInt()))
            }
        }
        return bmp
    }
}
