import type { LeadLineItem, LeadListItem } from "@/features/admin/leads/lead-list-types";

export type ArrivalDateStat = { date: string; count: number };

export type ArrivalDayLead = Omit<LeadListItem, "items"> & {
  items: LeadLineItem[];
};