// Colours, icons and labels for red / yellow / green mastery, in one place so every view agrees.

import type { MasteryStatus } from "@/shared/contract";

// Every status has a text label and an icon too, so colour is never the only signal.
export const STATUS_STYLE: Record<
  MasteryStatus,
  { label: string; icon: string; node: string; pill: string; bar: string }
> = {
  red: {
    label: "Needs work",
    icon: "✗",
    node: "border-red-500 bg-red-50 text-red-900",
    pill: "bg-red-100 text-red-800",
    bar: "bg-red-500",
  },
  yellow: {
    label: "Getting there",
    icon: "~",
    node: "border-amber-500 bg-amber-50 text-amber-900",
    pill: "bg-amber-100 text-amber-800",
    bar: "bg-amber-500",
  },
  green: {
    label: "Solid",
    icon: "✓",
    node: "border-emerald-500 bg-emerald-50 text-emerald-900",
    pill: "bg-emerald-100 text-emerald-800",
    bar: "bg-emerald-500",
  },
};
