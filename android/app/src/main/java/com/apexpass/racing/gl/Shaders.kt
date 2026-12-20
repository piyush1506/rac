package com.apexpass.racing.gl

import android.opengl.GLES30
import android.util.Log

object Shaders {
    private const val TAG = "ApexShaders"

    const val PBR_VERT = """#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec3 aColor;

uniform mat4 uModel;
uniform mat3 uNormalMat;
uniform mat4 uViewProj;
uniform mat4 uLightViewProj;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out vec3 vColor;
out vec4 vShadowCoord;

void main() {
    vec4 worldPos = uModel * vec4(aPos, 1.0);
    vWorldPos = worldPos.xyz;
    vNormal = normalize(uNormalMat * aNormal);
    vUv = aUv;
    vColor = aColor;
    vShadowCoord = uLightViewProj * worldPos;
    gl_Position = uViewProj * worldPos;
}
"""

    const val PBR_FRAG = """#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec3 vColor;
in vec4 vShadowCoord;

uniform vec3 uCamPos;
uniform vec3 uBaseColor;
uniform float uMetallic;
uniform float uRoughness;
uniform float uClearcoat;
uniform float uClearcoatRoughness;
uniform vec3 uEmissive;
uniform float uAlpha;
uniform float uUvScaleX;
uniform float uUvScaleY;

uniform int uUseAlbedoMap;
uniform int uUseNormalMap;
uniform int uUseRoughnessMap;
uniform int uEnableNormalQuality;
uniform int uEnableClearcoatQuality;
uniform int uEnableReflections;

uniform sampler2D uAlbedoMap;
uniform sampler2D uNormalMap;
uniform sampler2D uRoughnessMap;
uniform sampler2D uShadowMap;

uniform int uShadowEnabled;
uniform int uShadowPcf;
uniform float uShadowTexel;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uHemiSky;
uniform vec3 uHemiGround;
uniform float uHemiIntensity;
uniform vec3 uRimColor;
uniform float uRimIntensity;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uExposure;

uniform vec3 uHeadlightPos;
uniform vec3 uHeadlightDir;
uniform float uHeadlightStrength;

out vec4 fragColor;

const float PI = 3.14159265359;

float distributionGGX(vec3 N, vec3 H, float roughness) {
    float a = roughness * roughness;
    float a2 = a * a;
    float NdotH = max(dot(N, H), 0.0);
    float NdotH2 = NdotH * NdotH;
    float denom = (NdotH2 * (a2 - 1.0) + 1.0);
    return a2 / max(PI * denom * denom, 0.0001);
}

float geometrySchlickGGX(float NdotV, float roughness) {
    float r = (roughness + 1.0);
    float k = (r * r) / 8.0;
    return NdotV / max(NdotV * (1.0 - k) + k, 0.0001);
}

float geometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
    return geometrySchlickGGX(max(dot(N, V), 0.0), roughness) *
           geometrySchlickGGX(max(dot(N, L), 0.0), roughness);
}

vec3 fresnelSchlick(float cosTheta, vec3 F0) {
    return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

float computeShadow(vec4 sc, float ndl) {
    if (uShadowEnabled == 0) return 1.0;
    vec3 proj = sc.xyz / max(sc.w, 0.0001);
    proj = proj * 0.5 + 0.5;
    if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) {
        return 1.0;
    }
    float bias = max(0.0022 * (1.0 - ndl), 0.0006);
    if (uShadowPcf == 0) {
        float d = texture(uShadowMap, proj.xy).r;
        return (proj.z - bias > d) ? 0.36 : 1.0;
    }
    float sum = 0.0;
    for (int x = -1; x <= 1; x++) {
        for (int y = -1; y <= 1; y++) {
            float d = texture(uShadowMap, proj.xy + vec2(float(x), float(y)) * uShadowTexel).r;
            sum += (proj.z - bias > d) ? 0.34 : 1.0;
        }
    }
    return sum / 9.0;
}

vec3 sampleProceduralEnv(vec3 R, float roughness) {
    float h = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 sky = mix(uSkyHorizon, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.55));
    vec3 ground = uHemiGround * 0.55;
    vec3 env = mix(ground, sky, smoothstep(0.42, 0.56, h));
    // Crisp sun specular disk reflection for Asphalt-style automotive sheen
    vec3 L = normalize(uSunDir);
    float sunDot = max(dot(normalize(R), L), 0.0);
    float specExp = mix(220.0, 10.0, roughness * roughness);
    env += uSunColor * pow(sunDot, specExp) * uSunIntensity * 0.85;
    return env;
}

vec3 perturbNormal(vec3 N, vec3 pos, vec2 uv) {
    vec3 tangentNormal = texture(uNormalMap, uv).xyz * 2.0 - 1.0;
    tangentNormal.xy *= 0.72;
    vec3 q1 = dFdx(pos);
    vec3 q2 = dFdy(pos);
    vec2 st1 = dFdx(uv);
    vec2 st2 = dFdy(uv);
    float det = st1.x * st2.y - st2.x * st1.y;
    if (abs(det) < 1e-6) return N;
    vec3 T = normalize(q1 * st2.y - q2 * st1.y);
    vec3 B = normalize(cross(N, T));
    mat3 TBN = mat3(T, B, N);
    return normalize(TBN * tangentNormal);
}

vec3 acesToneMap(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
    vec2 uv = vec2(vUv.x * uUvScaleX, vUv.y * uUvScaleY);
    vec3 base = uBaseColor * vColor;
    if (uUseAlbedoMap == 1) {
        vec3 tex = texture(uAlbedoMap, uv).rgb;
        base *= pow(tex, vec3(2.2));
    }

    float roughness = clamp(uRoughness, 0.05, 1.0);
    if (uUseRoughnessMap == 1 && uEnableNormalQuality == 1) {
        roughness = clamp(mix(roughness * 0.65, min(1.0, roughness * 1.15), texture(uRoughnessMap, uv).r), 0.06, 1.0);
    }

    vec3 N = normalize(vNormal);
    if (uUseNormalMap == 1 && uEnableNormalQuality == 1) {
        N = perturbNormal(N, vWorldPos, uv);
    }
    vec3 V = normalize(uCamPos - vWorldPos);
    float NdotV = max(dot(N, V), 0.001);

    vec3 F0 = mix(vec3(0.04), base, uMetallic);

    // Key sun / moon directional light (Cook-Torrance BRDF)
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(V + L);
    float NdotL = max(dot(N, L), 0.0);
    float NDF = distributionGGX(N, H, roughness);
    float G = geometrySmith(N, V, L, roughness);
    vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
    vec3 spec = (NDF * G * F) / max(4.0 * NdotV * NdotL, 0.001);
    vec3 kD = (vec3(1.0) - F) * (1.0 - uMetallic);
    float shadow = computeShadow(vShadowCoord, NdotL);
    vec3 direct = (kD * base / PI + spec) * uSunColor * uSunIntensity * NdotL * shadow;

    // Optional clearcoat automotive lacquer lobe
    if (uClearcoat > 0.01 && uEnableClearcoatQuality == 1) {
        float cRough = max(0.04, uClearcoatRoughness);
        float cNDF = distributionGGX(N, H, cRough);
        float cG = geometrySmith(N, V, L, cRough);
        float cF = 0.04 + 0.96 * pow(clamp(1.0 - max(dot(H, V), 0.0), 0.0, 1.0), 5.0);
        float cSpec = (cNDF * cG * cF) / max(4.0 * NdotV * NdotL, 0.001);
        direct += vec3(cSpec) * uSunColor * uSunIntensity * NdotL * shadow * uClearcoat;
    }

    // Back rim light to sculpt supercars & alpine ridges
    float rim = pow(clamp(1.0 - NdotV, 0.0, 1.0), 3.2);
    vec3 rimCol = uRimColor * rim * uRimIntensity * (0.3 + 0.7 * max(N.y, 0.0));

    // Hemisphere ambient fill
    float hemiMix = N.y * 0.5 + 0.5;
    vec3 ambient = mix(uHemiGround, uHemiSky, hemiMix) * uHemiIntensity * base * 0.52;

    // Procedural reflection IBL
    vec3 refl = vec3(0.0);
    if (uEnableReflections == 1) {
        vec3 R = reflect(-V, N);
        vec3 env = sampleProceduralEnv(R, roughness);
        vec3 fres = fresnelSchlick(NdotV, F0);
        float envWeight = mix(0.28, 0.92, uMetallic) * (1.0 - roughness * 0.65);
        refl += env * fres * envWeight;
        if (uClearcoat > 0.01 && uEnableClearcoatQuality == 1) {
            vec3 cEnv = sampleProceduralEnv(R, uClearcoatRoughness);
            float cFres = 0.04 + 0.96 * pow(clamp(1.0 - NdotV, 0.0, 1.0), 5.0);
            refl += cEnv * cFres * uClearcoat * 0.9;
        }
    }

    // Real-time player car headlight beam illuminating mountain asphalt at Sunset/Night
    vec3 headCol = vec3(0.0);
    if (uHeadlightStrength > 0.01) {
        vec3 toFrag = vWorldPos - uHeadlightPos;
        float dist = length(toFrag);
        if (dist < 68.0) {
            vec3 dir = toFrag / max(dist, 0.001);
            float cone = smoothstep(0.76, 0.96, dot(dir, normalize(uHeadlightDir)));
            float atten = 1.0 / (1.0 + 0.018 * dist + 0.0024 * dist * dist);
            float hNdl = max(dot(N, -dir), 0.15);
            headCol = base * vec3(1.0, 0.95, 0.84) * cone * atten * hNdl * uHeadlightStrength * 3.2;
        }
    }

    vec3 color = ambient + direct + rimCol + refl + headCol + uEmissive;

    // Exponential squared atmospheric fog
    float fogDist = length(uCamPos - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(fogDist * uFogDensity, 2.0));
    color = mix(color, pow(uFogColor, vec3(2.2)), clamp(fogFactor, 0.0, 1.0));

    // Exposure + ACES Filmic tone mapping + sRGB gamma
    color = acesToneMap(color * uExposure);
    color = pow(color, vec3(1.0 / 2.2));
    fragColor = vec4(color, uAlpha);
}
"""

