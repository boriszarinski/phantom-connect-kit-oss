export interface DonutSlice {
  name: string
  color: string
  value: number
}

/** Chart ramp of the design family: ember, brass, ash, dark ash. */
export const CHART_RAMP = ['#FF6A1F', '#E8D8B0', '#8C857A', '#3A3632']

/** SVG donut with 3px gaps between slices. */
export function Donut({ data, size = 140, stroke = 18 }: { data: DonutSlice[]; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const total = data.reduce((a, d) => a + Math.max(0, d.value), 0)
  const gap = data.length > 1 ? 3 : 0
  let offset = 0
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={data.map((d) => `${d.name} ${d.value}`).join(', ')}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ink-3)" strokeWidth={stroke} />
      {total > 0 &&
        data.map((d) => {
          const len = Math.max(0, (Math.max(0, d.value) / total) * c - gap)
          const el = (
            <circle
              key={d.name}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={d.color}
              strokeWidth={stroke}
              strokeDasharray={`${len} ${c - len}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          )
          offset += (Math.max(0, d.value) / total) * c
          return el
        })}
    </svg>
  )
}
