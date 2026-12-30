import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatValue, type WidgetDataOf } from "@/lib/widget-data";

type LineData = Pick<WidgetDataOf<"series">, "points" | "unit">;

const TICK = { fill: "var(--muted-foreground)" };
const TICKS = { compactFrom: 10_000 };
const LONGEST_TICK_UNIT = 2;

function summary({ points, unit }: LineData): string {
  const known = points.filter((point) => point.value !== null);
  const ranked = [...known].sort((a, b) => Number(a.value) - Number(b.value));
  const say = (point: LineData["points"][number]) => `${formatValue(point.value, unit)}, ${point.label}`;
  return `Lowest ${say(ranked[0])}. Highest ${say(ranked[ranked.length - 1])}. Latest ${say(known[known.length - 1])}.`;
}

export function Line({ points, unit, label }: LineData & { label: string }) {
  const config = { value: { label, color: "var(--primary)" } } satisfies ChartConfig;
  const tickUnit = unit && unit.length <= LONGEST_TICK_UNIT ? unit : undefined;
  const known = (index: number) => typeof points[index]?.value === "number";
  const alone = (index: number) => known(index) && !known(index - 1) && !known(index + 1);
  return (
    <figure aria-label={`${label}. ${summary({ points, unit })}`} className="px-1 py-3 md:px-2">
      <ChartContainer config={config} className="aspect-auto h-44 w-full desk:h-52">
        <AreaChart data={points} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tick={TICK} tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} interval="equidistantPreserveStart" />
          <YAxis
            tick={TICK}
            tickLine={false}
            axisLine={false}
            width={60}
            tickCount={4}
            tickFormatter={(value: number) => formatValue(value, tickUnit, TICKS)}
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
            dot={({ key, cx, cy, index }) =>
              alone(index) ? <circle key={key} cx={cx} cy={cy} r={3} fill="var(--color-value)" /> : <g key={key} />
            }
            isAnimationActive={false}
          />
        </AreaChart>
      </ChartContainer>
    </figure>
  );
}
