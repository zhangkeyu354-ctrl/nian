import type { FC, ReactNode } from "react";
import type { Goods as Amounts, Option } from "../../../../packages/agricola/engine/index.mjs";
export interface CardMeta { id: string; name: string; deck: string; number: number; type?: "occupation" | "minor" | "major" | "playerAction"; playerActionCardType?: "minor" | "occupation"; cost?: Record<string, unknown>; altCosts?: Record<string, number>[]; players?: string; vp?: number; extraVp?: boolean; passing?: boolean }
export function registerText(messages: Record<string, string>, cards: Record<string, CardMeta>): void;
export function say(key: string, params?: Record<string, string | number>): string;
export function cardName(id: string): string;
export const Rich: FC<{ text: string }>;
export const Goods: FC<{ of: Amounts; pay?: boolean; vp?: number }>;
export function optionContent(option: Option, sourceCard?: string): ReactNode;
export function effect(preview: unknown): ReactNode;
export function logParts(entry: unknown, names: Record<string, string>, colors: Record<string, string>): ReactNode[];
export function moorEffect(id: string, players: number): string;
