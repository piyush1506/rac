package com.apexpass.racing.gl

import android.opengl.GLES30
import com.apexpass.racing.core.Vec3
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Interleaved static GPU mesh:
 * pos(3) + normal(3) + uv(2) + color(3) = 11 floats per vertex.
 */
class GlMesh(
    val vao: Int,
    private val vbo: Int,
    private val ibo: Int,
    val indexCount: Int,
) {
    fun draw() {
        if (indexCount == 0) return
        GLES30.glBindVertexArray(vao)
        GLES30.glDrawElements(GLES30.GL_TRIANGLES, indexCount, GLES30.GL_UNSIGNED_INT, 0)
    }

    fun release() {
        val arr = IntArray(1)
        arr[0] = vbo
        GLES30.glDeleteBuffers(1, arr, 0)
        arr[0] = ibo
        GLES30.glDeleteBuffers(1, arr, 0)
        arr[0] = vao
        GLES30.glDeleteVertexArrays(1, arr, 0)
    }
}

class MeshBuilder {
    private val verts = FloatArrayBuilder(4096)
    private val indices = IntArrayBuilder(4096)

    fun vertexCount(): Int = verts.size / 11

    fun addVertex(
        x: Float,
        y: Float,
        z: Float,
        nx: Float,
        ny: Float,
        nz: Float,
        u: Float,
        v: Float,
        r: Float = 1f,
        g: Float = 1f,
        b: Float = 1f,
    ): Int {
        val idx = vertexCount()
        verts.add(x); verts.add(y); verts.add(z)
        verts.add(nx); verts.add(ny); verts.add(nz)
        verts.add(u); verts.add(v)
        verts.add(r); verts.add(g); verts.add(b)
        return idx
    }

    fun addTriangle(a: Int, b: Int, c: Int) {
        indices.add(a); indices.add(b); indices.add(c)
    }

    fun addQuad(
        p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3,
        n: Vec3,
        u0: Float = 0f, v0: Float = 0f,
        u1: Float = 1f, v1: Float = 1f,
        r: Float = 1f, g: Float = 1f, b: Float = 1f,
    ) {
        val a = addVertex(p0.x, p0.y, p0.z, n.x, n.y, n.z, u0, v0, r, g, b)
        val bIdx = addVertex(p1.x, p1.y, p1.z, n.x, n.y, n.z, u1, v0, r, g, b)
        val c = addVertex(p2.x, p2.y, p2.z, n.x, n.y, n.z, u1, v1, r, g, b)
        val d = addVertex(p3.x, p3.y, p3.z, n.x, n.y, n.z, u0, v1, r, g, b)
        addTriangle(a, bIdx, c)
        addTriangle(a, c, d)
    }

    fun addBox(
        cx: Float, cy: Float, cz: Float,
        sx: Float, sy: Float, sz: Float,
        r: Float = 1f, g: Float = 1f, b: Float = 1f,
        topScaleX: Float = 1f,
        topScaleZ: Float = 1f,
        topOffsetZ: Float = 0f,
    ) {
        val hx = sx * 0.5f
        val hy = sy * 0.5f
        val hz = sz * 0.5f
        val tx = hx * topScaleX
        val tz = hz * topScaleZ

        val v0 = Vec3(cx - hx, cy - hy, cz - hz)
        val v1 = Vec3(cx + hx, cy - hy, cz - hz)
        val v2 = Vec3(cx + hx, cy - hy, cz + hz)
        val v3 = Vec3(cx - hx, cy - hy, cz + hz)
        val v4 = Vec3(cx - tx, cy + hy, cz - tz + topOffsetZ)
        val v5 = Vec3(cx + tx, cy + hy, cz - tz + topOffsetZ)
        val v6 = Vec3(cx + tx, cy + hy, cz + tz + topOffsetZ)
        val v7 = Vec3(cx - tx, cy + hy, cz + tz + topOffsetZ)

        addFace(v4, v5, v6, v7, r, g, b) // Top
        addFace(v3, v2, v1, v0, r, g, b) // Bottom
        addFace(v3, v7, v6, v2, r, g, b) // Front (+Z)
        addFace(v1, v5, v4, v0, r, g, b) // Back (-Z)
        addFace(v2, v6, v5, v1, r, g, b) // Right (+X)
        addFace(v0, v4, v7, v3, r, g, b) // Left (-X)
    }