    const val SHADOW_VERT = """#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uModel;
uniform mat4 uLightViewProj;
void main() {
    gl_Position = uLightViewProj * uModel * vec4(aPos, 1.0);
}
"""

    const val SHADOW_FRAG = """#version 300 es
precision mediump float;
void main() {
}
"""

    const val SKY_VERT = """#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProjNoTrans;
out vec3 vDir;
void main() {
    vDir = aPos;
    vec4 pos = uViewProjNoTrans * vec4(aPos, 1.0);
    gl_Position = pos.xyww;
}
"""

    const val SKY_FRAG = """#version 300 es
precision highp float;
in vec3 vDir;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uShowStars;
out vec4 fragColor;

float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y, 0.0, 1.0);
    vec3 col = mix(uSkyHorizon, uSkyTop, pow(h, 0.52));

    vec3 sun = normalize(uSunDir);
    float sd = max(dot(dir, sun), 0.0);
    col += uSunColor * pow(sd, 12.0) * 0.36;
    col += uSunColor * pow(sd, 320.0) * 1.45;

    if (uShowStars > 0.5 && dir.y > 0.04) {
        vec3 cell = floor(dir * 260.0);
        float s = hash(cell);
        if (s > 0.9945) {
            float b = smoothstep(0.9945, 0.9995, s);
            col += vec3(0.85, 0.92, 1.0) * b * smoothstep(0.04, 0.25, dir.y);
        }
    }
    fragColor = vec4(col, 1.0);
}
"""

