type SearchRoot = Document | ShadowRoot;

export function queryAllDeep<T extends Element>(
  root: SearchRoot,
  selector: string
): T[] {
  const results: T[] = Array.from(root.querySelectorAll<T>(selector));

  for (const element of root.querySelectorAll<HTMLElement>("*")) {
    if (element.shadowRoot) {
      results.push(...queryAllDeep<T>(element.shadowRoot, selector));
    }
  }

  return results;
}

export function queryDeep<T extends Element>(
  root: SearchRoot,
  selector: string
): T | null {
  const direct = root.querySelector<T>(selector);
  if (direct) {
    return direct;
  }

  for (const element of root.querySelectorAll<HTMLElement>("*")) {
    if (!element.shadowRoot) {
      continue;
    }

    const nested = queryDeep<T>(element.shadowRoot, selector);
    if (nested) {
      return nested;
    }
  }

  return null;
}
