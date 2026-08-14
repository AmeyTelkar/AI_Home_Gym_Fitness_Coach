"""
KinetiX — Sessions Router
Full MongoDB CRUD for workout sessions using Motor async driver.
"""

from fastapi import APIRouter, Request  # type: ignore
from fastapi.responses import StreamingResponse  # type: ignore
from datetime import datetime, timedelta
from db.mongo import get_collection  # type: ignore
from bson import ObjectId  # type: ignore
from collections import Counter
import io

router = APIRouter()

sessions_col = get_collection("sessions")


def serialize_session(doc: dict) -> dict:
    """Convert MongoDB document to JSON-serializable dict."""
    doc["_id"] = str(doc["_id"])
    return doc


@router.post("")
async def create_session(request: Request, body: dict):
    """
    Create a new workout session.

    Expected body:
    {
        user_id, exercise_class, duration_seconds,
        avg_form_score, rep_count, reps: [...],
        worst_joints, common_errors, coaching_summary
    }
    """
    session = {
        "user_id": body.get("user_id", "demo_user"),
        "exercise_class": body.get("exercise_class", "Unknown"),
        "timestamp": datetime.utcnow(),
        "duration_seconds": body.get("duration_seconds", 0),
        "avg_form_score": body.get("avg_form_score", 0),
        "rep_count": body.get("rep_count", 0),
        "reps": body.get("reps", []),
        "worst_joints": body.get("worst_joints", []),
        "common_errors": body.get("common_errors", []),
        "coaching_summary": body.get("coaching_summary", ""),
    }

    result = await sessions_col.insert_one(session)
    return {"session_id": str(result.inserted_id)}


@router.get("/{user_id}")
async def get_user_sessions(user_id: str):
    """Return last 20 sessions for a user, sorted by timestamp desc."""
    cursor = (
        sessions_col.find({"user_id": user_id})
        .sort("timestamp", -1)
        .limit(20)
    )
    sessions = []
    async for doc in cursor:
        session = serialize_session(doc)
        # Compute avg_form_score from reps if available
        reps = session.get("reps", [])
        if reps:
            rep_scores = [
                r.get("form_score", 0) for r in reps if r.get("form_score") is not None
            ]
            if rep_scores:
                session["avg_form_score"] = round(sum(rep_scores) / len(rep_scores), 1)  # type: ignore
        sessions.append(session)

    return {"sessions": sessions}


@router.delete("/{session_id}")
async def delete_session(session_id: str):
    """Delete a single session by its MongoDB ObjectId."""
    result = await sessions_col.delete_one({"_id": ObjectId(session_id)})
    if result.deleted_count == 0:
        return {"error": "Session not found"}
    return {"deleted": True, "session_id": session_id}


@router.delete("/user/{user_id}/all")
async def delete_all_sessions(user_id: str):
    """Delete all sessions for a user."""
    result = await sessions_col.delete_many({"user_id": user_id})
    return {"deleted_count": result.deleted_count}


