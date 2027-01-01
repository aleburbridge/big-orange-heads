const frame = document.querySelector('.frame')
const caption = document.querySelector('main > p')
const subjects = {
  scene:
    'The game changes the example every seven seconds. This study holds the opening race so you can check the title and tickets at a tilt.',
  forum:
    'Follow the rope down to the crown. The rim sits above the lamps and the smaller sign slips behind the cabinet.',
  palace:
    'Look past the butterflies. The nearer cloud bank crosses the distant clouds, moon and star print as the camera turns.',
}
let animation, still
function tilt(x = 0, y = 0) {
  frame.style.setProperty('--roll', 6.4 * x + 'deg')
  frame.style.setProperty('--pitch', -3.5 * y + 'deg')
}
function reset() {
  cancelAnimationFrame(animation)
  animation = undefined
  tilt()
}
function replay() {
  reset()
  const start = performance.now()
  function sweep(time) {
    const t = Math.max(0, (time - start) / 4600)
    if (t >= 1) return reset()
    tilt(Math.sin(2 * Math.PI * t), Math.sin(Math.PI * t))
    animation = requestAnimationFrame(sweep)
  }
  animation = requestAnimationFrame(sweep)
}
const controls = studyControls(
  frame,
  (reduced) => {
    still = reduced
    reset()
  },
  replay,
)
function show() {
  const view = location.hash.slice(1)
  frame.dataset.view = Object.hasOwn(subjects, view) ? view : 'scene'
  const scene = frame.dataset.view === 'scene'
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + frame.dataset.view) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  for (const button of document.querySelectorAll('#side,#apart')) button.hidden = scene
  frame.setAttribute(
    'aria-label',
    {
      scene: 'A race preview above a hanging scoreboard and paper tickets against a moonlit sky',
      forum: 'Two angled faces of a suspended, tapered scoreboard with a recessed nameplate',
      palace: 'Flat layers of printed clouds and a copper moon in a starry sky',
    }[frame.dataset.view],
  )
  caption.textContent = subjects[frame.dataset.view]
  controls.reset()
  reset()
}
new ResizeObserver(() => frame.style.setProperty('--fit', frame.clientWidth / 1440)).observe(frame)
frame.onpointermove = (e) => {
  if (still || animation !== undefined || e.pointerType === 'touch') return
  const box = frame.getBoundingClientRect()
  tilt((2 * (e.clientX - box.left)) / box.width - 1, (2 * (e.clientY - box.top)) / box.height - 1)
}
frame.onpointerleave = () => {
  if (animation === undefined) tilt()
}
window.addEventListener('hashchange', show)
show()
