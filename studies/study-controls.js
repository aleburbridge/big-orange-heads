// Both studies offer the same still poses, including with system motion turned off.
function studyControls(root, onMotionChange, replay) {
  const system = matchMedia('(prefers-reduced-motion: reduce)')
  const side = document.querySelector('#side')
  const apart = document.querySelector('#apart')
  const still = document.querySelector('#still')
  const play = document.querySelector('#replay')
  let manuallyReduced = false
  function pose(button) {
    const toggle = button?.getAttribute('aria-pressed') === 'false'
    for (const control of [side, apart]) {
      const active = toggle && control === button
      control.setAttribute('aria-pressed', String(active))
      root.classList.toggle(control.id, active)
    }
  }
  function sync() {
    const reduced = manuallyReduced || system.matches
    document.documentElement.classList.toggle('still', reduced)
    still.setAttribute('aria-pressed', String(reduced))
    still.disabled = system.matches
    play.disabled = reduced
    if (reduced) document.getAnimations().forEach((a) => a.cancel())
    onMotionChange(reduced)
  }
  side.onclick = () => pose(side)
  apart.onclick = () => pose(apart)
  play.onclick = replay
  still.onclick = () => {
    manuallyReduced = !manuallyReduced
    sync()
  }
  system.addEventListener('change', sync)
  sync()
  return { reset: () => pose(null), side: side.onclick }
}