    private fun addFace(a: Vec3, b: Vec3, c: Vec3, d: Vec3, r: Float, g: Float, bl: Float) {
        val n = (b - a).cross(c - a).normalized()
        addQuad(a, b, c, d, n, 0f, 0f, 1f, 1f, r, g, bl)
    }

    /**
     * Cylinder oriented along X axis (ideal for wheels) or Y axis (posts, piers, trees).
     */
    fun addCylinderX(
        cx: Float, cy: Float, cz: Float,
        radius: Float, width: Float,
        segments: Int = 18,
        r: Float = 1f, g: Float = 1f, b: Float = 1f,
    ) {
        val hx = width * 0.5f
        val leftCenter = addVertex(cx - hx, cy, cz, -1f, 0f, 0f, 0.5f, 0.5f, r, g, b)
        val rightCenter = addVertex(cx + hx, cy, cz, 1f, 0f, 0f, 0.5f, 0.5f, r, g, b)
        for (i in 0 until segments) {
            val a0 = (i.toFloat() / segments) * (PI * 2.0).toFloat()
            val a1 = ((i + 1).toFloat() / segments) * (PI * 2.0).toFloat()
            val c0 = cos(a0); val s0 = sin(a0)
            val c1 = cos(a1); val s1 = sin(a1)
            val p0 = addVertex(cx - hx, cy + s0 * radius, cz + c0 * radius, 0f, s0, c0, i.toFloat() / segments, 0f, r, g, b)
            val p1 = addVertex(cx + hx, cy + s0 * radius, cz + c0 * radius, 0f, s0, c0, i.toFloat() / segments, 1f, r, g, b)
            val p2 = addVertex(cx + hx, cy + s1 * radius, cz + c1 * radius, 0f, s1, c1, (i + 1f) / segments, 1f, r, g, b)
            val p3 = addVertex(cx - hx, cy + s1 * radius, cz + c1 * radius, 0f, s1, c1, (i + 1f) / segments, 0f, r, g, b)
            addTriangle(p0, p2, p1)
            addTriangle(p0, p3, p2)

            val lc0 = addVertex(cx - hx, cy + s0 * radius, cz + c0 * radius, -1f, 0f, 0f, c0 * 0.5f + 0.5f, s0 * 0.5f + 0.5f, r, g, b)
            val lc1 = addVertex(cx - hx, cy + s1 * radius, cz + c1 * radius, -1f, 0f, 0f, c1 * 0.5f + 0.5f, s1 * 0.5f + 0.5f, r, g, b)
            addTriangle(leftCenter, lc0, lc1)

            val rc0 = addVertex(cx + hx, cy + s0 * radius, cz + c0 * radius, 1f, 0f, 0f, c0 * 0.5f + 0.5f, s0 * 0.5f + 0.5f, r, g, b)
            val rc1 = addVertex(cx + hx, cy + s1 * radius, cz + c1 * radius, 1f, 0f, 0f, c1 * 0.5f + 0.5f, s1 * 0.5f + 0.5f, r, g, b)
            addTriangle(rightCenter, rc1, rc0)
        }
    }

    fun addCylinderY(
        cx: Float, baseY: Float, cz: Float,
        radiusBottom: Float, radiusTop: Float, height: Float,
        segments: Int = 10,
        r: Float = 1f, g: Float = 1f, b: Float = 1f,
    ) {
        for (i in 0 until segments) {
            val a0 = (i.toFloat() / segments) * (PI * 2.0).toFloat()
            val a1 = ((i + 1).toFloat() / segments) * (PI * 2.0).toFloat()
            val c0 = cos(a0); val s0 = sin(a0)
            val c1 = cos(a1); val s1 = sin(a1)
            val p0 = Vec3(cx + c0 * radiusBottom, baseY, cz + s0 * radiusBottom)
            val p1 = Vec3(cx + c1 * radiusBottom, baseY, cz + s1 * radiusBottom)
            val p2 = Vec3(cx + c1 * radiusTop, baseY + height, cz + s1 * radiusTop)
            val p3 = Vec3(cx + c0 * radiusTop, baseY + height, cz + s0 * radiusTop)
            val n = Vec3(c0 + c1, (radiusBottom - radiusTop) / height.coerceAtLeast(0.1f), s0 + s1).normalized()
            addQuad(p0, p1, p2, p3, n, 0f, 0f, 1f, 1f, r, g, b)
        }
    }

