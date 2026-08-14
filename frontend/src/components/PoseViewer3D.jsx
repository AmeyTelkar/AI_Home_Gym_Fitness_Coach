import React, { useRef, useEffect, useState, useCallback } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

// ═══════════════════════════════════════════════════
// FIX A: Correct coordinate transform — Z locked to 0
// ═══════════════════════════════════════════════════
function lmToWorld(lm) {
  if (!lm) return null
  return {
    x:  (lm.x - 0.5) * 2.2,
    y: -(lm.y - 0.5) * 2.4,
    z:  0,
  }
}

function midWorld(a, b) {
  if (!a && !b) return { x: 0, y: 0, z: 0 }
  if (!a) return b
  if (!b) return a
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: 0 }
}

// Risk color helper — BRIGHT saturated
function riskColorHex(score) {
  if (score == null || score < 0.3) return 0x00FF99
  if (score < 0.6) return 0xFFAA00
  return 0xFF3333
}

// ═══════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════
export default function PoseViewer3D({
  landmarks,
  jointRisk,
  exerciseClass,
  frameIndex,
  totalFrames,
  currentFormScore,
  nexusState,
  nexusReps,
  nexusFeedback,
}) {
  const containerRef = useRef(null)
  const rendererRef = useRef(null)
  const sceneRef = useRef(null)
  const cameraRef = useRef(null)
  const controlsRef = useRef(null)
  const animIdRef = useRef(null)
  const meshesRef = useRef(null)
  const bodyGroupRef = useRef(null)
  const [webglError, setWebglError] = useState(false)
  const [autoRotate, setAutoRotate] = useState(false)
  const targetCamPos = useRef(null)
  const lerpingRef = useRef(false)

  // ── Initialize Three.js scene ──
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    try {
      const tc = document.createElement('canvas')
      const gl = tc.getContext('webgl2') || tc.getContext('webgl')
      if (!gl) { setWebglError(true); return }
    } catch { setWebglError(true); return }

    const w = container.clientWidth
    const h = container.clientHeight || 640

    // Scene
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x000000)
    sceneRef.current = scene

    // Camera — fixed, never modified during playback
    const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 100)
    camera.position.set(0, 0, 3.5)
    camera.lookAt(0, 0, 0)
    cameraRef.current = camera

    // Renderer
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
      renderer.setClearColor(0x000000, 1)
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.setSize(w, h)
      renderer.shadowMap.enabled = false
      container.appendChild(renderer.domElement)
      rendererRef.current = renderer
    } catch { setWebglError(true); return }

    renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      cancelAnimationFrame(animIdRef.current)
    })
    renderer.domElement.addEventListener('webglcontextrestored', () => { animate() })

    // Controls — user-only, never programmatically moved during playback
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.autoRotate = true
    controls.autoRotateSpeed = 1.5
    controls.minDistance = 1.5
    controls.maxDistance = 8.0
    controls.target.set(0, 0, 0)
    controlsRef.current = controls

    // ── Strong lighting ──
    scene.add(new THREE.AmbientLight(0xffffff, 1.2))
    const frontLight = new THREE.DirectionalLight(0xffffff, 1.5)
    frontLight.position.set(0, 2, 5)
    scene.add(frontLight)
    const backLight = new THREE.DirectionalLight(0xffffff, 0.8)
    backLight.position.set(0, 1, -5)
    scene.add(backLight)
    const topLight = new THREE.DirectionalLight(0xffffff, 0.6)
    topLight.position.set(2, 4, 0)
    scene.add(topLight)

    // Ground grid
    const gridHelper = new THREE.GridHelper(4, 20, 0x1a3a2a, 0x162622)
    gridHelper.position.y = -1.5
    scene.add(gridHelper)

    // ── Body Group — position set once per frame, scale NEVER changes ──
    const bodyGroup = new THREE.Group()
    bodyGroup.scale.set(1, 1, 1)
    scene.add(bodyGroup)
    bodyGroupRef.current = bodyGroup

    // ── MeshPhongMaterial factory ──
    const makeMat = (hex) => new THREE.MeshPhongMaterial({
      color: hex, emissive: hex, emissiveIntensity: 0.7, shininess: 40,
    })

    // All cylinders use height=1.0 so scale.y = world length directly
    const makeLimb = (radius) => {
      const geo = new THREE.CylinderGeometry(radius, radius, 1.0, 10, 1)
      const mat = makeMat(0x00FF99)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false
      bodyGroup.add(mesh)
      return mesh
    }

    const makeJoint = (radius) => {
      const geo = new THREE.SphereGeometry(radius, 14, 10)
      const mat = makeMat(0x00FF99)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false
      bodyGroup.add(mesh)
      return mesh
    }

    // ── Named mesh refs — exactly matching the bug fix spec ──
    const R = 0.07   // limb radius
    const JR = 0.09  // joint radius

    const meshes = {
      // Torso (box)
      torso: (() => {
        const geo = new THREE.BoxGeometry(0.28, 1.0, 0.18) // height=1.0 for scaling
        const mat = makeMat(0x00FF99)
        const m = new THREE.Mesh(geo, mat)
        m.visible = false
        bodyGroup.add(m)
        return m
      })(),
      // Head
      head: (() => {
        const geo = new THREE.SphereGeometry(0.14, 18, 14)
        const mat = makeMat(0x00FF99)
        const m = new THREE.Mesh(geo, mat)
        m.visible = false
        bodyGroup.add(m)
        return m
      })(),
      // Neck
      neck: makeLimb(0.04),
      // Arms
      leftUpperArm: makeLimb(R),
      leftForeArm: makeLimb(R),
      rightUpperArm: makeLimb(R),
      rightForeArm: makeLimb(R),
      // Legs
      leftThigh: makeLimb(R),
      leftShin: makeLimb(R),
      rightThigh: makeLimb(R),
      rightShin: makeLimb(R),
      // Shoulder bar + hip bar
      shoulderBar: makeLimb(0.04),
      hipBar: makeLimb(0.035),
      // Joint spheres
      leftShoulderJ: makeJoint(JR),
      rightShoulderJ: makeJoint(JR),
      leftElbowJ: makeJoint(JR),
      rightElbowJ: makeJoint(JR),
      leftWristJ: makeJoint(0.06),
      rightWristJ: makeJoint(0.06),
      leftHipJ: makeJoint(JR),
      rightHipJ: makeJoint(JR),
      leftKneeJ: makeJoint(JR),
      rightKneeJ: makeJoint(JR),
      leftAnkleJ: makeJoint(0.07),
      rightAnkleJ: makeJoint(0.07),
    }
    meshesRef.current = meshes

    // ── Animation loop ──
    const animate = () => {
      animIdRef.current = requestAnimationFrame(animate)
      if (lerpingRef.current && targetCamPos.current) {
        camera.position.lerp(targetCamPos.current, 0.06)
        if (camera.position.distanceTo(targetCamPos.current) < 0.05) {
          camera.position.copy(targetCamPos.current)
          lerpingRef.current = false
          targetCamPos.current = null
        }
      }
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    // Resize
    const handleResize = () => {
      const w2 = container.clientWidth
      const h2 = container.clientHeight || 640
      camera.aspect = w2 / h2
      camera.updateProjectionMatrix()
      renderer.setSize(w2, h2)
    }
    const ro = new ResizeObserver(handleResize)
    ro.observe(container)

    return () => {
      cancelAnimationFrame(animIdRef.current)
      ro.disconnect()
      controls.dispose()
      renderer.dispose()
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement)
    }
  }, [])

  // ── Auto-rotate toggle ──
  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate
  }, [autoRotate])

  // ═══════════════════════════════════════════════════
  // FIX A+B: Update pose — correct coords, z=0, no zoom
  // ═══════════════════════════════════════════════════
  useEffect(() => {
    const M = meshesRef.current
    const group = bodyGroupRef.current
    if (!M || !group) return

    // Hide all if no landmarks
    if (!landmarks || landmarks.length < 33) {
      Object.values(M).forEach(m => { m.visible = false })
      return
    }

    // Get world position of a landmark
    function wp(idx) {
      const lm = landmarks[idx]
      if (!lm || (lm.visibility != null && lm.visibility < 0.3)) return null
      return lmToWorld(lm)
    }

    function mid(idxA, idxB) {
      return midWorld(wp(idxA), wp(idxB))
    }

    // Place a cylinder between two world points
    // mesh was created with height=1.0, so scale.y = length
    function placeLimb(mesh, p1, p2) {
      if (!mesh || !p1 || !p2) {
        if (mesh) mesh.visible = false
        return
      }
      mesh.visible = true
      const start = new THREE.Vector3(p1.x, p1.y, p1.z)
      const end = new THREE.Vector3(p2.x, p2.y, p2.z)
      const mid3 = start.clone().add(end).multiplyScalar(0.5)
      mesh.position.copy(mid3)
      const length = start.distanceTo(end)
      mesh.scale.set(1, Math.max(length, 0.01), 1)
      const dir = end.clone().sub(start)
      if (dir.length() > 0.001) {
        dir.normalize()
        const q = new THREE.Quaternion()
        q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
        mesh.setRotationFromQuaternion(q)
      }
    }

    // Place a sphere at a world point — scale never changes
    function placeJoint(mesh, p) {
      if (!mesh || !p) {
        if (mesh) mesh.visible = false
        return
      }
      mesh.visible = true
      mesh.position.set(p.x, p.y, p.z)
      mesh.scale.set(1, 1, 1)
    }

    // Compute key positions
    const shoulderMid = mid(11, 12)
    const hipMid = mid(23, 24)
    const headPos = wp(0) // nose
    if (headPos) headPos.y += 0.15

    // ── Place body parts ──
    // Torso
    if (shoulderMid && hipMid) {
      M.torso.visible = true
      const s = new THREE.Vector3(shoulderMid.x, shoulderMid.y, shoulderMid.z)
      const h = new THREE.Vector3(hipMid.x, hipMid.y, hipMid.z)
      const m = s.clone().add(h).multiplyScalar(0.5)
      M.torso.position.copy(m)
      const len = s.distanceTo(h)
      M.torso.scale.set(1, Math.max(len, 0.01), 1)
      const dir = s.clone().sub(h)
      if (dir.length() > 0.001) {
        dir.normalize()
        const q = new THREE.Quaternion()
        q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
        M.torso.setRotationFromQuaternion(q)
      }
    } else {
      M.torso.visible = false
    }

    // Head
    placeJoint(M.head, headPos)

    // Neck (shoulder mid → head)
    const neckTop = headPos || (shoulderMid ? { x: shoulderMid.x, y: shoulderMid.y + 0.3, z: 0 } : null)
    placeLimb(M.neck, shoulderMid, neckTop)

    // Shoulder bar + Hip bar
    placeLimb(M.shoulderBar, wp(11), wp(12))
    placeLimb(M.hipBar, wp(23), wp(24))

    // Left arm: shoulder(11) → elbow(13) → wrist(15)
    placeLimb(M.leftUpperArm, wp(11), wp(13))
    placeLimb(M.leftForeArm, wp(13), wp(15))

    // Right arm: shoulder(12) → elbow(14) → wrist(16)
    placeLimb(M.rightUpperArm, wp(12), wp(14))
    placeLimb(M.rightForeArm, wp(14), wp(16))

    // Left leg: hip(23) → knee(25) → ankle(27)
    placeLimb(M.leftThigh, wp(23), wp(25))
    placeLimb(M.leftShin, wp(25), wp(27))

    // Right leg: hip(24) → knee(26) → ankle(28)
    placeLimb(M.rightThigh, wp(24), wp(26))
    placeLimb(M.rightShin, wp(26), wp(28))

    // Joint spheres
    placeJoint(M.leftShoulderJ, wp(11))
    placeJoint(M.rightShoulderJ, wp(12))
    placeJoint(M.leftElbowJ, wp(13))
    placeJoint(M.rightElbowJ, wp(14))
    placeJoint(M.leftWristJ, wp(15))
    placeJoint(M.rightWristJ, wp(16))
    placeJoint(M.leftHipJ, wp(23))
    placeJoint(M.rightHipJ, wp(24))
    placeJoint(M.leftKneeJ, wp(25))
    placeJoint(M.rightKneeJ, wp(26))
    placeJoint(M.leftAnkleJ, wp(27))
    placeJoint(M.rightAnkleJ, wp(28))

    // ── Vertical anchor: keep feet on floor grid ──
    const la = wp(27), ra = wp(28)
    const leftAnkleY = la ? la.y : -1.0
    const rightAnkleY = ra ? ra.y : -1.0
    const lowestY = Math.min(leftAnkleY, rightAnkleY)
    const anchorY = Math.max(-1.5, Math.min(0, -lowestY))
    group.position.y = anchorY

    // ── Risk colors ──
    const risk = jointRisk || {}
    function applyRisk(meshes, riskKey) {
      const score = risk[riskKey] || 0
      const col = riskColorHex(score)
      meshes.forEach(m => {
        if (m && m.material) {
          m.material.color.setHex(col)
          m.material.emissive.setHex(col)
        }
      })
    }

    applyRisk([M.leftShoulderJ, M.leftUpperArm], 'left_shoulder')
    applyRisk([M.rightShoulderJ, M.rightUpperArm], 'right_shoulder')
    applyRisk([M.leftElbowJ, M.leftForeArm], 'left_elbow')
    applyRisk([M.rightElbowJ, M.rightForeArm], 'right_elbow')
    applyRisk([M.leftHipJ, M.leftThigh], 'left_hip')
    applyRisk([M.rightHipJ, M.rightThigh], 'right_hip')
    applyRisk([M.leftKneeJ, M.leftShin, M.leftThigh], 'left_knee')
    applyRisk([M.rightKneeJ, M.rightShin, M.rightThigh], 'right_knee')
    applyRisk([M.leftAnkleJ, M.leftShin], 'left_ankle')
    applyRisk([M.rightAnkleJ, M.rightShin], 'right_ankle')
    applyRisk([M.torso, M.neck], 'spine_lean')

    // Default color for non-risk parts
    const defaultCol = riskColorHex(0)
    ;[M.head, M.shoulderBar, M.hipBar, M.leftWristJ, M.rightWristJ].forEach(m => {
      if (m && m.material) {
        m.material.color.setHex(defaultCol)
        m.material.emissive.setHex(defaultCol)
      }
    })

  }, [landmarks, jointRisk])

  // ── Preset view handler ──
  const setCameraPreset = useCallback((preset) => {
    const dist = 3.5
    switch (preset) {
      case 'front': targetCamPos.current = new THREE.Vector3(0, 0, dist); break
      case 'side':  targetCamPos.current = new THREE.Vector3(dist, 0, 0); break
      case 'back':  targetCamPos.current = new THREE.Vector3(0, 0, -dist); break
      default: return
    }
    lerpingRef.current = true
    if (controlsRef.current) controlsRef.current.autoRotate = false
    setAutoRotate(false)
  }, [])

  if (webglError) {
    return (
      <div style={{
        width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', color: '#888',
        background: '#000', borderRadius: 12,
      }}>
        <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
        <div style={{ fontSize: 14, fontWeight: 600 }}>3D view unavailable</div>
        <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>WebGL not supported</div>
      </div>
    )
  }

  const scoreColor = currentFormScore > 80 ? '#00FF99'
    : currentFormScore > 60 ? '#FFAA00' : '#FF3333'

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%', cursor: 'grab' }} />

      {/* Top-left: Form score + frame info */}
      <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {currentFormScore != null && (
          <div style={{
            background: 'rgba(0,0,0,0.8)', borderRadius: 8,
            padding: '6px 12px', border: '1px solid rgba(255,255,255,0.08)',
          }}>
            <span style={{ fontSize: 10, color: '#888', textTransform: 'uppercase', letterSpacing: 1 }}>Form</span>
            <span style={{ fontSize: 22, fontWeight: 800, color: scoreColor, marginLeft: 8 }}>
              {Math.round(currentFormScore)}
            </span>
          </div>
        )}
        {exerciseClass && (
          <div style={{
            background: 'rgba(0,0,0,0.8)', borderRadius: 8,
            padding: '4px 10px', fontSize: 11, color: '#00FF99',
            border: '1px solid rgba(0,255,153,0.2)',
          }}>
            {exerciseClass.replace(/([A-Z])/g, ' $1').trim()}
          </div>
        )}
        {totalFrames > 0 && (
          <div style={{ fontSize: 10, color: '#888', fontFamily: 'monospace', padding: '2px 10px' }}>
            Frame {(frameIndex || 0) + 1} / {totalFrames}
          </div>
        )}

        {/* NEXUS OVERLAY — Random Forest Logic */}
        {(nexusReps !== undefined || nexusState || nexusFeedback) && (
          <div style={{
            marginTop: 12,
            fontFamily: 'monospace',
            textShadow: '1px 1px 4px #000, 0px 0px 8px rgba(0,0,0,0.8)',
            display: 'flex', flexDirection: 'column', gap: 4
          }}>
            <div style={{ color: '#ccff00', fontSize: 26, fontWeight: 'bold' }}>
              {nexusReps !== undefined && `REPS: ${nexusReps} `}
              {nexusState && `STATE: ${nexusState}`}
            </div>
            {nexusFeedback && (
              <div style={{ color: '#00FF99', fontSize: 20 }}>
                {nexusFeedback}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Top-right: View controls */}
      <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', gap: 4 }}>
          {['front', 'side', 'back'].map((p) => (
            <button
              key={p}
              onClick={() => setCameraPreset(p)}
              style={{
                background: 'rgba(0,0,0,0.8)', border: '1px solid #333',
                borderRadius: 6, color: '#ccc', fontSize: 10, padding: '4px 10px',
                cursor: 'pointer', textTransform: 'capitalize',
                transition: 'border-color 0.2s',
              }}
              onMouseEnter={e => e.currentTarget.style.borderColor = '#00FF99'}
              onMouseLeave={e => e.currentTarget.style.borderColor = '#333'}
            >
              {p}
            </button>
          ))}
        </div>
        <button
          onClick={() => setAutoRotate(!autoRotate)}
          style={{
            background: 'rgba(0,0,0,0.8)', border: '1px solid #333',
            borderRadius: 6, color: autoRotate ? '#00FF99' : '#888',
            fontSize: 10, padding: '4px 10px', cursor: 'pointer',
          }}
        >
          {autoRotate ? '🔄 Auto-rotate ON' : '🔄 Auto-rotate OFF'}
        </button>
      </div>

      {/* Bottom: Legend */}
      <div style={{
        position: 'absolute', bottom: 12, left: 12,
        display: 'flex', gap: 12, alignItems: 'center',
        background: 'rgba(0,0,0,0.8)', borderRadius: 8,
        padding: '5px 12px', border: '1px solid rgba(255,255,255,0.08)',
      }}>
        {[['#00FF99','Safe'],['#FFAA00','Caution'],['#FF3333','Risk']].map(([c,l])=>(
          <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#aaa' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: c, display: 'inline-block' }} />
            {l}
          </span>
        ))}
      </div>

      {/* No data overlay */}
      {(!landmarks || landmarks.length === 0) && (
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          color: '#666', fontSize: 13, textAlign: 'center', pointerEvents: 'none',
        }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>🦴</div>
          No pose data detected
        </div>
      )}
    </div>
  )
}
