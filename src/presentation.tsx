import { categoryNames } from "./category-labels";
import { createContext, useContext } from "react";
import type { Store } from "./model";
import { categoryHelp } from "./movement-catalog";
export type CategoryPresentation = Record<
  string,
  { name: string; description: string }
>;
export const CategoryPresentationContext = createContext<CategoryPresentation>(
  {},
);
export const categoryTitle = (data: CategoryPresentation, key: string) =>
  (Object.hasOwn(data, key) && data[key]?.name !== key
    ? data[key]?.name
    : undefined) ||
  (Object.hasOwn(categoryNames, key) ? categoryNames[key] : key);
export const categoryDescription = (data: CategoryPresentation, key: string) =>
  (Object.hasOwn(data, key) ? data[key]?.description : undefined) ??
  categoryHelp.find(([name]) => name === key)?.[1] ??
  "Categoria personalizzata per organizzare le tue operazioni.";
export function useCategoryPresentation() {
  const data = useContext(CategoryPresentationContext);
  return {
    title: (key: string) => categoryTitle(data, key),
    description: (key: string) => categoryDescription(data, key),
  };
}
/** ISO stays in storage and native date inputs; visible dates are unambiguous Italian short dates. */
export function displayDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(2, 4)}`
    : value;
}
export function categoryAllowed(category: string, kind: string) {
  return (
    !(kind === "income" && category === "Altre uscite") &&
    !(kind === "expense" && category === "Altre entrate")
  );
}
export function categorySettings(store: Store) {
  return store.categoryPresentation || {};
}
