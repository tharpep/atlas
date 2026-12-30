import { useCallback, useId, useState, type ReactNode } from "react";
import { Bell, ChevronDown, Plus } from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";

import { Chip } from "@/components/system/chip";
import { EmptyState } from "@/components/system/empty-state";
import { Facts } from "@/components/system/facts";
import { Fold } from "@/components/system/fold";
import { ListMore, ListRow, ListSection, SectionHead } from "@/components/system/list";
import { ErrorBoundary } from "@/components/system/error-boundary";
import { Note } from "@/components/system/note";
import { Page, PageBody } from "@/components/system/page";
import { Segmented } from "@/components/system/segmented";
import { StatusPill } from "@/components/system/status-pill";
import { toneDot, toneText, type Tone } from "@/components/system/tone";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useTheme } from "@/components/theme/theme-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ColorPicker } from "@/components/ui/color-picker";
import { ConfirmProvider, useConfirm } from "@/components/ui/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast, Toaster } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PHONE_QUERY, useIsMobile } from "@/hooks/use-is-mobile";
import { useVisiblePoll } from "@/hooks/use-visible-poll";
import { hexToHsl, hslToHex, isHex, normalizeHex } from "@/lib/color";
import { filterRows, sortRows } from "@/lib/data-table";
import { cn } from "@/lib/utils";
import { JsonSchemaLibDemo, WidgetDataLibDemo, WidgetsDemo } from "./widget-demos";

const BUTTON_VARIANTS = ["default", "outline", "ghost", "secondary", "destructive", "link"] as const;
const BUTTON_SIZES = ["xs", "sm", "default", "lg"] as const;
const BADGE_VARIANTS = ["default", "secondary", "outline", "ghost", "destructive", "tag"] as const;
const TONES: Tone[] = ["neutral", "accent", "ok", "warn", "err"];
const SIZES = ["caption", "meta", "body", "title", "heading"] as const;
const SIZE_CLASS: Record<(typeof SIZES)[number], string> = {
  caption: "text-caption",
  meta: "text-meta",
  body: "text-body",
  title: "text-title",
  heading: "text-heading",
};
const SWATCHES = [
  ["bg", "bg-bg"],
  ["surface", "bg-surface"],
  ["raised", "bg-raised"],
  ["line", "bg-line"],
  ["ink", "bg-ink"],
  ["ink-2", "bg-ink-2"],
  ["muted-fg", "bg-muted-foreground"],
  ["primary", "bg-primary"],
  ["ok", "bg-ok"],
  ["warn", "bg-warn"],
  ["err", "bg-err"],
] as const;
const PLANS = [
  { value: "free", label: "Free" },
  { value: "team", label: "Team" },
  { value: "pro", label: "Pro" },
];
const JOBS = [
  { name: "Weekly report", owner: "Ada", cost: "$0.04", took: "12s" },
  { name: "Nightly backup", owner: "Grace", cost: "$0.31", took: "2m 4s" },
  { name: "Inbox triage", owner: "Linus", cost: "$0.01", took: "6s" },
];
interface Run {
  id: string;
  job: string;
  owner: string;
  runs: number;
  cost: number;
  lastRun: Date | null;
}
const RUNS: Run[] = [
  { id: "1", job: "Weekly report", owner: "Ada", runs: 52, cost: 0.04, lastRun: new Date("2026-12-14T07:00:00Z") },
  { id: "2", job: "Nightly backup", owner: "Grace", runs: 365, cost: 0.31, lastRun: new Date("2026-12-19T03:30:00Z") },
  { id: "3", job: "Inbox triage", owner: "Linus", runs: 1204, cost: 0.01, lastRun: new Date("2026-12-20T06:10:00Z") },
  { id: "4", job: "Invoice export", owner: "Margaret", runs: 12, cost: 1.2, lastRun: new Date("2026-12-01T09:00:00Z") },
  { id: "5", job: "Job 10 cleanup", owner: "Ada", runs: 30, cost: 0.09, lastRun: new Date("2026-12-18T22:00:00Z") },
  { id: "6", job: "Job 2 cleanup", owner: "Grace", runs: 30, cost: 0.08, lastRun: null },
  { id: "7", job: "Price check", owner: "Linus", runs: 720, cost: 0.02, lastRun: new Date("2026-12-20T05:00:00Z") },
  { id: "8", job: "Calendar sync", owner: "Margaret", runs: 2160, cost: 0.0, lastRun: new Date("2026-12-20T07:00:00Z") },
];
const RUN_COLUMNS: DataTableColumn<Run>[] = [
  { key: "job", header: "Job", sortable: true },
  { key: "owner", header: "Owner", sortable: true },
  { key: "runs", header: "Runs", sortable: true, align: "end" },
  { key: "cost", header: "Cost", sortable: true, align: "end", cell: (row) => <span className="font-mono">${row.cost.toFixed(2)}</span> },
  {
    key: "lastRun",
    header: "Last run",
    sortable: true,
    cell: (row) => (row.lastRun ? row.lastRun.toISOString().slice(0, 10) : <span className="text-muted-foreground">never</span>),
  },
];
const NOTES = ["Plan the week", "Renew the domain", "Call the dentist"];
const COLOR_SWATCHES = ["#2563eb", "#16a34a", "#d97706", "#dc2626", "#9333ea", "#0f172a"];
const SPEND = [
  { day: "Mon", cost: 0.42 },
  { day: "Tue", cost: 0.61 },
  { day: "Wed", cost: 0.38 },
  { day: "Thu", cost: 0.95 },
  { day: "Fri", cost: 0.72 },
  { day: "Sat", cost: 0.2 },
  { day: "Sun", cost: 0.31 },
];
const SPEND_CONFIG = { cost: { label: "Spend", color: "var(--color-primary)" } } satisfies ChartConfig;

