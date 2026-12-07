"use client";
import * as React from "react";
import Link from "next/link";
import { Bell, Flame, Heart, MessageCircle } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Empty } from "@/components/ui/misc";
import { relativeTime } from "@/lib/dates";
import type { AppNotification } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useApp } from "./app-provider";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = { milestone: Flame, reaction: Heart, comment: MessageCircle };

export function NotificationsButton() {
  const { api } = useApp();
  const [items, setItems] = React.useState<AppNotification[]>([]);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    api.getNotifications().then(setItems).catch(() => {});
  }, [api]);

  const unread = items.filter((n) => !n.read).length;

  function onOpenChange(o: boolean) {
    setOpen(o);
    if (o && unread) {
      api.markNotificationsRead().catch(() => {});
      setTimeout(() => setItems((list) => list.map((n) => ({ ...n, read: true }))), 1500);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <button onClick={() => onOpenChange(true)} className="relative grid size-11 place-items-center rounded-full border border-line bg-surface" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
        <Bell className="size-5" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-flame text-[10px] font-bold text-black">{unread}</span>}
      </button>
      <DialogContent title="Notifications">
        {items.length === 0 ? (
          <Empty icon={<Bell className="size-6" />} title="All quiet" body="Reactions, comments and squad milestones show up here." />
        ) : (
          <ul className="-mx-2 space-y-1">
            {items.map((n) => {
              const Icon = ICONS[n.kind] ?? Bell;
              return (
                <li key={n.id}>
                  <Link href={n.link ?? "/feed"} onClick={() => setOpen(false)} className={cn("flex gap-3 rounded-2xl p-3 hover:bg-surface-2", !n.read && "bg-surface-2")}>
                    <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", n.kind === "milestone" ? "bg-flame/15 text-flame" : "bg-volt/10 text-volt")}>
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{n.title}</span>
                      {n.body && <span className="block truncate text-xs text-muted">{n.body}</span>}
                    </span>
                    <span className="text-xs text-dim">{relativeTime(n.created_at)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
