import { IconAlert } from '../common/Icons.jsx'
import StatTile from './StatTile.jsx'
import TrendChart, { dayLabel } from './TrendChart.jsx'
import { formatCount } from './adminFormat.js'

export default function AdminOverview({ overview, onGo }) {
  if (overview.status === 'error') {
    return (
      <div className="notice notice-danger" role="alert">
        <IconAlert width={18} height={18} />
        <p>{overview.message}</p>
      </div>
    )
  }
  if (overview.status !== 'ready') return <p className="adm-empty">불러오는 중…</p>
  const o = overview.data
  const daily = o.daily.map((d) => ({ day: d.day, value: d.scores }))
  const sum14 = daily.reduce((acc, d) => acc + d.value, 0)

  return (
    <div className={`adm-stack${overview.loading ? ' is-loading' : ''}`}>
      <div className="adm-stats-row">
        <StatTile label="오늘 점수 계산" value={o.scoresToday} sub="한국 시간 기준" onClick={() => onGo('activity')} />
        <StatTile label="누적 점수 계산" value={o.scores} sub={`최근 14일 ${formatCount(sum14)}건`} onClick={() => onGo('stats')} />
      </div>

      <section className="adm-section" aria-labelledby="adm-trend-title">
        <div className="adm-section-head">
          <h2 id="adm-trend-title">최근 14일 추이</h2>
        </div>
        <TrendChart title="일별 점수 계산" data={daily} />
        <details className="adm-table-toggle">
          <summary>날짜별 표로 보기</summary>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">날짜</th>
                  <th scope="col" className="is-num">
                    점수 계산
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...daily].reverse().map((d) => (
                  <tr key={d.day}>
                    <th scope="row">{dayLabel(d.day)}</th>
                    <td className="is-num tabular">{formatCount(d.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </div>
  )
}
