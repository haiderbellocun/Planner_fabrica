import type { ChartConfig } from '@/components/ui/chart';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { Bar, BarChart, Cell, LabelList, Legend, XAxis, YAxis } from 'recharts';

/** Paleta de la calculadora HTML: responsables y categorías de esfuerzo. */
export const EFFORT_BAR_COLORS = ['#3B5BDB', '#22A6C6', '#8B5CF6', '#2563EB', '#0891B2'] as const;

export const STACK_BAR_COLORS = ['#2563EB', '#7C3AED', '#0891B2', '#94A3B8'] as const;

const INK = '#172033';
const MUTED = '#64748B';
const AXIS_LINE = '#E3E8F0';

export type ProductionSeries = {
  key: string;
  label: string;
  color: string;
};

type Row = Record<string, string | number>;

type ProductionChartProps = {
  data: Row[];
  categoryKey: string;
  series: ProductionSeries[];
  /** effort = barras horizontales con valor y % del total. stacked = comparación apilada. grouped = barras lado a lado. */
  variant: 'effort' | 'stacked' | 'grouped';
  /** Barras horizontales (como “quién asume el esfuerzo”) o verticales (como la comparación entre paquetes). */
  orientation?: 'horizontal' | 'vertical';
  valueFormatter?: (value: number) => string;
  className?: string;
};

function formatDefault(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function asNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function cutLabel(value: string, max = 18): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function CategoryTick({
  x = 0,
  y = 0,
  payload,
  horizontal,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string };
  horizontal?: boolean;
}) {
  const label = cutLabel(String(payload?.value ?? ''), horizontal ? 14 : 12);
  if (horizontal) {
    return (
      <text x={x - 4} y={y} textAnchor="end" dominantBaseline="middle" fill="currentColor" fontSize={12} fontWeight={600}>
        {label}
      </text>
    );
  }
  return (
    <text x={x} y={y + 14} textAnchor="middle" fill="currentColor" fontSize={12} fontWeight={600}>
      {label}
    </text>
  );
}

function shareLabel(value: number, total: number): string {
  if (total <= 0) return '0 % del total';
  const pct = (value / total) * 100;
  const digits = pct >= 10 || pct === 0 ? 0 : 1;
  return `${pct.toFixed(digits)} % del total`;
}

function seriesConfig(series: ProductionSeries[]): ChartConfig {
  return series.reduce<ChartConfig>((acc, item) => {
    acc[item.key] = { label: item.label, color: item.color };
    return acc;
  }, {});
}

function rowTotal(row: Row, series: ProductionSeries[]): number {
  return series.reduce((sum, item) => sum + asNumber(row[item.key]), 0);
}

type TipItem = { name?: string; value?: number | string; color?: string; dataKey?: string };

function ProductionTooltip({
  active,
  payload,
  label,
  format,
  stacked,
}: {
  active?: boolean;
  payload?: TipItem[];
  label?: string;
  format: (value: number) => string;
  stacked: boolean;
}) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((item) => asNumber(item.value) !== 0 || payload.length === 1);
  const total = rows.reduce((sum, item) => sum + asNumber(item.value), 0);
  return (
    <div style={{ background: INK, color: '#fff', padding: 10, borderRadius: 10, fontSize: 12, lineHeight: 1.45 }}>
      {label != null && label !== '' && <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>}
      {rows.map((item) => (
        <div key={`${item.dataKey ?? item.name}`}>
          {item.name ?? item.dataKey}: {format(asNumber(item.value))}
        </div>
      ))}
      {stacked && rows.length > 1 && <div style={{ marginTop: 4, fontWeight: 700 }}>Total: {format(total)}</div>}
    </div>
  );
}

type LabelBox = {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  value?: number | string;
  index?: number;
};

function EffortEndLabel({
  box,
  total,
  format,
}: {
  box: LabelBox;
  total: number;
  format: (value: number) => string;
}) {
  const value = asNumber(box.value);
  const x = asNumber(box.x) + asNumber(box.width) + 8;
  const y = asNumber(box.y) + asNumber(box.height) / 2;
  return (
    <text x={x} y={y} fill="currentColor" fontSize={13} fontWeight={700}>
      <tspan x={x} dy="-0.35em">{format(value)}</tspan>
      <tspan x={x} dy="1.25em" fontSize={12} fontWeight={600}>{shareLabel(value, total)}</tspan>
    </text>
  );
}

function SegmentLabel({
  box,
  format,
  minValue,
  horizontal,
}: {
  box: LabelBox;
  format: (value: number) => string;
  minValue: number;
  horizontal: boolean;
}) {
  const value = asNumber(box.value);
  const width = asNumber(box.width);
  const height = asNumber(box.height);
  if (value < minValue) return null;
  if (horizontal && width < 28) return null;
  if (!horizontal && height < 16) return null;
  const x = asNumber(box.x) + width / 2;
  const y = asNumber(box.y) + height / 2;
  return (
    <text x={x} y={y} fill="#fff" fontSize={10.5} fontWeight={600} textAnchor="middle" dominantBaseline="middle">
      {format(value)}
    </text>
  );
}

