"use client";
import * as React from "react";
import { Check, Search, X } from "lucide-react";
import { FOOD_CATEGORIES } from "@/lib/diet";
import { Segmented } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

type Filter = "all" | "allowed" | "prohibited";

export function DietGuide() {
  const [q, setQ] = React.useState("");
  const [filter, setFilter] = React.useState<Filter>("all");
  const query = q.trim().toLowerCase();

  const cats = FOOD_CATEGORIES.filter((c) => filter === "all" || c.status === filter)
    .map((c) => {
      const catMatch = c.name.toLowerCase().includes(query);
      return { ...c, items: !query || catMatch ? c.items : c.items.filter((i) => i.toLowerCase().includes(query)) };
    })
    .filter((c) => c.items.length > 0);

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-5 space-y-3 bg-bg/90 px-5 pb-3 pt-2 backdrop-blur">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-dim" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search foods — e.g. rice, soda, salmon"
            className="h-12 w-full rounded-full border border-line bg-surface pl-11 pr-4 text-[16px] outline-none focus:border-volt/50"
            aria-label="Search foods"
          />
        </div>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "allowed", label: "Allowed" },
            { value: "prohibited", label: "Avoid" },
          ]}
        />
      </div>
      {cats.length === 0 && (
        <p className="py-10 text-center text-sm text-muted">
          Not on the list. When in doubt: is it a whole food your great-grandparents would recognize? If not, skip it.
        </p>
      )}
      <div className="mt-2 space-y-3">
        {cats.map((c) => (
          <section key={c.id} className={cn("rounded-3xl border p-5", c.status === "allowed" ? "border-line bg-surface" : "border-danger/20 bg-[#140c0c]")}>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">{c.name}</h2>
              <span
                className={cn(
                  "flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider",
                  c.status === "allowed" ? "bg-volt/15 text-volt" : "bg-danger/15 text-danger",
                )}
              >
                {c.status === "allowed" ? <Check className="size-3" /> : <X className="size-3" />}
                {c.status === "allowed" ? "Allowed" : "Avoid"}
              </span>
            </div>
            {c.note && <p className="mt-1 text-xs text-muted">{c.note}</p>}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {c.items.map((i) => (
                <span key={i} className="rounded-full border border-line bg-bg/40 px-3 py-1.5 text-sm">
                  {i}
                </span>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