    const val PARTICLE_VERT = """#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aSize;
layout(location = 2) in vec4 aColor;
uniform mat4 uViewProj;
uniform float uPointScale;
out vec4 vColor;
void main() {
    vColor = aColor;
    vec4 clip = uViewProj * vec4(aPos, 1.0);
    gl_Position = clip;
    gl_PointSize = clamp((aSize * uPointScale) / max(clip.w, 0.5), 2.0, 120.0);
}
"""

    const val PARTICLE_FRAG = """#version 300 es
precision mediump float;
in vec4 vColor;
uniform sampler2D uSprite;
out vec4 fragColor;
void main() {
    vec4 tex = texture(uSprite, gl_PointCoord);
    fragColor = vec4(vColor.rgb * tex.rgb, vColor.a * tex.a);
}
"""

    fun linkProgram(vertSrc: String, fragSrc: String, name: String): Int {
        val vs = compileShader(GLES30.GL_VERTEX_SHADER, vertSrc, "$name.vert")
        val fs = compileShader(GLES30.GL_FRAGMENT_SHADER, fragSrc, "$name.frag")
        val prog = GLES30.glCreateProgram()
        GLES30.glAttachShader(prog, vs)
        GLES30.glAttachShader(prog, fs)
        GLES30.glLinkProgram(prog)
        val status = IntArray(1)
        GLES30.glGetProgramiv(prog, GLES30.GL_LINK_STATUS, status, 0)
        if (status[0] == 0) {
            val log = GLES30.glGetProgramInfoLog(prog)
            Log.e(TAG, "Link error in $name: $log")
            GLES30.glDeleteProgram(prog)
            throw RuntimeException("Failed to link shader $name: $log")
        }
        GLES30.glDeleteShader(vs)
        GLES30.glDeleteShader(fs)
        return prog
    }

    private fun compileShader(type: Int, src: String, label: String): Int {
        val shader = GLES30.glCreateShader(type)
        GLES30.glShaderSource(shader, src)
        GLES30.glCompileShader(shader)
        val status = IntArray(1)
        GLES30.glGetShaderiv(shader, GLES30.GL_COMPILE_STATUS, status, 0)
        if (status[0] == 0) {
            val log = GLES30.glGetShaderInfoLog(shader)
            Log.e(TAG, "Compile error in $label: $log")
            GLES30.glDeleteShader(shader)
            throw RuntimeException("Failed to compile shader $label: $log")
        }
        return shader
    }
}
