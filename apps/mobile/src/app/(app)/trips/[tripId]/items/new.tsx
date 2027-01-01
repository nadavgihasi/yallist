import type { ItemKind, ListKind } from '@yallist/domain';
import { onlineManager } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';

import { saved, sameIds, type SentIds } from '@/features/trip/addItem';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { ItemForm } from '@/features/trip/ItemForm';
import { requestReveal } from '@/features/trip/reveal';
import { statusOf } from '@/lib/api';
import { newId } from '@/lib/newId';
import { awaitAnswer, useTrip, useTripAction } from '@/state/trips';

export default function AddItem() {
  const params = useLocalSearchParams<{
    tripId: string;
    list?: ListKind;
    categoryId?: string;
    /** From my own list: `each`. */
    kind?: ItemKind;
  }>();
  const act = useTripAction(params.tripId);
  const close = useCloseSheet(params.tripId);
  const categories = useTrip(params.tripId)?.categories;
  const last = useRef<SentIds>(undefined);
  return (
    <ItemForm
      tripId={params.tripId}
      list={params.list === 'buy' ? 'buy' : 'bring'}
      categoryId={params.categoryId}
      kind={params.kind === 'each' ? 'each' : undefined}
      // Closes once saved: a failed save keeps the sheet, and what was typed, open.
      onSubmit={(item, claim, newCategory) => {
        // Back on the trip, its list scrolls to the new item and marks it.
        requestReveal(params.tripId, { kind: 'item', list: item.list, name: item.name });
        const ids = sameIds(
          last.current,
          item,
          newCategory ?? categories?.find((c) => c.id === item.categoryId)?.name,
          newId,
        );
        last.current = ids;
        return saved(
          (action, answer) => {
            awaitAnswer(action, answer);
            act(action);
          },
          {
            type: 'addItem',
            id: ids.item,
            item,
            claim: claim ? item.quantityNeeded : 0,
            at: new Date().toISOString(),
            newCategory: newCategory ? { id: ids.category, name: newCategory } : undefined,
          },
          onlineManager.isOnline(),
        ).then(
          () => close(),
          (error: unknown) => {
            // Someone deleted what the first save added: the next one adds it anew.
            if (statusOf(error) === 410) last.current = undefined;
            throw error;
          },
        );
      }}
      // The item the list already has, instead of this sheet.
      onOpen={(itemId) =>
        router.replace({
          pathname: '/trips/[tripId]/items/[itemId]',
          params: { tripId: params.tripId, itemId },
        })
      }
      onClose={close}
    />
  );
}
