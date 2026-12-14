import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';

type ComboboxFilter = ReturnType<typeof ComboboxPrimitive.useFilter>;

function composeAccents(match: ComboboxFilter['contains']): ComboboxFilter['contains'] {
  return (item, query, itemToString) =>
    match(
      typeof item === 'string' ? (item.normalize('NFC') as typeof item) : item,
      query.normalize('NFC'),
      itemToString && ((value) => itemToString(value).normalize('NFC')),
    );
}

export function useComboboxFilter(
  options?: Parameters<typeof ComboboxPrimitive.useFilter>[0],
): ComboboxFilter {
  const filter = ComboboxPrimitive.useFilter(options);
  return {
    contains: composeAccents(filter.contains),
    startsWith: composeAccents(filter.startsWith),
    endsWith: composeAccents(filter.endsWith),
  };
}
