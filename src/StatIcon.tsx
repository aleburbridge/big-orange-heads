export function StatIcon({ stat }: { stat: 'iq' }) {
  return (
    <img
      data-stat={stat}
      className="stat-icon"
      src={import.meta.env.BASE_URL + 'art/stats/brain.png'}
      alt="IQ"
      title="IQ"
    />
  )
}