function SegmentedDemo() {
  const [value, setValue] = useState<"all" | "open" | "failed">("all");
  return (
    <Segmented
      label="Filter"
      value={value}
      onChange={setValue}
      options={[
        { value: "all", label: "Everything" },
        { value: "open", label: "Open", count: 2 },
        { value: "failed", label: "Failed" },
      ]}
    />
  );
}

function FoldDemo() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex max-w-lg flex-col gap-2">
      <Fold title="Recent jobs" summary={JOBS.length}>
        <div className="flex flex-col gap-1 text-meta text-ink-2">
          {JOBS.map((job) => (
            <span key={job.name}>{job.name}</span>
          ))}
        </div>
      </Fold>
      <Fold title="Open by default" summary="$0.36" defaultOpen>
        <p className="text-meta text-ink-2">Pass defaultOpen when the section should start open.</p>
      </Fold>
      <Fold title="Controlled" summary={open ? "open" : "closed"} open={open} onOpenChange={setOpen}>
        <p className="text-meta text-ink-2">Pass open and onOpenChange to remember a fold or set several at once.</p>
      </Fold>
      <Button variant="outline" size="sm" className="self-start" onClick={() => setOpen(!open)}>
        {open ? "Close" : "Open"} the controlled fold
      </Button>
    </div>
  );
}

function ListDemo() {
  const [shown, setShown] = useState(false);
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="flex flex-col gap-5">
      <ListSection title="Today">
        <ListRow
          leading={<Bell className="text-muted-foreground" />}
          title="Weekly report"
          description="Sent to the team with 3 charts and 2 tables."
          time="07:00"
          meta={<span>12s</span>}
        />
        <ListRow
          leading={<Bell className="text-err" />}
          title="Nightly backup"
          description="Failed at the upload step."
          time="06:30"
          meta={<span>2m 4s</span>}
          onClick={() => {}}
        />
      </ListSection>
      <section className="flex flex-col gap-3">
        <SectionHead title="Spend by owner" count={expanded ? 5 : 3} />
        <ListSection>
          <ListRow flush title="Ada" description="Reports and charts" value="$2.14" meta={<span>61 calls</span>} />
          <ListRow
            flush
            title="Grace"
            description="A clickable row with a button that is not part of the row's click"
            onClick={() => {}}
            action={
              <Button variant="ghost" size="xs" className="font-mono" onClick={() => setShown((s) => !s)}>
                {shown ? "$1.31" : "•••••"}
              </Button>
            }
          />
          <ListRow
            flush
            wrap
            title="A long title that wraps onto a second line on a phone instead of being cut off with an ellipsis"
            value="$0.14"
          />
          {expanded ? (
            <>
              <ListRow flush title="Linus" value="$0.01" />
              <ListRow flush title="Margaret" value="$0.00" />
            </>
          ) : (
            <ListMore flush count={2} onClick={() => setExpanded(true)} />
          )}
        </ListSection>
      </section>
    </div>
  );
}

