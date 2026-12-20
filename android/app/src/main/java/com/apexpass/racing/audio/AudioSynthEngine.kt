package com.apexpass.racing.audio

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random

class AudioSynthEngine {
    private val sampleRate = 22050
    private val bufferSamples = 512

    @Volatile private var running = false
    @Volatile private var muted = false
    @Volatile private var engineActive = false
    @Volatile private var speedNorm = 0f
    @Volatile private var drifting = false
    @Volatile private var nitro = false

    @Volatile private var toneFreq = 0f
    @Volatile private var toneGain = 0f
    @Volatile private var toneSamplesLeft = 0
    @Volatile private var bumpSamplesLeft = 0

    private var audioThread: Thread? = null
    private var track: AudioTrack? = null

    fun setMuted(value: Boolean) {
        muted = value
    }

    fun updateContinuous(active: Boolean, speedNorm: Float, drifting: Boolean, nitro: Boolean) {
        this.engineActive = active
        this.speedNorm = speedNorm.coerceIn(0f, 1.3f)
        this.drifting = drifting
        this.nitro = nitro
    }

    fun playCountdownBeep(isGo: Boolean) {
        if (muted) return
        toneFreq = if (isGo) 940f else 470f
        toneGain = if (isGo) 0.34f else 0.24f
        toneSamplesLeft = (sampleRate * (if (isGo) 0.38f else 0.16f)).toInt()
    }

    fun playHorn() {
        if (muted) return
        toneFreq = 415f
        toneGain = 0.28f
        toneSamplesLeft = (sampleRate * 0.26f).toInt()
    }

    fun playBump() {
        if (muted) return
        bumpSamplesLeft = (sampleRate * 0.18f).toInt()
    }

    fun playFinishFanfare() {
        if (muted) return
        toneFreq = 660f
        toneGain = 0.30f
        toneSamplesLeft = (sampleRate * 0.55f).toInt()
    }

    fun start() {
        if (running) return
        running = true
        val minBuf = AudioTrack.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        ).coerceAtLeast(bufferSamples * 4)

        val audioTrack = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setSampleRate(sampleRate)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build()
            )
            .setBufferSizeInBytes(minBuf)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build()
        track = audioTrack
        audioTrack.play()

        audioThread = Thread({
            val pcm = ShortArray(bufferSamples)
            val twoPi = (PI * 2.0) / sampleRate
            var phase1 = 0.0
            var phase2 = 0.0
            var phaseTurbo = 0.0
            var phaseTone = 0.0
            var lpNoise = 0f
            val rng = Random(9)

            while (running) {
                if (muted) {
                    pcm.fill(0)
                    audioTrack.write(pcm, 0, pcm.size)
                    continue
                }
                val active = engineActive
                val sp = speedNorm
                val driftNow = drifting
                val nitroNow = nitro
                val baseHz = 62.0 + sp * 195.0 + if (nitroNow) 48.0 else 0.0
                val turboHz = 520.0 + sp * 950.0 + if (nitroNow) 380.0 else 0.0

                for (i in 0 until bufferSamples) {
                    var s = 0.0
                    if (active) {
                        phase1 += baseHz * twoPi
                        phase2 += (baseHz * 2.01) * twoPi
                        phaseTurbo += turboHz * twoPi
                        // Dual-harmonic sporty engine roar
                        val saw1 = ((phase1 / (PI * 2.0)) % 1.0) * 2.0 - 1.0
                        val engine = saw1 * 0.55 + sin(phase2) * 0.35
                        s += engine * (0.14 + sp * 0.14)
                        // Subtle turbo & nitro turbine whine
                        val turboGain = if (nitroNow) 0.10 else (sp * 0.04)
                        s += sin(phaseTurbo) * turboGain
                    }

                    val noise = (rng.nextFloat() * 2f - 1f)
                    lpNoise += (noise - lpNoise) * 0.25f

                    if (active && driftNow) {
                        s += (noise - lpNoise) * 0.16
                    }
                    if (active && nitroNow) {
                        s += lpNoise * 0.22
                    }

                    if (bumpSamplesLeft > 0) {
                        bumpSamplesLeft--
                        val env = bumpSamplesLeft / (sampleRate * 0.18f)
                        s += lpNoise * env * 0.45
                    }

                    if (toneSamplesLeft > 0) {
                        toneSamplesLeft--
                        phaseTone += toneFreq * twoPi
                        val env = (toneSamplesLeft / (sampleRate * 0.08f)).coerceAtMost(1f)
                        s += sin(phaseTone) * toneGain * env
                    }

                    val clamped = s.coerceIn(-0.95, 0.95)
                    pcm[i] = (clamped * Short.MAX_VALUE).toInt().toShort()
                }
                audioTrack.write(pcm, 0, pcm.size)
            }
        }, "ApexAudioSynth").apply {
            priority = Thread.MAX_PRIORITY
            start()
        }
    }

    fun release() {
        running = false
        try {
            audioThread?.join(250)
        } catch (_: InterruptedException) {
        }
        audioThread = null
        try {
            track?.pause()
            track?.flush()
            track?.release()
        } catch (_: Exception) {
        }
        track = null
    }
}
