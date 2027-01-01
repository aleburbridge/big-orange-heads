import './orrery.css'

export function Orrery() {
  return (
    <div className="orrery" aria-hidden="true">
      <div className="layers">
        <div className="meteors" />
        <div className="atlas" />
        <div className="orbits" />
        <div className="planets" />
      </div>
    </div>
  )
}