    fun addCone(
        cx: Float, baseY: Float, cz: Float,
        radius: Float, height: Float,
        segments: Int = 8,
        r: Float = 1f, g: Float = 1f, b: Float = 1f,
    ) {
        val apex = Vec3(cx, baseY + height, cz)
        for (i in 0 until segments) {
            val a0 = (i.toFloat() / segments) * (PI * 2.0).toFloat()
            val a1 = ((i + 1).toFloat() / segments) * (PI * 2.0).toFloat()
            val p0 = Vec3(cx + cos(a0) * radius, baseY, cz + sin(a0) * radius)
            val p1 = Vec3(cx + cos(a1) * radius, baseY, cz + sin(a1) * radius)
            val n = (p1 - p0).cross(apex - p0).normalized()
            val i0 = addVertex(p0.x, p0.y, p0.z, n.x, n.y, n.z, 0f, 0f, r, g, b)
            val i1 = addVertex(p1.x, p1.y, p1.z, n.x, n.y, n.z, 1f, 0f, r, g, b)
            val i2 = addVertex(apex.x, apex.y, apex.z, n.x, n.y, n.z, 0.5f, 1f, r, g, b)
            addTriangle(i0, i2, i1)
        }
    }

    fun build(): GlMesh {
        val vData = verts.toArray()
        val iData = indices.toArray()

        val vboBuf = ByteBuffer.allocateDirect(vData.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()
        vboBuf.put(vData).position(0)

        val iboBuf = ByteBuffer.allocateDirect(iData.size * 4).order(ByteOrder.nativeOrder()).asIntBuffer()
        iboBuf.put(iData).position(0)

        val vaos = IntArray(1)
        GLES30.glGenVertexArrays(1, vaos, 0)
        val vao = vaos[0]
        GLES30.glBindVertexArray(vao)

        val bufs = IntArray(2)
        GLES30.glGenBuffers(2, bufs, 0)
        val vbo = bufs[0]
        val ibo = bufs[1]

        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo)
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, vData.size * 4, vboBuf, GLES30.GL_STATIC_DRAW)

        GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, ibo)
        GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, iData.size * 4, iboBuf, GLES30.GL_STATIC_DRAW)

        val stride = 11 * 4
        GLES30.glEnableVertexAttribArray(0)
        GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, 0)
        GLES30.glEnableVertexAttribArray(1)
        GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, 3 * 4)
        GLES30.glEnableVertexAttribArray(2)
        GLES30.glVertexAttribPointer(2, 2, GLES30.GL_FLOAT, false, stride, 6 * 4)
        GLES30.glEnableVertexAttribArray(3)
        GLES30.glVertexAttribPointer(3, 3, GLES30.GL_FLOAT, false, stride, 8 * 4)

        GLES30.glBindVertexArray(0)
        return GlMesh(vao, vbo, ibo, iData.size)
    }
}

private class FloatArrayBuilder(initialCapacity: Int) {
    private var data = FloatArray(initialCapacity)
    var size: Int = 0
        private set

    fun add(v: Float) {
        if (size >= data.size) {
            data = data.copyOf(data.size * 2)
        }
        data[size++] = v
    }

    fun toArray(): FloatArray = data.copyOf(size)
}

private class IntArrayBuilder(initialCapacity: Int) {
    private var data = IntArray(initialCapacity)
    var size: Int = 0
        private set

    fun add(v: Int) {
        if (size >= data.size) {
            data = data.copyOf(data.size * 2)
        }
        data[size++] = v
    }

    fun toArray(): IntArray = data.copyOf(size)
}