function BaseDemo() {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
        {SWATCHES.map(([name, swatch]) => (
          <div key={name} className="flex flex-col gap-1">
            <div className={cn("h-10 rounded-md ring-1 ring-line", swatch)} />
            <span className="font-mono text-caption text-muted-foreground">{name}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1">
        {SIZES.map((size) => (
          <p key={size} className={cn("text-ink", SIZE_CLASS[size])}>
            <span className="font-mono text-caption text-muted-foreground">{size}</span> The quick brown fox
          </p>
        ))}
        <p className="font-display text-heading text-ink">Display type in Fraunces</p>
        <p className="font-mono text-meta text-ink-2">Mono type in Geist Mono 0123456789</p>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-meta text-ink-2">
        <div className="rounded-lg bg-surface px-4 py-3 shadow-floating">shadow-floating</div>
        <div className="flex h-(--tap-min) items-center rounded-lg bg-raised px-4">tap-min</div>
        <span className="rounded-md bg-raised px-2 py-1 font-mono text-caption">
          <span className="phone:inline desk:hidden">phone</span>
          <span className="hidden desk:inline">desk</span>
        </span>
      </div>
    </div>
  );
}

function UtilsDemo() {
  const merged = cn("text-meta text-ink-2", "text-ink");
  return (
    <div className="flex flex-col gap-1 text-meta text-ink-2">
      <code className="font-mono">cn("text-meta text-ink-2", "text-ink")</code>
      <code className="font-mono text-ink">{merged}</code>
    </div>
  );
}

function VisiblePollDemo() {
  const [polls, setPolls] = useState(0);
  const load = useCallback(() => setPolls((n) => n + 1), []);
  useVisiblePoll(load, 5000);
  return <p className="text-meta text-ink-2">Polled {polls} times: now, every 5 seconds while visible, and on return to the tab.</p>;
}

function IsMobileDemo() {
  const isMobile = useIsMobile();
  return (
    <div className="flex flex-col gap-1 text-meta text-ink-2">
      <p>
        useIsMobile() is <span className="font-mono text-ink">{String(isMobile)}</span>
      </p>
      <p className="font-mono text-caption text-muted-foreground">{PHONE_QUERY}</p>
    </div>
  );
}

function ThemeDemo() {
  const { theme } = useTheme();
  return (
    <div className="flex items-center gap-3 text-meta text-ink-2">
      <ThemeToggle orientation="horizontal" />
      <span>
        Stored as <span className="font-mono text-ink">theme = {theme}</span>
      </span>
    </div>
  );
}

function ToastDemo() {
  const [notes, setNotes] = useState(NOTES);
  function remove(note: string) {
    const index = notes.indexOf(note);
    setNotes(notes.filter((n) => n !== note));
    toast({
      title: "Note deleted",
      description: note,
      action: {
        label: "Undo",
        onClick: () =>
          setNotes((current) => {
            const next = current.filter((n) => n !== note);
            next.splice(index, 0, note);
            return next;
          }),
      },
    });
  }
  return (
    <div className="flex max-w-md flex-col gap-3">
      <Toaster />
      <ListSection>
        {notes.map((note) => (
          <ListRow
            key={note}
            flush
            title={note}
            action={
              <Button variant="ghost" size="xs" onClick={() => remove(note)}>
                Delete
              </Button>
            }
          />
        ))}
        {notes.length === 0 && <p className="px-1 py-2 text-meta text-muted-foreground">All deleted. Undo from the toast.</p>}
      </ListSection>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => toast({ title: "Saved", tone: "ok" })}>
          Saved
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => toast({ title: "Sync failed", description: "The service did not answer.", tone: "err" })}
        >
          Failed
        </Button>
      </div>
    </div>
  );
}

function ConfirmDemo() {
  return (
    <ConfirmProvider>
      <ConfirmButtons />
    </ConfirmProvider>
  );
}

function ConfirmButtons() {
  const confirm = useConfirm();
  const [answer, setAnswer] = useState<boolean | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="destructive"
          onClick={async () =>
            setAnswer(
              await confirm({
                title: "Delete this entry?",
                description: "It leaves the journal and cannot be brought back.",
                confirmLabel: "Delete",
                destructive: true,
              })
            )
          }
        >
          Delete entry
        </Button>
        <Button
          variant="outline"
          onClick={async () => setAnswer(await confirm({ title: "Publish the weekly report?", confirmLabel: "Publish" }))}
        >
          Publish
        </Button>
      </div>
      <p className="text-meta text-ink-2">
        confirm() resolved <span className="font-mono text-ink">{answer === null ? "nothing yet" : String(answer)}</span>
      </p>
    </div>
  );
}

