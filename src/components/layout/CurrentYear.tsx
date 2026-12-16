"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getClientYear = () => new Date().getFullYear();
const getServerYear = () => null;

export default function CurrentYear() {
  const year = useSyncExternalStore<number | null>(
    subscribe,
    getClientYear,
    getServerYear,
  );
  return year;
}
