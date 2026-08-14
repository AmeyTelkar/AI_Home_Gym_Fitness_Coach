"""
KinetiX — FastAPI Backend Server
Main entry point with WebSocket live analysis and REST endpoints.
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect  # type: ignore
from fastapi.middleware.cors import CORSMiddleware  # type: ignore
from contextlib import asynccontextmanager
import json
import base64
import numpy as np  # type: ignore
import cv2  # type: ignore


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize the KinetiX AI pipeline on startup."""
    from ai.inference_pipeline import KinetiXPipeline  # pyre-ignore

    app.state.pipeline = KinetiXPipeline()
    yield


app = FastAPI(
    title="KinetiX API",
    description="AI Biomechanical Coach — Exercise Recognition & Form Analysis",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from routers import analysis, sessions  # type: ignore

app.include_router(analysis.router, prefix="/api/analysis", tags=["Analysis"])
app.include_router(sessions.router, prefix="/api/sessions", tags=["Sessions"])

# Serve converted playback videos
from fastapi.staticfiles import StaticFiles  # type: ignore
import os as _os
_static_dir = _os.path.join(_os.path.dirname(__file__), "static")
_os.makedirs(_static_dir, exist_ok=True)
app.mount("/static", StaticFiles(directory=_static_dir), name="static")


@app.get("/health")
async def health():
    """Health check endpoint — returns model status and available classes."""
    pipeline = app.state.pipeline
    return {
        "status": "ok",
        "model_loaded": pipeline.model_loaded,
        "training_mode": pipeline.training_mode,
        "classes": sorted(list(pipeline.trained_classes)),
    }


@app.get("/api/network-info")
async def network_info():
    """Return the machine's LAN IP so frontend can build correct QR code URL."""
    import socket
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        s.connect(("8.8.8.8", 80))
        lan_ip = s.getsockname()[0]
        s.close()
    except Exception:
        lan_ip = "127.0.0.1"
    return {"lan_ip": lan_ip}


# ── WebSocket Connection Manager ──────────────────
# Tracks all connected /ws/live clients so results from one client (phone)
# can be broadcast to all others (laptop dashboard).
_live_clients: set = set()
import asyncio as _asyncio


async def _broadcast_result(result: dict, sender_ws):
    """Send result to ALL connected clients including the sender."""
    dead = []
    for client in list(_live_clients):
        try:
            await client.send_json(result)
        except Exception:
            dead.append(client)
    for d in dead:
        _live_clients.discard(d)


@app.websocket("/ws/live")
async def ws_live(ws: WebSocket):
    """
    WebSocket endpoint for real-time live analysis.
    Supports two modes:
    - SENDER (phone): sends frames, receives results
    - LISTENER (laptop in mobile mode): receives results from other senders
    All results are broadcast to ALL connected clients.
    """
    await ws.accept()
    _live_clients.add(ws)
    await ws.send_json({"type": "connected"})
    pipeline = ws.app.state.pipeline

    try:
        while True:
            try:
                # Wait for data with a timeout — allows listener clients to stay alive
                data = await _asyncio.wait_for(ws.receive_text(), timeout=30.0)
            except _asyncio.TimeoutError:
                # Keep-alive: send a ping to check if client is still connected
                try:
                    await ws.send_json({"type": "ping"})
                except Exception:
                    break
                continue

            payload = json.loads(data)

            # Handle pong/keepalive from client
            if payload.get("type") == "pong":
                continue

            if "frame" not in payload:
                await ws.send_json({"type": "error", "msg": "No frame data"})
                continue

            try:
                img_bytes = base64.b64decode(payload["frame"])
                nparr = np.frombuffer(img_bytes, np.uint8)
                frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

                if frame is None:
                    await ws.send_json(
                        {"type": "error", "msg": "Invalid frame — decode failed"}
                    )
                    continue

                # Downsize large frames for faster inference
                h, w = frame.shape[:2]
                if max(h, w) > 480:
                    scale = 480 / max(h, w)
                    frame = cv2.resize(frame, (int(w * scale), int(h * scale)))

                exercise = payload.get("exercise")
                
                # Run the main pipeline (TBAN + Form Rules)
                result = pipeline.process_frame(frame, exercise_override=exercise)
                
                # Determine which exercise to use for rep counting
                # (Either explicitly locked from frontend, or auto-detected by TBAN)
                active_ex = exercise or result.get("exercise_class")
                rep_done = False

                if result.get("status") == "ok" and active_ex and active_ex != "Unknown" and result.get("is_fitness_exercise"):
                    # Initialize or reinitialize rep counter if exercise changes
                    if not hasattr(ws.state, 'rep_counter') or getattr(ws.state, 'active_exercise', None) != active_ex:
                        from nexus.rep_counter import RepCounter
                        ws.state.rep_counter = RepCounter(active_ex)
                        ws.state.active_exercise = active_ex
                    
                    if pipeline.last_angles is not None:
                        from nexus.angle_engine import compute_bilateral_angles
                        lms = result.get("landmarks", [])
                        if lms and len(lms) >= 33:
                            angles = compute_bilateral_angles(lms)
                            _, _, rep_done, _ = ws.state.rep_counter.update(angles)
                
                result["rep_done"] = rep_done
                
                result["type"] = "result"

                # Broadcast result to ALL connected clients (phone + laptop)
                await _broadcast_result(result, ws)

            except Exception as e:
                await ws.send_json({"type": "error", "msg": str(e)})

    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        _live_clients.discard(ws)