function StackTotalLabel({
  box,
  totals,
  format,
  horizontal,
}: {
  box: LabelBox;
  totals: number[];
  format: (value: number) => string;
  horizontal: boolean;
}) {
  const total = totals[box.index ?? -1];
  if (!total) return null;
  const x = asNumber(box.x);
  const y = asNumber(box.y);
  const width = asNumber(box.width);
  const height = asNumber(box.height);
  if (horizontal) {
    return (
      <text x={x + width + 8} y={y + height / 2} fill="currentColor" fontSize={12.5} fontWeight={700} dominantBaseline="middle">
        {format(total)}
      </text>
    );
  }
  return (
    <text x={x + width / 2} y={y - 8} fill="currentColor" fontSize={12.5} fontWeight={700} textAnchor="middle">
      {format(total)}
    </text>
  );
}

export function ProductionChart({
  data,
  categoryKey,
  series,
  variant,
  orientation,
  valueFormatter = formatDefault,
  className = 'h-[320px] w-full',
}: ProductionChartProps) {
  const horizontal = orientation ? orientation === 'horizontal' : variant === 'effort';
  const layout = horizontal ? 'vertical' : 'horizontal';
  const totals = data.map((row) => rowTotal(row, series));
  const grand = totals.reduce((sum, value) => sum + value, 0);
  const maxTotal = Math.max(...totals, 0);
  const minSegment = maxTotal * 0.08;
  // Con muchas categorías las etiquetas de la calculadora se pisan; se dejan en el tooltip.
  const showBarLabels = horizontal || data.length <= 8;
  const tickInterval = data.length > 10 ? Math.max(0, Math.floor(data.length / 6) - 1) : 0;
  return (
    <div className="text-[#172033] dark:text-foreground">
      <ChartContainer config={seriesConfig(series)} className={className}>
        <BarChart
          data={data}
          layout={layout}
          margin={horizontal
            ? { left: 4, right: variant === 'effort' ? 132 : 56, top: 8, bottom: variant === 'effort' ? 4 : 8 }
            : { left: 20, right: 16, top: 26, bottom: 4 }}
          barCategoryGap={horizontal ? 10 : 18}
        >
          {horizontal ? (
            <>
              <XAxis
                type="number"
                hide
                domain={[0, (dataMax: number) => (dataMax || 1) * (variant === 'effort' ? 1.9 : 1.28)]}
              />
              <YAxis
                type="category"
                dataKey={categoryKey}
                axisLine={false}
                tickLine={false}
                width={148}
                tick={<CategoryTick horizontal />}
                interval={0}
              />
            </>
          ) : (
            <>
              <YAxis type="number" hide domain={[0, (dataMax: number) => (dataMax || 1) * 1.22]} />
              <XAxis
                type="category"
                dataKey={categoryKey}
                axisLine={{ stroke: AXIS_LINE }}
                tickLine={false}
                tick={<CategoryTick />}
                interval={tickInterval}
                height={36}
              />
            </>
          )}
          <ChartTooltip
            cursor={{ fill: 'rgba(23, 32, 51, 0.04)' }}
            content={(
              <ProductionTooltip
                format={valueFormatter}
                stacked={variant === 'stacked'}
              />
            )}
          />
          {variant !== 'effort' && (
            <Legend
              verticalAlign="bottom"
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ fontSize: 12, color: MUTED, paddingTop: 8 }}
              formatter={(value) => cutLabel(String(value), 22)}
            />
          )}
          {series.map((item, seriesIndex) => {
            const isLast = seriesIndex === series.length - 1;
            const radius: [number, number, number, number] = variant === 'effort'
              ? [10, 10, 10, 10]
              : [4, 4, 4, 4];
            return (
              <Bar
                key={item.key}
                dataKey={item.key}
                name={item.label}
                fill={item.color}
                stackId={variant === 'stacked' ? 'esfuerzo' : undefined}
                barSize={variant === 'effort' ? 34 : undefined}
                maxBarSize={variant === 'effort' ? 34 : 64}
                radius={radius}
                animationDuration={350}
              >
                {variant === 'effort' && data.map((row, index) => (
                  <Cell key={`${item.key}-${index}`} fill={String(row.color || item.color)} />
                ))}
                {variant === 'effort' && (
                  <LabelList
                    dataKey={item.key}
                    content={(props) => (
                      <EffortEndLabel box={props as LabelBox} total={grand} format={valueFormatter} />
                    )}
                  />
                )}
                {variant === 'stacked' && showBarLabels && (
                  <LabelList
                    dataKey={item.key}
                    content={(props) => (
                      <SegmentLabel
                        box={props as LabelBox}
                        format={valueFormatter}
                        minValue={minSegment}
                        horizontal={horizontal}
                      />
                    )}
                  />
                )}
                {variant === 'stacked' && isLast && showBarLabels && (
                  <LabelList
                    dataKey={item.key}
                    content={(props) => (
                      <StackTotalLabel
                        box={props as LabelBox}
                        totals={totals}
                        format={valueFormatter}
                        horizontal={horizontal}
                      />
                    )}
                  />
                )}
                {variant === 'grouped' && showBarLabels && (
                  <LabelList
                    dataKey={item.key}
                    position="top"
                    formatter={(value: number) => (asNumber(value) > 0 ? valueFormatter(asNumber(value)) : '')}
                    style={{ fill: 'currentColor', fontSize: 11, fontWeight: 700 }}
                  />
                )}
              </Bar>
            );
          })}
        </BarChart>
      </ChartContainer>
    </div>
  );
}
