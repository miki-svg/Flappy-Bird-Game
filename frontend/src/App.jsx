import { useEffect, useRef, useState } from 'react'
import './App.css'

function App() {
  const canvasRef = useRef(null)
  const animationRef = useRef(0)

  const [isRunning, setIsRunning] = useState(false)
  const [isGameOver, setIsGameOver] = useState(false)
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(() => {
    const s = localStorage.getItem('flappy_best_score')
    return s ? parseInt(s, 10) : 0
  })

  // UI state
  const [showHelp, setShowHelp] = useState(false)
  const [showSettings, setShowSettings] = useState(false)

  // Theme colors (persisted)
  const [skyTop, setSkyTop] = useState(() => localStorage.getItem('flappy_skyTop') || '#7bd3ff')
  const [skyBottom, setSkyBottom] = useState(() => localStorage.getItem('flappy_skyBottom') || '#e3f6ff')
  const [pipeLight, setPipeLight] = useState(() => localStorage.getItem('flappy_pipeLight') || '#79d158')
  const [pipeDark, setPipeDark] = useState(() => localStorage.getItem('flappy_pipeDark') || '#5fb84b')

  useEffect(() => { localStorage.setItem('flappy_skyTop', skyTop) }, [skyTop])
  useEffect(() => { localStorage.setItem('flappy_skyBottom', skyBottom) }, [skyBottom])
  useEffect(() => { localStorage.setItem('flappy_pipeLight', pipeLight) }, [pipeLight])
  useEffect(() => { localStorage.setItem('flappy_pipeDark', pipeDark) }, [pipeDark])

  // Logical canvas size
  const WIDTH = 400
  const HEIGHT = 600
  const GRAVITY = 0.5
  const FLAP_STRENGTH = -8
  const PIPE_GAP = 150
  const PIPE_WIDTH = 64
  const PIPE_SPEED = 2
  const PIPE_SPAWN_INTERVAL_MS = 1500

  const birdRef = useRef({ x: 100, y: HEIGHT / 2, radius: 16, vy: 0 })
  const pipesRef = useRef([])
  const cloudsRef = useRef([])
  const lastSpawnRef = useRef(0)
  const audioCtxRef = useRef(null)

  function resetGame() {
    birdRef.current = { x: 100, y: HEIGHT / 2, radius: 16, vy: 0 }
    pipesRef.current = []
    lastSpawnRef.current = 0
    setScore(0)
    setIsGameOver(false)
  }

  function startGame() {
    resetGame()
    setIsRunning(true)
  }

  function playCrashSound() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext
      audioCtxRef.current = audioCtxRef.current || new AudioContext()
      const ctx = audioCtxRef.current
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'square'
      o.frequency.setValueAtTime(600, ctx.currentTime)
      o.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 0.25)
      g.gain.setValueAtTime(0.15, ctx.currentTime)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3)
      o.connect(g)
      g.connect(ctx.destination)
      o.start()
      o.stop(ctx.currentTime + 0.32)
    } catch {}
  }

  function endGame() {
    setIsRunning(false)
    setIsGameOver(true)
    playCrashSound()
    setBest(prev => {
      const next = Math.max(prev, score)
      if (next !== prev) localStorage.setItem('flappy_best_score', String(next))
      return next
    })
  }

  function flap() {
    if (!isRunning) {
      startGame()
      return
    }
    if (isGameOver) return
    birdRef.current.vy = FLAP_STRENGTH
  }

  useEffect(() => {
    function handleKey(e) {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault()
        if (isGameOver) startGame()
        else flap()
      }
      if (e.code === 'KeyH') setShowHelp(v => !v)
      if (e.code === 'KeyS') setShowSettings(v => !v)
    }
    function handlePointer() {
      if (isGameOver) startGame()
      else flap()
    }

    window.addEventListener('keydown', handleKey)
    const canvas = canvasRef.current
    canvas?.addEventListener('pointerdown', handlePointer)
    return () => {
      window.removeEventListener('keydown', handleKey)
      canvas?.removeEventListener('pointerdown', handlePointer)
    }
  }, [isGameOver, isRunning])

  // DevicePixelRatio scaling and clouds seed
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')

    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1))
    canvas.width = Math.floor(WIDTH * dpr)
    canvas.height = Math.floor(HEIGHT * dpr)
    canvas.style.width = WIDTH + 'px'
    canvas.style.height = HEIGHT + 'px'
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    if (cloudsRef.current.length === 0) {
      const cloudCount = 6
      for (let i = 0; i < cloudCount; i++) {
        cloudsRef.current.push({
          x: Math.random() * WIDTH,
          y: 40 + Math.random() * 240,
          scale: 0.6 + Math.random() * 0.9,
          speed: 0.2 + Math.random() * 0.4,
          alpha: 0.4 + Math.random() * 0.3,
        })
      }
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')

    function spawnPipe() {
      const margin = 70
      const topHeight = Math.floor(
        margin + Math.random() * (HEIGHT - PIPE_GAP - margin * 2)
      )
      const bottomY = topHeight + PIPE_GAP
      pipesRef.current.push({
        x: WIDTH + 10,
        top: { x: WIDTH + 10, y: 0, w: PIPE_WIDTH, h: topHeight },
        bottom: { x: WIDTH + 10, y: bottomY, w: PIPE_WIDTH, h: HEIGHT - bottomY },
        passed: false,
      })
    }

    function circleRectCollide(cx, cy, cr, rx, ry, rw, rh) {
      const closestX = Math.max(rx, Math.min(cx, rx + rw))
      const closestY = Math.max(ry, Math.min(cy, ry + rh))
      const dx = cx - closestX
      const dy = cy - closestY
      return dx * dx + dy * dy <= cr * cr
    }

    function drawSky() {
      const g = ctx.createLinearGradient(0, 0, 0, HEIGHT)
      g.addColorStop(0, skyTop)
      g.addColorStop(1, skyBottom)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, WIDTH, HEIGHT)
    }

    function drawGround() {
      const groundTop = HEIGHT - 60
      const g = ctx.createLinearGradient(0, groundTop, 0, HEIGHT)
      g.addColorStop(0, '#e7e0a0')
      g.addColorStop(1, '#d0c676')
      ctx.fillStyle = g
      ctx.fillRect(0, groundTop, WIDTH, 60)
      ctx.fillStyle = 'rgba(0,0,0,0.08)'
      ctx.fillRect(0, groundTop, WIDTH, 3)
    }

    function drawCloud(cx, cy, s, a) {
      ctx.save()
      ctx.globalAlpha = a
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(cx - 20 * s, cy, 18 * s, 0, Math.PI * 2)
      ctx.arc(cx, cy - 6 * s, 24 * s, 0, Math.PI * 2)
      ctx.arc(cx + 24 * s, cy, 18 * s, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    function drawClouds() {
      const clouds = cloudsRef.current
      for (const c of clouds) {
        c.x -= c.speed
        if (c.x < -60) {
          c.x = WIDTH + Math.random() * 80
          c.y = 40 + Math.random() * 240
          c.scale = 0.6 + Math.random() * 0.9
          c.speed = 0.2 + Math.random() * 0.4
          c.alpha = 0.4 + Math.random() * 0.3
        }
        drawCloud(c.x, c.y, c.scale, c.alpha)
      }
    }

    function roundedRect(x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2)
      ctx.beginPath()
      ctx.moveTo(x + rr, y)
      ctx.arcTo(x + w, y, x + w, y + h, rr)
      ctx.arcTo(x + w, y + h, x, y + h, rr)
      ctx.arcTo(x, y + h, x, y, rr)
      ctx.arcTo(x, y, x + w, y, rr)
      ctx.closePath()
    }

    function drawPipes(pipes) {
      for (const p of pipes) {
        const bodyGradient = ctx.createLinearGradient(p.top.x, 0, p.top.x + PIPE_WIDTH, 0)
        bodyGradient.addColorStop(0, pipeDark)
        bodyGradient.addColorStop(0.5, pipeLight)
        bodyGradient.addColorStop(1, pipeDark)

        // Top pipe
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,0.25)'
        ctx.shadowBlur = 8
        ctx.shadowOffsetY = 2
        ctx.fillStyle = bodyGradient
        roundedRect(p.top.x, p.top.y, p.top.w, p.top.h, 10)
        ctx.fill()
        ctx.fillStyle = '#4da23c'
        roundedRect(p.top.x - 6, p.top.h - 18, p.top.w + 12, 18, 8)
        ctx.fill()
        ctx.restore()

        // Bottom pipe
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,0.25)'
        ctx.shadowBlur = 8
        ctx.shadowOffsetY = 2
        ctx.fillStyle = bodyGradient
        roundedRect(p.bottom.x, p.bottom.y, p.bottom.w, p.bottom.h, 10)
        ctx.fill()
        ctx.fillStyle = '#4da23c'
        roundedRect(p.bottom.x - 6, p.bottom.y, p.bottom.w + 12, 18, 8)
        ctx.fill()
        ctx.restore()
      }
    }

    function drawBird(bird) {
      ctx.save()
      ctx.translate(bird.x, bird.y)
      const angle = Math.atan2(bird.vy, 6)
      ctx.rotate(angle * 0.15)

      // Shadow
      ctx.save()
      ctx.globalAlpha = 0.25
      ctx.fillStyle = '#000'
      ctx.beginPath()
      ctx.ellipse(4, bird.radius - 6, bird.radius * 0.9, bird.radius * 0.55, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      // Body gradient
      const g = ctx.createRadialGradient(0, -6, 4, 0, 0, bird.radius + 2)
      g.addColorStop(0, '#fff2a8')
      g.addColorStop(1, '#ffcf4a')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, bird.radius, 0, Math.PI * 2)
      ctx.fill()

      // Wing
      ctx.fillStyle = '#f4c542'
      ctx.beginPath()
      ctx.ellipse(-4, 2, 8, 6, 0, 0, Math.PI * 2)
      ctx.fill()

      // Eye
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(6, -4, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#333'
      ctx.beginPath()
      ctx.arc(8, -4, 2, 0, Math.PI * 2)
      ctx.fill()

      // Beak
      ctx.fillStyle = '#ff8c42'
      ctx.beginPath()
      ctx.moveTo(12, 0)
      ctx.lineTo(20, 4)
      ctx.lineTo(12, 8)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    function drawHUD() {
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = 10
      ctx.shadowOffsetY = 2
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      roundedRect(WIDTH / 2 - 30, 18, 60, 34, 10)
      ctx.fill()
      ctx.fillStyle = '#111'
      ctx.font = 'bold 20px ui-sans-serif, system-ui, Segoe UI, Roboto'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(score), WIDTH / 2, 35)
      ctx.restore()

      ctx.fillStyle = 'rgba(17,17,17,0.7)'
      ctx.font = '12px ui-sans-serif, system-ui, Segoe UI, Roboto'
      ctx.textAlign = 'left'
      ctx.fillText(`Best: ${best}`, 12, 20)
    }

    function drawOverlay() {
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.fillRect(0, 0, WIDTH, HEIGHT)
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.font = 'bold 30px ui-sans-serif, system-ui, Segoe UI, Roboto'
      ctx.fillText(isGameOver ? 'Game Over' : 'Flappy Bird', WIDTH / 2, HEIGHT / 2 - 34)
      ctx.font = '16px ui-sans-serif, system-ui, Segoe UI, Roboto'
      const msg = isGameOver ? 'Press Space or Click to restart' : 'Press Space or Click to start'
      ctx.fillText(msg, WIDTH / 2, HEIGHT / 2 + 4)
      if (isGameOver) {
        ctx.font = '14px ui-sans-serif, system-ui, Segoe UI, Roboto'
        ctx.fillText(`Score: ${score}  •  Best: ${best}`, WIDTH / 2, HEIGHT / 2 + 30)
      }
    }

    function step(timestamp) {
      if (!lastSpawnRef.current) lastSpawnRef.current = timestamp

      if (isRunning) {
        const bird = birdRef.current
        bird.vy += GRAVITY
        bird.y += bird.vy

        if (bird.y - bird.radius < 0) {
          bird.y = bird.radius
          bird.vy = 0
        }
        if (bird.y + bird.radius > HEIGHT - 60) {
          bird.y = HEIGHT - 60 - bird.radius
          endGame()
        }

        if (timestamp - lastSpawnRef.current > PIPE_SPAWN_INTERVAL_MS) {
          spawnPipe()
          lastSpawnRef.current = timestamp
        }

        const pipes = pipesRef.current
        for (const p of pipes) {
          p.x -= PIPE_SPEED
          p.top.x = p.x
          p.bottom.x = p.x

          if (
            circleRectCollide(bird.x, bird.y, bird.radius, p.top.x, p.top.y, p.top.w, p.top.h) ||
            circleRectCollide(bird.x, bird.y, bird.radius, p.bottom.x, p.bottom.y, p.bottom.w, p.bottom.h)
          ) {
            endGame()
          }

          if (!p.passed && p.x + PIPE_WIDTH < bird.x - bird.radius) {
            p.passed = true
            setScore(s => s + 1)
          }
        }
        pipesRef.current = pipes.filter(p => p.x + PIPE_WIDTH > -10)
      }

      drawSky()
      drawClouds()
      drawPipes(pipesRef.current)
      drawBird(birdRef.current)
      drawGround()
      drawHUD()
      if (!isRunning || isGameOver) {
        drawOverlay()
      }

      animationRef.current = requestAnimationFrame(step)
    }

    animationRef.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(animationRef.current)
  }, [isRunning, isGameOver, best, score, skyTop, skyBottom, pipeLight, pipeDark])

  return (
    <div className="app">
      <div className="toolbar glass">
        <h1 className="title">Flappy Bird Game</h1>
        <div className="spacer" />
        <button className="btn" onClick={() => setShowHelp(true)}>How to Play</button>
        <button className="btn" onClick={() => setShowSettings(s => !s)}>Settings</button>
      </div>

      {showHelp && (
        <div className="modal" role="dialog" aria-modal="true">
          <div className="modal-card help">
            <div className="modal-header">
              <h2>How to Play</h2>
              <button className="icon-btn" onClick={() => setShowHelp(false)} aria-label="Close">×</button>
            </div>
            <div className="modal-body">
              <ul>
                <li>Press Space or click/tap to flap.</li>
                <li>Avoid hitting pipes and the ground.</li>
                <li>Pass through gaps to score points.</li>
                <li>Press H to toggle this help. Press S for settings.</li>
              </ul>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowHelp(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <div className="settings glass">
          <div className="settings-row">
            <label>Sky Top</label>
            <input type="color" value={skyTop} onChange={e => setSkyTop(e.target.value)} />
          </div>
          <div className="settings-row">
            <label>Sky Bottom</label>
            <input type="color" value={skyBottom} onChange={e => setSkyBottom(e.target.value)} />
          </div>
          <div className="settings-row">
            <label>Pipe Light</label>
            <input type="color" value={pipeLight} onChange={e => setPipeLight(e.target.value)} />
          </div>
          <div className="settings-row">
            <label>Pipe Dark</label>
            <input type="color" value={pipeDark} onChange={e => setPipeDark(e.target.value)} />
          </div>
        </div>
      )}

      <div className="stage">
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          className="game-canvas"
          role="img"
          aria-label="Flappy Bird game canvas"
        />
      </div>

      <div className="instructions subtle">
        <p>{isGameOver ? 'Press Space or Click to restart' : (isRunning ? 'Tap/Space to flap' : 'Press Space or Click to start')}</p>
      </div>
    </div>
  )
}

export default App