@router.get("/{user_id}/stats")
async def get_user_stats(user_id: str):
    """
    Return aggregated stats for a user:
    - total_sessions, avg_form_score, avg_form_score_this_week
    - total_reps, most_common_error, form_trend (last 14)
    - exercise_breakdown per exercise class
    """
    cursor = sessions_col.find({"user_id": user_id}).sort("timestamp", -1)

    all_sessions = []
    async for doc in cursor:
        all_sessions.append(serialize_session(doc))

    if not all_sessions:
        return {
            "total_sessions": 0,
            "avg_form_score": 0,
            "avg_form_score_this_week": 0,
            "total_reps": 0,
            "most_common_error": "none",
            "form_trend": [],
            "exercise_breakdown": {},
        }

    # Total sessions
    total_sessions = len(all_sessions)

    # All-time avg form score
    all_scores = [s.get("avg_form_score", 0) for s in all_sessions if s.get("avg_form_score")]
    score_count = len(all_scores) if all_scores else 1
    avg_form_score = round(sum(all_scores) / score_count, 1)  # type: ignore

    # This week avg
    one_week_ago = datetime.utcnow() - timedelta(days=7)
    week_scores = []
    for s in all_sessions:
        ts = s.get("timestamp")
        if isinstance(ts, str):
            try:
                ts = datetime.fromisoformat(ts)
            except (ValueError, TypeError):
                continue
        if ts and ts > one_week_ago:
            score = s.get("avg_form_score", 0)
            if score:
                week_scores.append(score)
    avg_form_score_this_week = (
        round(sum(week_scores) / len(week_scores), 1) if week_scores else 0  # type: ignore
    )

    # Total reps
    total_reps = sum(s.get("rep_count", 0) for s in all_sessions)

    # Most common error
    all_errors = []
    for s in all_sessions:
        errors = s.get("common_errors", [])
        if isinstance(errors, list):
            for e in errors:
                if isinstance(e, (list, tuple)):
                    all_errors.append(e[0])
                elif isinstance(e, str):
                    all_errors.append(e)
    error_counts = Counter(all_errors)
    most_common_error = error_counts.most_common(1)[0][0] if error_counts else "none"

    # Form trend — last 14 sessions avg scores
    form_trend = [s.get("avg_form_score", 0) for s in all_sessions[:14]]  # type: ignore
    form_trend.reverse()  # chronological order

    # Exercise breakdown
    breakdown_sessions = {}
    breakdown_scores = {}
    breakdown_errors = {}
    
    for s in all_sessions:
        ex = str(s.get("exercise_class", "Unknown"))
        if ex not in breakdown_sessions:
            breakdown_sessions[ex] = 0
            breakdown_scores[ex] = []
            breakdown_errors[ex] = []
            
        breakdown_sessions[ex] = int(breakdown_sessions[ex]) + 1
        
        score = s.get("avg_form_score", 0)
        if score:
            breakdown_scores[ex].append(score)
            
        errors = s.get("common_errors", [])
        if isinstance(errors, list):
            for e in errors:
                if isinstance(e, (list, tuple)):
                    breakdown_errors[ex].append(e[0])  # pyre-ignore
                elif isinstance(e, str):
                    breakdown_errors[ex].append(e)  # pyre-ignore

    # Finalize breakdown
    final_breakdown = {}
    for ex in breakdown_sessions.keys():
        scores = breakdown_scores[ex]
        errors = breakdown_errors[ex]
        
        sc_count = len(scores) if scores else 1
        avg_s = round(sum(scores) / sc_count, 1) if scores else 0  # type: ignore
        err_counts = Counter(errors)
        ce = err_counts.most_common(1)[0][0] if err_counts else "none"
        
        final_breakdown[str(ex)] = {
            "sessions": breakdown_sessions[ex],
            "avg_score": float(f"{float(avg_s):.1f}"),
            "common_error": str(ce)
        }

    return {
        "total_sessions": total_sessions,
        "avg_form_score": avg_form_score,
        "avg_form_score_this_week": avg_form_score_this_week,
        "total_reps": total_reps,
        "most_common_error": most_common_error,
        "form_trend": form_trend,
        "exercise_breakdown": final_breakdown,
    }


@router.get("/detail/{session_id}")
async def get_session_detail(session_id: str):
    """Fetch a single session by ObjectId for the public report page."""
    try:
        doc = await sessions_col.find_one({"_id": ObjectId(session_id)})
    except Exception:
        return {"error": "Invalid session ID"}
    if not doc:
        return {"error": "Session not found"}
    return serialize_session(doc)


