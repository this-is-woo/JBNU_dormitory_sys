import { useLayoutEffect, useRef, useState } from 'react'

// 환산점수 분포 막대 차트 (구간마다 사람 수). 모양 · 색은 TrendChart 와 같다 (AdminPage.css 의 adm-trend-*)
const TOP = 20
const PLOT_H = 140
const AXIS_H = 22
const LEFT = 34
const HEIGHT = TOP + PLOT_H + AXIS_H
const GAP = 2 // 막대 사이 틈
const RADIUS = 4

// 0 ~ 최댓값을 1·2·5 단위의 깔끔한 눈금으로
function niceMax(value) {
  if (value <= 0) return 1
  const exp = 10 ** Math.floor(Math.log10(value))
  const f = value / exp
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * exp
}

// 위쪽 모서리만 둥근 막대 (바닥은 기준선에 붙어 각지게)
function barPath(x, y, w, h) {
  const r = Math.min(RADIUS, w / 2, h)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

/**
 * 점수 목록 → 구간 (예: 2점 단위 [80, 82) …). 비어 있는 구간도 0 으로 넣어 모양이 끊기지 않게 한다
 * @returns {{ from: number, to: number, value: number }[]}
 */
export function toBins(scores, width = 2) {
  const valid = scores.filter(Number.isFinite)
  if (!valid.length) return []
  const lo = Math.floor(Math.min(...valid) / width) * width
  const hi = Math.floor(Math.max(...valid) / width) * width
  const bins = []
  for (let from = lo; from <= hi; from += width) bins.push({ from, to: from + width, value: 0 })
  valid.forEach((s) => {
    bins[Math.min(bins.length - 1, Math.floor((s - lo) / width))].value += 1
  })
  return bins
}

function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

const rangeLabel = (b) => `${b.from}~${b.to}점`

/**
 * 구간별 사람 수 막대. 마우스를 올리거나 키보드(←/→)로 구간마다 값을 본다.
 * bins: toBins() 결과 · total: 전체 사람 수 (비율 표시용)
 */
export default function ScoreHistogram({ title, bins, total }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState(null)
  const n = bins.length
  const max = niceMax(Math.max(0, ...bins.map((b) => b.value)))
  const plotW = Math.max(0, width - LEFT)
  const slot = n ? plotW / n : 0
  const barW = Math.max(1, slot - GAP)
  const base = TOP + PLOT_H
  const yOf = (v) => base - (v / max) * PLOT_H
  const xOf = (i) => LEFT + i * slot
  const shown = active == null ? null : bins[active]
  // x축 눈금: 너무 빽빽하지 않게 10점마다
  const ticks = bins.map((b, i) => ({ b, i })).filter(({ b }) => b.from % 10 === 0)

  function onPointer(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    const i = Math.floor((e.clientX - rect.left - LEFT) / slot)
    setActive(i >= 0 && i < n ? i : null)
  }

  function onKey(e) {
    const moves = { ArrowLeft: -1, ArrowRight: 1 }
    if (e.key in moves) {
      e.preventDefault()
      setActive((i) => Math.min(n - 1, Math.max(0, (i ?? 0) + moves[e.key])))
    }
  }

  const tipLeft = shown ? Math.min(Math.max(xOf(active) + slot / 2, 64), Math.max(64, width - 64)) : 0
  const peak = bins.reduce((best, b) => (b.value > (best?.value ?? -1) ? b : best), null)

  return (
    <figure className="adm-trend adm-hist">
      <figcaption>
        <span>{title}</span>
        {peak && <span className="adm-trend-total">가장 많은 구간 {rangeLabel(peak)}</span>}
      </figcaption>
      <div className="adm-trend-plot" ref={ref}>
        {width > 0 && n > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            tabIndex={0}
            role="img"
            aria-label={`${title}: ${bins[0].from}점부터 ${bins[n - 1].to}점까지 2점 구간별 사람 수. 화살표 키로 구간마다 값을 볼 수 있어요.`}
            onPointerMove={onPointer}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive((i) => i ?? 0)}
            onBlur={() => setActive(null)}
            onKeyDown={onKey}
          >
            <line className="adm-trend-grid" x1={LEFT} x2={width} y1={TOP + 0.5} y2={TOP + 0.5} />
            <line className="adm-trend-base" x1={LEFT} x2={width} y1={base + 0.5} y2={base + 0.5} />
            <text className="adm-trend-tick" x={LEFT - 6} y={TOP + 4} textAnchor="end">
              {max.toLocaleString('ko-KR')}
            </text>
            <text className="adm-trend-tick" x={LEFT - 6} y={base + 4} textAnchor="end">
              0
            </text>

            {bins.map((b, i) => (
              <g key={b.from}>
                {b.value > 0 && (
                  <path
                    className={`adm-trend-bar${active === i ? ' is-active' : ''}`}
                    d={barPath(xOf(i) + GAP / 2, yOf(b.value), barW, base - yOf(b.value))}
                  />
                )}
                <rect x={xOf(i)} y={TOP} width={slot} height={PLOT_H} fill="transparent" />
              </g>
            ))}

            {ticks.map(({ b, i }) => (
              <text key={b.from} className="adm-trend-tick" x={xOf(i)} y={HEIGHT - 5} textAnchor="middle">
                {b.from}
              </text>
            ))}
          </svg>
        )}
        <div className={`adm-trend-tip${shown ? ' is-visible' : ''}`} style={{ left: tipLeft }} aria-live="polite">
          {shown && (
            <>
              <strong className="tabular">
                {shown.value.toLocaleString('ko-KR')}명
                {total > 0 && ` · ${Math.round((shown.value / total) * 1000) / 10}%`}
              </strong>
              <span>{rangeLabel(shown)}</span>
            </>
          )}
        </div>
      </div>
    </figure>
  )
}
