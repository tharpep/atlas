import { Card, CardContent, CardDescription } from "@/components/ui/card";
import { defineWidget } from "./catalog";

interface StatData {
  label: string;
  value: string | number;
}

function isStat(data: unknown): data is StatData {
  if (typeof data !== "object" || data === null) return false;
  const { label, value } = data as Record<string, unknown>;
  return typeof label === "string" && (typeof value === "string" || typeof value === "number");
}

export const statWidget = defineWidget({
  type: "stat",
  accepts: isStat,
  render: ({ label, value }) => (
    <Card size="sm">
      <CardContent className="flex flex-col gap-0.5">
        <CardDescription>{label}</CardDescription>
        <span className="font-display text-heading text-ink tabular-nums">{value}</span>
      </CardContent>
    </Card>
  ),
});