@router.get("/report/{session_id}")
async def generate_report(session_id: str):
    """Generate a dark-themed PDF analysis report for a session."""
    try:
        doc = await sessions_col.find_one({"_id": ObjectId(session_id)})
    except Exception:
        return {"error": "Invalid session ID"}
    if not doc:
        return {"error": "Session not found"}

    session = serialize_session(doc)

    try:
        from reportlab.lib.pagesizes import A4  # type: ignore
        from reportlab.lib.colors import HexColor  # type: ignore
        from reportlab.pdfgen import canvas as pdfcanvas  # type: ignore
        from reportlab.lib.units import mm  # type: ignore

        buf = io.BytesIO()
        w, h = A4
        c = pdfcanvas.Canvas(buf, pagesize=A4)

        # Colors
        bg = HexColor("#0f0f0f")
        teal = HexColor("#1D9E75")
        amber = HexColor("#BA7517")
        red = HexColor("#E24B4A")
        white = HexColor("#f0f0f0")
        gray = HexColor("#888888")
        dark_card = HexColor("#1a1a1a")

        def score_color(s):
            if s > 80:
                return teal
            if s > 60:
                return amber
            return red

        def risk_color(r):
            if r <= 0.3:
                return teal
            if r <= 0.6:
                return amber
            return red

        # Background
        c.setFillColor(bg)
        c.rect(0, 0, w, h, fill=1, stroke=0)

        y = h - 40

        # Header
        c.setFillColor(teal)
        c.setFont("Helvetica-Bold", 28)
        c.drawString(40, y, "KinetiX")
        c.setFillColor(gray)
        c.setFont("Helvetica", 11)
        c.drawString(160, y + 4, "Biomechanical Analysis Report")
        y -= 30

        # Exercise class + date
        exercise = session.get("exercise_class", "Unknown")
        exercise_display = "".join(
            [f" {ch}" if ch.isupper() else ch for ch in exercise]
        ).strip()
        c.setFillColor(white)
        c.setFont("Helvetica-Bold", 18)
        c.drawString(40, y, exercise_display)
        y -= 20

        ts = session.get("timestamp", "")
        if isinstance(ts, datetime):
            date_str = ts.strftime("%B %d, %Y at %H:%M")
        else:
            date_str = str(ts)[:19] if ts else "—"
        c.setFillColor(gray)
        c.setFont("Helvetica", 10)
        c.drawString(40, y, f"Date: {date_str}")
        y -= 8

        # Divider
        c.setStrokeColor(HexColor("#2e2e2e"))
        c.setLineWidth(0.5)
        c.line(40, y, w - 40, y)
        y -= 30

        # Stats boxes (4 across)
        avg_score = session.get("avg_form_score", 0)
        rep_count = session.get("rep_count", 0)
        duration = session.get("duration_seconds", 0)
        errors = session.get("common_errors", [])
        primary_err = "None"
        if errors:
            if isinstance(errors[0], (list, tuple)):
                primary_err = str(errors[0][0]).replace("_", " ").title()
            else:
                primary_err = str(errors[0]).replace("_", " ").title()

        stats = [
            ("Form Score", str(round(avg_score)), score_color(avg_score)),
            ("Rep Count", str(rep_count), white),
            ("Duration", f"{duration}s", white),
            ("Primary Error", primary_err, red if primary_err != "None" else gray),
        ]

        box_w = (w - 80 - 30) / 4
        for i, (label, value, color) in enumerate(stats):
            bx = 40 + i * (box_w + 10)
            # Card bg
            c.setFillColor(dark_card)
            c.roundRect(bx, y - 50, box_w, 55, 6, fill=1, stroke=0)
            # Value
            c.setFillColor(color)
            c.setFont("Helvetica-Bold", 20 if len(value) < 8 else 12)
            c.drawCentredString(bx + box_w / 2, y - 25, value)
            # Label
            c.setFillColor(gray)
            c.setFont("Helvetica", 8)
            c.drawCentredString(bx + box_w / 2, y - 42, label.upper())

        y -= 75

        # Joint Risk section
        c.setFillColor(white)
        c.setFont("Helvetica-Bold", 12)
        c.drawString(40, y, "Joint Risk Assessment")
        y -= 20

        worst_joints = session.get("worst_joints", [])
        if worst_joints:
            bar_max_w = w - 200
            for joint_data in worst_joints[:12]:
                if isinstance(joint_data, (list, tuple)) and len(joint_data) >= 2:
                    joint_name = str(joint_data[0]).replace("_", " ").title()
                    risk_val = float(joint_data[1])
                else:
                    continue

                # Label
                c.setFillColor(gray)
                c.setFont("Helvetica", 9)
                c.drawString(45, y, joint_name)

                # Bar bg
                c.setFillColor(HexColor("#242424"))
                c.roundRect(140, y - 2, bar_max_w, 12, 3, fill=1, stroke=0)

                # Bar fill
                bar_fill_w = max(4, bar_max_w * min(risk_val, 1.0))
                c.setFillColor(risk_color(risk_val))
                c.roundRect(140, y - 2, bar_fill_w, 12, 3, fill=1, stroke=0)

                # Percentage
                c.setFillColor(gray)
                c.setFont("Helvetica", 8)
                c.drawString(140 + bar_max_w + 8, y, f"{round(risk_val * 100)}%")

                y -= 18
        else:
            c.setFillColor(gray)
            c.setFont("Helvetica", 10)
            c.drawString(45, y, "No joint risk data available")
            y -= 18

        y -= 15

        # Coaching Cues section
        c.setFillColor(white)
        c.setFont("Helvetica-Bold", 12)
        c.drawString(40, y, "Coaching Cues")
        y -= 18

        if errors:
            for err_data in errors[:3]:
                if isinstance(err_data, (list, tuple)):
                    err_name = str(err_data[0]).replace("_", " ").title()
                    err_count = err_data[1] if len(err_data) > 1 else 1
                else:
                    err_name = str(err_data).replace("_", " ").title()
                    err_count = 1

                # Red dot
                c.setFillColor(red)
                c.circle(50, y + 3, 3, fill=1, stroke=0)
                # Text
                c.setFillColor(white)
                c.setFont("Helvetica", 10)
                c.drawString(60, y, f"{err_name} ({err_count}x)")
                y -= 16
        else:
            c.setFillColor(gray)
            c.setFont("Helvetica", 10)
            c.drawString(45, y, "No errors detected — great form!")
            y -= 16

        coaching = session.get("coaching_summary", "")
        if coaching:
            y -= 6
            c.setFillColor(teal)
            c.setFont("Helvetica", 10)
            # Wrap text
            words = coaching.split()
            line = ""
            for word in words:
                if c.stringWidth(line + " " + word, "Helvetica", 10) > w - 100:
                    c.drawString(45, y, line)
                    y -= 14
                    line = word
                else:
                    line = (line + " " + word).strip()
            if line:
                c.drawString(45, y, line)
                y -= 14

        y -= 15

        # Form Score Timeline (simple line plot)
        reps = session.get("reps", [])
        if reps:
            c.setFillColor(white)
            c.setFont("Helvetica-Bold", 12)
            c.drawString(40, y, "Form Score per Rep")
            y -= 15

            chart_w = w - 100
            chart_h = 80
            chart_x = 50
            chart_y = y - chart_h

            # Chart background
            c.setFillColor(dark_card)
            c.roundRect(chart_x - 5, chart_y - 5, chart_w + 10, chart_h + 10, 4, fill=1, stroke=0)

            # Grid lines
            c.setStrokeColor(HexColor("#2e2e2e"))
            c.setLineWidth(0.3)
            for level in [25, 50, 75]:
                ly = chart_y + (level / 100) * chart_h
                c.line(chart_x, ly, chart_x + chart_w, ly)

            # Plot line
            rep_scores = [r.get("form_score", 0) for r in reps if r.get("form_score") is not None]
            if len(rep_scores) > 1:
                c.setStrokeColor(teal)
                c.setLineWidth(1.5)
                step = chart_w / max(len(rep_scores) - 1, 1)
                path = c.beginPath()
                for i, s in enumerate(rep_scores):
                    px = chart_x + i * step
                    py = chart_y + (s / 100) * chart_h
                    if i == 0:
                        path.moveTo(px, py)
                    else:
                        path.lineTo(px, py)
                c.drawPath(path, fill=0, stroke=1)

                # Dots
                for i, s in enumerate(rep_scores):
                    px = chart_x + i * step
                    py = chart_y + (s / 100) * chart_h
                    c.setFillColor(score_color(s))
                    c.circle(px, py, 2.5, fill=1, stroke=0)

            y = chart_y - 15

        # Footer
        y = 40
        c.setFillColor(gray)
        c.setFont("Helvetica", 8)
        c.drawString(40, y, "Generated by KinetiX · Nexus AESCode Hackathon 2026")

        # QR placeholder
        c.setFillColor(HexColor("#242424"))
        c.roundRect(w - 80, 25, 45, 45, 4, fill=1, stroke=0)
        c.setFillColor(gray)
        c.setFont("Helvetica", 6)
        c.drawCentredString(w - 57, 35, "QR Code")

        c.save()
        buf.seek(0)

        exercise_safe = exercise.replace(" ", "_")
        date_safe = date_str[:10].replace("/", "-").replace(" ", "")
        filename = f"kinetix_report_{exercise_safe}_{date_safe}.pdf"

        return StreamingResponse(
            buf,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    except Exception as e:
        return {"error": "Report generation failed", "detail": str(e)}

