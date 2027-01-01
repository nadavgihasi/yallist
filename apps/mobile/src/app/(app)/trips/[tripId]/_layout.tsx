import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** Opening a sheet by URL (reload, shared link) still renders the trip underneath it. */
export const unstable_settings = { initialRouteName: 'index' };

const sheet = {
  presentation: 'transparentModal',
  animation: 'fade',
  contentStyle: { backgroundColor: 'transparent' },
} as const;

export default function TripLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="items/new" options={sheet} />
      <Stack.Screen name="items/bulk" options={sheet} />
      <Stack.Screen name="items/copy" options={sheet} />
      <Stack.Screen name="items/[itemId]" options={sheet} />
      <Stack.Screen name="expenses/new" options={sheet} />
      <Stack.Screen name="expenses/[expenseId]/index" options={sheet} />
      <Stack.Screen name="expenses/[expenseId]/edit" options={sheet} />
      <Stack.Screen name="expenses/[expenseId]/receipt" options={sheet} />
      <Stack.Screen name="payments/new" options={sheet} />
      <Stack.Screen name="balances/[userId]" options={sheet} />
      <Stack.Screen name="money-history" options={sheet} />
      <Stack.Screen name="payments/[paymentId]" options={sheet} />
      <Stack.Screen name="categories/new" options={sheet} />
      <Stack.Screen name="categories/[categoryId]" options={sheet} />
      <Stack.Screen name="cover" options={sheet} />
      <Stack.Screen name="rename" options={sheet} />
      <Stack.Screen name="meetup" options={sheet} />
      <Stack.Screen name="stay" options={sheet} />
      <Stack.Screen name="album" options={sheet} />
      <Stack.Screen name="invite" options={sheet} />
      <Stack.Screen name="picture" options={sheet} />
      <Stack.Screen name="shop/index" />
      <Stack.Screen name="shop/start" options={sheet} />
      <Stack.Screen name="shop/finish" options={sheet} />
      <Stack.Screen name="bag" options={sheet} />
      <Stack.Screen name="again" options={sheet} />
      <Stack.Screen name="split" options={sheet} />
      <Stack.Screen name="car" options={sheet} />
      <Stack.Screen name="meals/index" />
      <Stack.Screen name="meals/new" options={sheet} />
      <Stack.Screen name="meals/[mealId]/index" options={sheet} />
      <Stack.Screen name="meals/[mealId]/ingredients" options={sheet} />
      <Stack.Screen name="delete" options={sheet} />
    </Stack>
  );
}
