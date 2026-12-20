package com.apexpass.racing.net

import android.os.Handler
import android.os.Looper
import com.apexpass.racing.core.CarId
import com.apexpass.racing.core.RacerState
import com.apexpass.racing.core.RoomSnapshot
import com.apexpass.racing.core.RoomStatus
import com.apexpass.racing.core.TimeOfDay
import com.apexpass.racing.core.TrackId
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject
import java.util.ArrayDeque
import java.util.concurrent.TimeUnit

data class RaceTickRacer(
    val id: String,
    val s: Float,
    val lap: Int,
    val t: Float,
    val lateral: Float,
    val speedKmh: Int,
    val heading: Float,
    val pitch: Float,
    val steer: Float,
    val drifting: Boolean,
    val nitroActive: Boolean,
    val finished: Boolean,
    val finishTimeMs: Long?,
    val position: Int,
    val topSpeedKmh: Int,
    val driftTimeSec: Float,
)

interface MultiplayerListener {
    fun onConnectionChange(connected: Boolean)
    fun onWelcome(id: String)
    fun onRoomSnapshot(room: RoomSnapshot)
    fun onCountdown(sec: Int)
    fun onTick(raceElapsedMs: Long, racers: List<RaceTickRacer>)
    fun onRacerFinished(racerId: String, name: String, finishTimeMs: Long)
    fun onRaceFinished(room: RoomSnapshot)
    fun onRoomLeft()
    fun onError(message: String)
}

/**
 * OkHttp WebSocket client compatible with the existing Apex Pass Node/ws server protocol.
 */
