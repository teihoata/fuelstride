import type {
  GroceryItem,
  GroceryList,
  PantryItem,
  PriceEstimate,
  PriceObservation,
} from '../schemas/grocery.js';
import { userExample } from './identity.js';
import { mealPlanExample, recipeExample } from './nutrition.js';

export const priceEstimateExample = {
  cents: 450,
  basis: 'own_price',
  observedAt: '2026-12-12T10:30:00Z',
  retailer: 'woolworths_nz',
} satisfies PriceEstimate;

export const groceryItemExample = {
  id: '01936c8e-1c2a-7000-8000-000000000011',
  name: 'Rolled oats',
  quantity: 500,
  unit: 'g',
  grams: 500,
  aisle: 'pantry',
  checked: false,
  fromRecipeIds: [recipeExample.id],
  version: 1,
  estimate: priceEstimateExample,
} satisfies GroceryItem;

export const groceryListExample = {
  id: '01936c8e-1c2a-7000-8000-000000000010',
  userId: userExample.id,
  mealPlanId: mealPlanExample.id,
  title: 'Week of 21/12/2026',
  retailer: 'paknsave',
  items: [groceryItemExample],
} satisfies GroceryList;

export const pantryItemExample = {
  id: '01936c8e-1c2a-7000-8000-000000000012',
  userId: userExample.id,
  name: 'Rolled oats',
  quantity: 750,
  unit: 'g',
  expiresOn: '2027-03-01',
} satisfies PantryItem;

export const priceObservationExample = {
  id: '01936c8e-1c2a-7000-8000-000000000013',
  userId: userExample.id,
  name: 'Rolled oats',
  brand: 'Harraways',
  barcode: '9400000000012',
  retailer: 'new_world',
  storeName: 'New World Victoria Park',
  packSize: 1000,
  packUnit: 'g',
  priceCents: 549,
  unitPriceCents: 549,
  unitPriceBasis: 'kg',
  memberPriceCents: 499,
  multiBuy: { quantity: 2, totalCents: 980 },
  isSpecial: true,
  validFrom: '2026-12-16',
  validTo: '2026-12-22',
  observedAt: '2026-12-20T03:15:00Z',
  origin: 'receipt',
} satisfies PriceObservation;
