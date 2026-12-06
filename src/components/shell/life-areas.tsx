"use client";
import { createContext, useContext } from "react";
import type { LifeSlot } from "@/lib/life";

/** Which life place the dock shows (School, Work or none), decided on the server. Set once by the app shell. */
export const LifeSlotContext = createContext<LifeSlot>("school");
export const useLifeSlot = () => useContext(LifeSlotContext);
