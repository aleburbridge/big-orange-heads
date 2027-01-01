export function StatIcon({ stat }: { stat: 'iq' }) {
  return (
    <img
      className="stat-icon"
      src={import.meta.env.BASE_URL + 'art/stats/' + stat + '.svg'}
      alt="IQ"
      title="IQ"
    />
  )
}
