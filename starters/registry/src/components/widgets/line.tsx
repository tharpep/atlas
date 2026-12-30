import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatValue, type WidgetDataOf } from "@/lib/widget-data";

const TICK = { fill: "var(--muted-foreground)" };
const COMPACT_TICKS_FROM = 10_000;

export function Line({ points, unit, label }: Pick<WidgetDataOf<"series">, "points" | "unit"> & { label: string }) {
  const config = { value: { label, color: "var(--primary)" } } satisfies ChartConfig;
  return (
    <figure aria-label={label} className="px-1 py-3 md:px-2">
      <ChartContainer config={config} className="aspect-auto h-44 w-full desk:h-52">
        <AreaChart data={points} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tick={TICK} tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} interval="equidistantPreserveStart" />
          <YAxis
            tick={TICK}
            tickLine={false}
            axisLine={false}
            width={52}
            tickCount={4}
            tickFormatter={(value: number) => formatValue(value, unit, COMPACT_TICKS_FROM)}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => String(payload[0]?.payload.label)}
                formatter={(value) => <span className="font-medium text-ink tabular-nums">{formatValue(Number(value), unit)}</span>}
              />
            }
          />
          <Area
            dataKey="value"
            type="linear"
            stroke="var(--color-value)"
            strokeWidth={2}
            fill="var(--color-value)"
            fillOpacity={0.1}
            dot={points.length === 1}
            isAnimationActive={false}
          />
        </AreaChart>
      </ChartContainer>
    </figure>
  );
}
