"use client";
import { isSupabaseConfigured } from "../supabase/config";
import { createDemoApi } from "./demo";
import { createSupabaseApi } from "./supabase";
import type { Api } from "./types";

const DEMO_FLAG = "lockin-demo";
let instance: Api | null = null;

export function isDemoActive(): boolean {
  if (!isSupabaseConfigured) return true;
  if (typeof window === "undefined") return false;
  return localStorage.getItem(DEMO_FLAG) === "1";
}

export function getApi(): Api {
  const wantDemo = isDemoActive();
  if (!instance || (instance.mode === "demo") !== wantDemo) {
    instance = wantDemo ? createDemoApi() : createSupabaseApi();
  }
  return instance;
}

export function enterDemo() {
  localStorage.setItem(DEMO_FLAG, "1");
  instance = null;
}

export function exitDemo() {
  localStorage.removeItem(DEMO_FLAG);
  instance = null;
}

export type { Api };
