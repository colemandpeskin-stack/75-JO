"use client";
import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/misc";
import { useApp } from "@/components/app/app-provider";
import { diffDays, formatDate } from "@/lib/dates";
import type { DailyLog } from "@/lib/api/types";

const VOLT = "#2cf58b";
const FLAME = "#ff6b1a";
const GRID = "#1f1f1f";
const AXIS = { fill: "#6b6b6b", fontSize: 11 };

interface Point {
  date: string;
  label: string;
  day: number;
  weight: number | null;
  completion: number;
  workouts: number;
  protein: number;
  sleep: number | null;
  pagesTotal: number;
}

function ChartCard({ title, subtitle, children, empty }: { title: string; subtitle?: string; children: React.ReactNode; empty?: boolean }) {
  return (
    <Card className="p-4">
      <div className="mb-3 px-1">
        <h3 className="font-display text-lg font-bold">{title}</h3>
        {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
      </div>
      {empty ? <Empty title="Not enough data yet" body="Keep logging — this fills in fast." /> : <div className="h-44">{children}</div>}
    </Card>
  );
}

function Tip({ active, payload, unit }: { active?: boolean; payload?: { value: number; payload: Point }[]; unit: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0]!;
  return (
    <div className="rounded-xl border border-line bg-bg/95 px-3 py-2 text-xs shadow-xl">
      <div className="text-muted">
        Day {p.payload.day} · {p.payload.label}
      </div>
      <div className="mt-0.5 font-semibold text-fg tabular">
        {p.value}
        {unit}
      </div>
    </div>
  );
}

export function Trends({ logs, start }: { logs: DailyLog[]; start: string }) {
  const { me } = useApp();
  const s = me.settings;
  const cumulative = logs.reduce<number[]>((acc, l) => [...acc, (acc[acc.length - 1] ?? 0) + l.pages_read], []);
  const pages = cumulative[cumulative.length - 1] ?? 0;
  const data: Point[] = logs.map((l, i) => {
    return {
      date: l.log_date,
      label: formatDate(l.log_date),
      day: diffDays(l.log_date, start) + 1,
      weight: l.weight,
      completion: Math.round(l.completion),
      workouts: l.workout_count,
      protein: l.protein_g,
      sleep: l.sleep_hours,
      pagesTotal: cumulative[i]!,
    };
  });
  const weights = data.filter((d) => d.weight != null);
  const axis = { tick: AXIS, axisLine: false, tickLine: false } as const;
  const common = { data, margin: { top: 6, right: 6, bottom: 0, left: -18 } };
  const cursor = { stroke: "#3a3a3a", strokeWidth: 1 };

  return (
    <div className="space-y-4">
      <ChartCard title="Habit consistency" subtitle="Daily completion %" empty={data.length < 2}>
        <ResponsiveContainer>
          <AreaChart {...common}>
            <defs>
              <linearGradient id="cfill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={VOLT} stopOpacity={0.35} />
                <stop offset="1" stopColor={VOLT} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="day" {...axis} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} {...axis} />
            <Tooltip content={<Tip unit="%" />} cursor={cursor} />
            <Area type="monotone" dataKey="completion" stroke={VOLT} strokeWidth={2} fill="url(#cfill)" activeDot={{ r: 5, stroke: "#131313", strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Body weight" subtitle="Private — only you see this (lb)" empty={weights.length < 2}>
        <ResponsiveContainer>
          <LineChart data={weights} margin={common.margin}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="day" {...axis} />
            <YAxis domain={["dataMin - 2", "dataMax + 2"]} allowDecimals={false} {...axis} />
            <Tooltip content={<Tip unit=" lb" />} cursor={cursor} />
            <Line type="monotone" dataKey="weight" stroke="#f5f5f4" strokeWidth={2} dot={{ r: 4, fill: "#f5f5f4", stroke: "#131313", strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Workout frequency" subtitle="Sessions per day · goal 2" empty={data.length < 2}>
        <ResponsiveContainer>
          <BarChart {...common} barCategoryGap={2}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="day" {...axis} />
            <YAxis allowDecimals={false} {...axis} />
            <Tooltip content={<Tip unit=" sessions" />} cursor={{ fill: "#ffffff08" }} />
            <ReferenceLine y={2} stroke="#3a3a3a" strokeDasharray="4 4" />
            <Bar dataKey="workouts" fill={VOLT} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Protein intake" subtitle={`Grams per day · target ${s.protein_target} g`} empty={data.length < 2}>
        <ResponsiveContainer>
          <BarChart {...common} barCategoryGap={2}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="day" {...axis} />
            <YAxis {...axis} />
            <Tooltip content={<Tip unit=" g" />} cursor={{ fill: "#ffffff08" }} />
            <ReferenceLine y={s.protein_target} stroke={FLAME} strokeDasharray="4 4" />
            <Bar dataKey="protein" fill="#f5f5f4" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Sleep duration" subtitle={`Hours · target ${s.sleep_target} h`} empty={data.filter((d) => d.sleep != null).length < 2}>
        <ResponsiveContainer>
          <LineChart {...common}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="day" {...axis} />
            <YAxis domain={[4, 10]} {...axis} />
            <Tooltip content={<Tip unit=" h" />} cursor={cursor} />
            <ReferenceLine y={s.sleep_target} stroke="#3a3a3a" strokeDasharray="4 4" />
            <Line type="monotone" dataKey="sleep" stroke="#a78bfa" strokeWidth={2} dot={false} connectNulls activeDot={{ r: 5, stroke: "#131313", strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Reading progress" subtitle={`${pages} pages total`} empty={data.length < 2}>
        <ResponsiveContainer>
          <AreaChart {...common}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="day" {...axis} />
            <YAxis {...axis} />
            <Tooltip content={<Tip unit=" pages" />} cursor={cursor} />
            <Area type="monotone" dataKey="pagesTotal" stroke={FLAME} strokeWidth={2} fill={FLAME} fillOpacity={0.12} activeDot={{ r: 5, stroke: "#131313", strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}