function Bomb() {
  const [broken, setBroken] = useState(false);
  if (broken) throw new Error("This panel broke");
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line px-4 py-6">
      <Button variant="outline" onClick={() => setBroken(true)}>
        Break this panel
      </Button>
      <span className="text-meta text-ink-2">It throws on click.</span>
    </div>
  );
}

function ErrorBoundaryDemo() {
  const [caught, setCaught] = useState(0);
  return (
    <div className="flex max-w-md flex-col gap-2">
      <ErrorBoundary onError={() => setCaught((n) => n + 1)}>
        <Bomb />
      </ErrorBoundary>
      <p className="text-caption text-muted-foreground">onError has run {caught} times.</p>
    </div>
  );
}

function DataTableDemo() {
  return (
    <DataTable
      rows={RUNS}
      columns={RUN_COLUMNS}
      rowKey={(row) => row.id}
      filterKeys={["job", "owner"]}
      empty="No jobs yet."
    />
  );
}

function SliderDemo() {
  const [volume, setVolume] = useState(40);
  const [range, setRange] = useState<readonly number[]>([20, 65]);
  return (
    <div className="flex max-w-sm flex-col gap-5">
      <div className="flex flex-col gap-1">
        <p className="flex justify-between text-meta text-ink-2">
          <span>Volume</span>
          <span className="font-mono text-caption text-muted-foreground">{volume}</span>
        </p>
        <Slider value={volume} onValueChange={setVolume} getAriaLabel={() => "Volume"} />
      </div>
      <div className="flex flex-col gap-1">
        <p className="flex justify-between text-meta text-ink-2">
          <span>Budget range</span>
          <span className="font-mono text-caption text-muted-foreground">
            {range[0]} to {range[1]}
          </span>
        </p>
        <Slider value={range} onValueChange={setRange} getAriaLabel={(i) => (i === 0 ? "Minimum" : "Maximum")} />
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-meta text-ink-2">Brightness (locked)</p>
        <Slider defaultValue={30} disabled getAriaLabel={() => "Brightness, locked"} />
      </div>
    </div>
  );
}

function ColorPickerDemo() {
  const [color, setColor] = useState("#2563eb");
  return (
    <div className="flex flex-col gap-3">
      <ColorPicker value={color} onChange={setColor} swatches={COLOR_SWATCHES} />
      <p className="text-meta text-ink-2">
        onChange last gave <span className="font-mono text-ink">{color}</span>
      </p>
    </div>
  );
}

function ColorLibDemo() {
  const hex = normalizeHex("#2AF") ?? "";
  const hsl = hexToHsl(hex);
  const lines = [
    ["isHex(\"#2af\")", String(isHex("#2af"))],
    ["normalizeHex(\"#2AF\")", hex],
    ["hexToHsl(\"" + hex + "\")", `${hsl.h}, ${hsl.s}%, ${hsl.l}%`],
    ["hslToHex(...)", hslToHex(hsl)],
  ];
  return (
    <div className="flex flex-col gap-1 text-meta text-ink-2">
      {lines.map(([call, result]) => (
        <p key={call} className="flex flex-wrap gap-x-2 font-mono">
          <span>{call}</span>
          <span className="text-ink">{result}</span>
        </p>
      ))}
    </div>
  );
}

function DataTableLibDemo() {
  const cheapest = sortRows(RUNS, "cost", "asc").slice(0, 3).map((r) => r.job);
  const newest = sortRows(RUNS, "lastRun", "desc").slice(0, 3).map((r) => r.job);
  const matches = filterRows(RUNS, " ADA ", ["owner"]).map((r) => r.job);
  const lines = [
    ['sortRows(runs, "cost", "asc")', cheapest.join(", ")],
    ['sortRows(runs, "lastRun", "desc")', newest.join(", ")],
    ['filterRows(runs, " ADA ", ["owner"])', matches.join(", ")],
  ];
  return (
    <div className="flex flex-col gap-1.5 text-meta text-ink-2">
      {lines.map(([call, result]) => (
        <p key={call} className="flex flex-col gap-0.5">
          <span className="font-mono">{call}</span>
          <span className="text-ink">{result}</span>
        </p>
      ))}
    </div>
  );
}