class MultiplayerClient(
    private var serverUrl: String,
    private val listener: MultiplayerListener,
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val client = OkHttpClient.Builder()
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .pingInterval(20, TimeUnit.SECONDS)
        .build()

    private var ws: WebSocket? = null
    private var disposed = false
    private var retryMs = 1200L
    private val pendingQueue = ArrayDeque<String>()

    fun connect() {
        if (disposed || ws != null) return
        val url = serverUrl.trim()
        if (!url.startsWith("ws://") && !url.startsWith("wss://")) {
            listener.onError("Server URL must start with ws:// or wss://")
            return
        }
        val req = Request.Builder().url(url).build()
        ws = client.newWebSocket(req, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                if (disposed) {
                    webSocket.close(1000, "disposed")
                    return
                }
                retryMs = 1200L
                mainHandler.post { listener.onConnectionChange(true) }
                synchronized(pendingQueue) {
                    while (pendingQueue.isNotEmpty()) {
                        val msg = pendingQueue.pollFirst() ?: break
                        webSocket.send(msg)
                    }
                }
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                handleMessage(text)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                handleDisconnect(webSocket)
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                handleDisconnect(webSocket)
            }
        })
    }

    fun updateServerUrl(newUrl: String) {
        val cleaned = newUrl.trim()
        if (cleaned == serverUrl) return
        serverUrl = cleaned
        disconnectSocket()
        retryMs = 1200L
        connect()
    }

    private fun handleDisconnect(socket: WebSocket) {
        if (ws === socket) ws = null
        mainHandler.post { listener.onConnectionChange(false) }
        if (!disposed) {
            val delay = retryMs
            retryMs = (retryMs * 1.5).toLong().coerceAtMost(8000L)
            mainHandler.postDelayed({ connect() }, delay)
        }
    }

    private fun handleMessage(raw: String) {
        val obj = try {
            JSONObject(raw)
        } catch (_: Exception) {
            return
        }
        when (obj.optString("type")) {
            "welcome" -> {
                val id = obj.optString("id")
                if (id.isNotEmpty()) mainHandler.post { listener.onWelcome(id) }
            }
            "room:snapshot" -> {
                obj.optJSONObject("room")?.let { parseRoom(it) }?.let { room ->
                    mainHandler.post { listener.onRoomSnapshot(room) }
                }
            }
            "race:countdown" -> {
                val sec = obj.optInt("countdownSec", 0)
                mainHandler.post { listener.onCountdown(sec) }
            }
            "race:tick" -> {
                val elapsed = obj.optLong("raceElapsedMs", 0L)
                val arr = obj.optJSONArray("racers") ?: JSONArray()
                val list = ArrayList<RaceTickRacer>(arr.length())
                for (i in 0 until arr.length()) {
                    val r = arr.optJSONObject(i) ?: continue
                    list.add(
                        RaceTickRacer(
                            id = r.optString("id"),
                            s = r.optDouble("s", 0.0).toFloat(),
                            lap = r.optInt("lap", 1),
                            t = r.optDouble("t", 0.0).toFloat(),
                            lateral = r.optDouble("lateral", 0.0).toFloat(),
                            speedKmh = r.optInt("speedKmh", 0),
                            heading = r.optDouble("heading", 0.0).toFloat(),
                            pitch = r.optDouble("pitch", 0.0).toFloat(),
                            steer = r.optDouble("steer", 0.0).toFloat(),
                            drifting = r.optBoolean("drifting", false),
                            nitroActive = r.optBoolean("nitroActive", false),
                            finished = r.optBoolean("finished", false),
                            finishTimeMs = if (r.isNull("finishTimeMs")) null else r.optLong("finishTimeMs"),
                            position = r.optInt("position", 1),
                            topSpeedKmh = r.optInt("topSpeedKmh", 0),
                            driftTimeSec = r.optDouble("driftTimeSec", 0.0).toFloat(),
                        )
                    )
                }
                mainHandler.post { listener.onTick(elapsed, list) }
            }
            "race:racerFinished" -> {
                val rid = obj.optString("racerId")
                val name = obj.optString("name")
                val ms = obj.optLong("finishTimeMs", 0L)
                mainHandler.post { listener.onRacerFinished(rid, name, ms) }
            }
            "race:finished" -> {
                obj.optJSONObject("room")?.let { parseRoom(it) }?.let { room ->
                    mainHandler.post { listener.onRaceFinished(room) }
                }
            }
            "room:left" -> mainHandler.post { listener.onRoomLeft() }
            "error" -> {
                val msg = obj.optString("message", "Multiplayer error")
                mainHandler.post { listener.onError(msg) }
            }
        }
    }

    private fun parseRoom(o: JSONObject): RoomSnapshot {
        val arr = o.optJSONArray("racers") ?: JSONArray()
        val racers = ArrayList<RacerState>(arr.length())
        for (i in 0 until arr.length()) {
            val r = arr.optJSONObject(i) ?: continue
            racers.add(
                RacerState(
                    id = r.optString("id"),
                    name = r.optString("name", "Driver"),
                    isAI = r.optBoolean("isAI", false),
                    carId = CarId.fromWire(r.optString("carId")),
                    paintHex = r.optString("paintHex", "#F59E0B"),
                    ready = r.optBoolean("ready", true),
                    s = r.optDouble("s", 0.0).toFloat(),
                    lap = r.optInt("lap", 1),
                    t = r.optDouble("t", 0.0).toFloat(),
                    lateral = r.optDouble("lateral", 0.0).toFloat(),
                    speedKmh = r.optInt("speedKmh", 0),
                    heading = r.optDouble("heading", 0.0).toFloat(),
                    pitch = r.optDouble("pitch", 0.0).toFloat(),
                    steer = r.optDouble("steer", 0.0).toFloat(),
                    drifting = r.optBoolean("drifting", false),
                    nitroActive = r.optBoolean("nitroActive", false),
                    finished = r.optBoolean("finished", false),
                    finishTimeMs = if (r.isNull("finishTimeMs")) null else r.optLong("finishTimeMs"),
                    topSpeedKmh = r.optInt("topSpeedKmh", 0),
                    driftTimeSec = r.optDouble("driftTimeSec", 0.0).toFloat(),
                    position = r.optInt("position", i + 1),
                    connected = r.optBoolean("connected", true),
                    gridSlot = r.optInt("gridSlot", i),
                )
            )
        }
        return RoomSnapshot(
            code = o.optString("code"),
            isPrivate = o.optBoolean("isPrivate", false),
            trackId = TrackId.fromWire(o.optString("trackId")),
            timeOfDay = TimeOfDay.fromWire(o.optString("timeOfDay")),
            laps = o.optInt("laps", 1),
            status = RoomStatus.fromWire(o.optString("status")),
            hostId = o.optString("hostId"),
            countdownSec = o.optInt("countdownSec", 0),
            raceElapsedMs = o.optLong("raceElapsedMs", 0L),
            racers = racers,
        )
    }

    private fun send(json: JSONObject) {
        val text = json.toString()
        val socket = ws
        if (socket != null) {
            val ok = socket.send(text)
            if (!ok && json.optString("type") != "race:state") {
                synchronized(pendingQueue) {
                    if (pendingQueue.size < 20) pendingQueue.addLast(text)
                }
            }
        } else if (!disposed && json.optString("type") != "race:state") {
            synchronized(pendingQueue) {
                if (pendingQueue.size < 20) pendingQueue.addLast(text)
            }
            connect()
        }
    }

    fun quickMatch(name: String, carId: CarId, paintHex: String, trackId: TrackId, timeOfDay: TimeOfDay) {
        send(
            JSONObject()
                .put("type", "room:quickMatch")
                .put("name", name)
                .put("carId", carId.wireId)
                .put("paintHex", paintHex)
                .put("trackId", trackId.wireId)
                .put("timeOfDay", timeOfDay.wireId)
        )
    }

    fun createRoom(name: String, carId: CarId, paintHex: String, trackId: TrackId, timeOfDay: TimeOfDay) {
        send(
            JSONObject()
                .put("type", "room:create")
                .put("name", name)
                .put("carId", carId.wireId)
                .put("paintHex", paintHex)
                .put("trackId", trackId.wireId)
                .put("timeOfDay", timeOfDay.wireId)
                .put("isPrivate", true)
        )
    }

    fun joinRoom(code: String, name: String, carId: CarId, paintHex: String) {
        send(
            JSONObject()
                .put("type", "room:join")
                .put("code", code.trim().uppercase())
                .put("name", name)
                .put("carId", carId.wireId)
                .put("paintHex", paintHex)
        )
    }

    fun updateConfig(trackId: TrackId, timeOfDay: TimeOfDay) {
        send(
            JSONObject()
                .put("type", "room:updateConfig")
                .put("trackId", trackId.wireId)
                .put("timeOfDay", timeOfDay.wireId)
        )
    }

    fun updatePlayer(name: String, carId: CarId, paintHex: String) {
        send(
            JSONObject()
                .put("type", "room:updatePlayer")
                .put("name", name)
                .put("carId", carId.wireId)
                .put("paintHex", paintHex)
        )
    }

    fun startRace() = send(JSONObject().put("type", "room:start"))
    fun rematch() = send(JSONObject().put("type", "room:rematch"))
    fun leaveRoom() = send(JSONObject().put("type", "room:leave"))

    fun sendRaceState(
        s: Float, t: Float, lap: Int, lateral: Float,
        speedKmh: Int, heading: Float, pitch: Float, steer: Float,
        drifting: Boolean, nitroActive: Boolean,
        topSpeedKmh: Int, driftTimeSec: Float,
    ) {
        send(
            JSONObject()
                .put("type", "race:state")
                .put("s", s)
                .put("t", t)
                .put("lap", lap)
                .put("lateral", lateral)
                .put("speedKmh", speedKmh)
                .put("heading", heading)
                .put("pitch", pitch)
                .put("steer", steer)
                .put("drifting", drifting)
                .put("nitroActive", nitroActive)
                .put("topSpeedKmh", topSpeedKmh)
                .put("driftTimeSec", driftTimeSec)
        )
    }

    private fun disconnectSocket() {
        try {
            ws?.close(1000, "switch")
        } catch (_: Exception) {
        }
        ws = null
    }

    fun dispose() {
        disposed = true
        mainHandler.removeCallbacksAndMessages(null)
        disconnectSocket()
        client.dispatcher.executorService.shutdown()
    }
}
