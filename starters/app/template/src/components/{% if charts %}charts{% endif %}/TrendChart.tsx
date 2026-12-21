import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { cn } from "@/lib/utils";

export interface TrendPoint {
  label: string;
  value: number;
}

export function TrendChart({ data, name = "Value", className }: { data: TrendPoint[]; name?: string; className?: string }) {
  const config = { value: { label: name, color: "var(--primary)" } } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={cn("aspect-auto h-48 w-full", className)}>
      <AreaChart data={data} margin={{ left: 4, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" />
        <ChartTooltip content={<ChartTooltipContent hideLabel />} />
        <Area dataKey="value" type="monotone" stroke="var(--color-value)" fill="var(--color-value)" fillOpacity={0.15} />
      </AreaChart>
    </ChartContainer>
  );
}