function FieldDemo() {
  const id = useId();
  return (
    <FieldGroup className="max-w-sm">
      <Field>
        <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
        <Input id={`${id}-name`} placeholder="Weekly report" />
        <FieldDescription>Shown in the list and in notifications.</FieldDescription>
      </Field>
      <Field data-invalid>
        <FieldLabel htmlFor={`${id}-when`}>Schedule</FieldLabel>
        <Input id={`${id}-when`} defaultValue="every day at" aria-invalid />
        <FieldError>Add a time, such as “every day at 7am”.</FieldError>
      </Field>
      <Field orientation="horizontal">
        <Switch id={`${id}-push`} defaultChecked />
        <FieldLabel htmlFor={`${id}-push`}>Notify me</FieldLabel>
      </Field>
    </FieldGroup>
  );
}

export const demos: Record<string, () => ReactNode> = {
  "pryce-base": () => <BaseDemo />,
  utils: () => <UtilsDemo />,
  badge: () => (
    <div className="flex flex-wrap gap-2">
      {BADGE_VARIANTS.map((variant) => (
        <Badge key={variant} variant={variant}>
          {variant}
        </Badge>
      ))}
    </div>
  ),
  button: () => (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {BUTTON_VARIANTS.map((variant) => (
          <Button key={variant} variant={variant}>
            {variant}
          </Button>
        ))}
        <Button disabled>disabled</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {BUTTON_SIZES.map((size) => (
          <Button key={size} variant="outline" size={size}>
            <Plus aria-hidden="true" />
            {size}
          </Button>
        ))}
        <Button variant="outline" size="icon" aria-label="Add">
          <Plus aria-hidden="true" />
        </Button>
      </div>
    </div>
  ),
  card: () => (
    <Card className="max-w-sm">
      <CardHeader>
        <CardTitle>Spend</CardTitle>
        <CardDescription>Last 7 days</CardDescription>
      </CardHeader>
      <CardContent className="font-mono text-heading text-ink">$3.59</CardContent>
    </Card>
  ),
  chart: () => (
    <ChartContainer config={SPEND_CONFIG} className="h-40 w-full max-w-lg">
      <AreaChart data={SPEND} margin={{ left: 8, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Area dataKey="cost" type="monotone" stroke="var(--color-cost)" fill="var(--color-cost)" fillOpacity={0.15} />
      </AreaChart>
    </ChartContainer>
  ),
  checkbox: () => (
    <div className="flex items-center gap-3">
      <Checkbox defaultChecked aria-label="Checked" />
      <Checkbox aria-label="Unchecked" />
      <Checkbox disabled aria-label="Disabled" />
    </div>
  ),
  collapsible: () => (
    <Collapsible className="flex max-w-sm flex-col gap-2">
      <CollapsibleTrigger className={buttonVariants({ variant: "ghost", className: "self-start text-meta" })}>
        Recent jobs
        <span className="font-mono text-caption text-muted-foreground">3</span>
        <ChevronDown aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-1 text-meta text-ink-2">
        {JOBS.map((job) => (
          <span key={job.name}>{job.name}</span>
        ))}
      </CollapsibleContent>
    </Collapsible>
  ),
  dialog: () => (
    <Dialog>
      <DialogTrigger className={buttonVariants({ variant: "outline" })}>Open dialog</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete “Weekly report”?</DialogTitle>
          <DialogDescription>Its run history is deleted too. This can't be undone.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline">Cancel</Button>
          <Button variant="destructive">Delete</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
  "color-lib": () => <ColorLibDemo />,
  "color-picker": () => <ColorPickerDemo />,
  "confirm-dialog": () => <ConfirmDemo />,
  "data-table": () => <DataTableDemo />,
  "data-table-lib": () => <DataTableLibDemo />,
  "json-schema-lib": () => <JsonSchemaLibDemo />,
  "widget-data-lib": () => <WidgetDataLibDemo />,
  "dropdown-menu": () => (
    <DropdownMenu>
      <DropdownMenuTrigger className={buttonVariants({ variant: "outline" })}>
        Actions
        <ChevronDown aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-44">
        <DropdownMenuItem>Run now</DropdownMenuItem>
        <DropdownMenuItem>Edit</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
  field: () => <FieldDemo />,
  input: () => (
    <div className="flex max-w-sm flex-col gap-2">
      <Input placeholder="Search" />
      <Input defaultValue="Disabled" disabled />
    </div>
  ),
  label: () => <Label>Timezone</Label>,
  select: () => (
    <Select items={PLANS} defaultValue="team">
      <SelectTrigger className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PLANS.map((plan) => (
          <SelectItem key={plan.value} value={plan.value}>
            {plan.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
  separator: () => (
    <div className="flex max-w-sm flex-col gap-2 text-meta text-ink-2">
      Above
      <Separator />
      Below
    </div>
  ),
  sheet: () => (
    <Sheet>
      <SheetTrigger className={buttonVariants({ variant: "outline" })}>Open sheet</SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Weekly report</SheetTitle>
          <SheetDescription>Runs every Monday at 7am and goes to the team.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
  slider: () => <SliderDemo />,
  switch: () => (
    <div className="flex items-center gap-3">
      <Switch defaultChecked aria-label="On" />
      <Switch aria-label="Off" />
      <Switch size="sm" defaultChecked aria-label="Small" />
    </div>
  ),
  table: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Job</TableHead>
          <TableHead>Owner</TableHead>
          <TableHead className="text-right">Cost</TableHead>
          <TableHead className="text-right">Took</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {JOBS.map((job) => (
          <TableRow key={job.name}>
            <TableCell className="font-medium text-ink">{job.name}</TableCell>
            <TableCell className="text-ink-2">{job.owner}</TableCell>
            <TableCell className="text-right font-mono text-ink-2">{job.cost}</TableCell>
            <TableCell className="text-right font-mono text-ink-2">{job.took}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
  textarea: () => <Textarea className="max-w-sm" placeholder="What should it do?" />,
  tooltip: () => (
    <Tooltip>
      <TooltipTrigger className={buttonVariants({ variant: "outline", size: "icon" })} aria-label="Notifications">
        <Bell aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>Notifications</TooltipContent>
    </Tooltip>
  ),
  toast: () => <ToastDemo />,
  tone: () => (
    <div className="flex flex-col gap-1.5 text-meta">
      {TONES.map((tone) => (
        <div key={tone} className="flex items-center gap-2">
          <span className={cn("size-1.5 rounded-full", toneDot[tone])} aria-hidden="true" />
          <span className={toneText[tone]}>{tone}</span>
        </div>
      ))}
    </div>
  ),
  chip: () => (
    <div className="flex flex-wrap gap-1.5">
      <Chip tone="warn" onClick={() => {}}>
        2 to check
      </Chip>
      <Chip onClick={() => {}}>Renews in 3 days</Chip>
    </div>
  ),
  "empty-state": () => (
    <EmptyState title="No jobs yet" action={{ label: "New job", onClick: () => {} }}>
      Jobs you create show up here with their schedule and last run.
    </EmptyState>
  ),
  "error-boundary": () => <ErrorBoundaryDemo />,
  facts: () => (
    <div className="max-w-sm">
      <Facts
        rows={[
          ["Owner", "Ada"],
          ["Schedule", "Every day at 7am"],
          ["Last run", <span className="font-mono">12s, $0.04</span>],
        ]}
      />
    </div>
  ),
  fold: () => <FoldDemo />,
  list: () => <ListDemo />,
  note: () => (
    <div className="flex max-w-lg flex-col gap-2">
      <Note>Figures come from a nightly export, so a balance can be a day old.</Note>
      <Note tone="warn" lead="Older than usual.">
        The last export was 9 days ago.
      </Note>
      <Note tone="err" lead="Sync failed.">
        The service did not answer. Showing the last saved figures.
      </Note>
    </div>
  ),
  page: () => (
    <div className="h-48 overflow-hidden rounded-lg border border-line">
      <Page>
        <PageBody className="gap-2 pt-3">
          <p className="text-body font-medium text-ink">Page and PageBody</p>
          <p className="text-meta text-ink-2">
            A full-height column with a scrolling body, 1024px wide at most, padded for the phone's bottom inset.
          </p>
        </PageBody>
      </Page>
    </div>
  ),
  segmented: () => <SegmentedDemo />,
  "status-pill": () => (
    <div className="flex flex-wrap gap-2">
      {TONES.map((tone) => (
        <StatusPill key={tone} tone={tone} pulse={tone === "accent"}>
          {tone}
        </StatusPill>
      ))}
    </div>
  ),
  widgets: () => <WidgetsDemo />,
  "use-visible-poll": () => <VisiblePollDemo />,
  "use-is-mobile": () => <IsMobileDemo />,
  theme: () => <ThemeDemo />,
};
