import type { SubmitItem } from '@batonai/data-service';
import { comparer } from 'mobx';

/** Treats empty optional fields consistently across queue RPCs and saved drafts. */
export function sameSubmitItem(left: SubmitItem, right: SubmitItem): boolean {
  return comparer.structural(normalize(left), normalize(right));
}

function normalize(item: SubmitItem) {
  return {
    ...item,
    references: item.references ?? [],
    mentions: item.mentions ?? [],
    model: item.model ?? null,
    reasoningEffort: item.reasoningEffort ?? null,
    serviceTier: item.serviceTier ?? null,
    permissionMode: item.permissionMode ?? null,
    kind: item.kind ?? null,
  };
}
