# Apex Pass — Native Android (Kotlin + OpenGL ES 3.0)

Standalone Android Studio project for **Apex Pass**, a high-detail 3D mountain racing game built with **Kotlin**, **OpenGL ES 3.0 PBR shaders**, **Jetpack Compose**, **AudioTrack procedural audio**, and **OkHttp WebSocket** real-time multiplayer.

## Requirements
- **Android Studio Ladybug / Meerkat** (or newer)
- **JDK 17**
- **Android SDK 35** (minSdk 26 / Android 8.0+)
- Device or emulator with **OpenGL ES 3.0** hardware support

## How to Open & Build APK
1. Open **Android Studio** → **Open** → select this `/android` folder.
2. Let Gradle sync (`gradle-8.10.2`, `AGP 8.7.3`, `Kotlin 2.0.21`).
3. Connect a physical Android phone (recommended for 60 FPS PBR & multi-touch wheel/pedals) or start an API 30+ emulator.
4. Click **Run** or **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## Features Included
- **Asphalt-style OpenGL ES 3.0 PBR Engine**: Cook-Torrance BRDF, automotive clearcoat lacquer, tangent-space normal/roughness maps, procedural environment sky reflections, dynamic directional shadow mapping (PCF), atmospheric fog, headlight beams, tunnel amber lights, and ACES Filmic tone mapping.
- **Mobile Quality Presets**: Instant switching between **Low**, **Medium**, **High**, and **Ultra** (controls dynamic render scale, shadow resolution, normal/clearcoat shaders, particle budget, foliage density, and draw distance).
- **2 Mountain Tracks × 3 Lighting Modes**:
  - `Redline Summit Pass` (Point-to-Point, ~1.95 km, rock tunnel & suspension bridge)
  - `Col de Apex Loop` (2-Lap Circuit, ~1.38 km/lap, viaduct & tunnel)
  - **Day**, **Sunset**, and **Night** presets with sky dome & night stars
- **4 Composite Supercars**: `Valkyrie GT`, `Apex Stradale`, `Summit V12`, `Kuro Rally RS` with 7 metallic paints, carbon aero kits, spinning/steering wheels, brake-reactive taillights, and twin cyan Nitro flames.
- **Dr. Driving–style Steering Wheel & Multi-Touch Pedals**: Isolated pointer-ID controls so you can drag the steering wheel (with self-centering spring & tap-hub horn) while holding **Gas**, **Brake**, **Drift**, and **Nitro** simultaneously.
- **3 Camera Views**: **Chase**, **Cockpit** (with A-pillars & dashboard cowl), and **Hood**.
- **Online Multiplayer + Offline Solo vs AI**: Connects via OkHttp WebSocket directly to the live **Apex Pass** server protocol for cross-play rooms with the web edition. Change the server endpoint anytime in **Settings → Multiplayer WebSocket URL**.
