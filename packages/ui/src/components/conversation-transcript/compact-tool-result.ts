/** Display short JSON object properties without redundant outer braces; copy retains the raw payload. */
export function compactToolResult(output: string): string {
  let value: unknown;
  try {
    value = JSON.parse(output);
  } catch {
    return output;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return output;
  }
  const entries = Object.entries(value);
  if (
    entries.length === 0 ||
    entries.some(([, field]) => field !== null && typeof field === 'object')
  ) {
    return output;
  }
  const rows: string[] = [];
  let previousNumeric = false;
  entries.forEach(([key, field], index) => {
    const line = `${JSON.stringify(key)}: ${JSON.stringify(field)}${index < entries.length - 1 ? ',' : ''}`;
    const numeric = typeof field === 'number';
    const previous = rows.at(-1);
    if (numeric && previousNumeric && previous && previous.length + line.length < 78) {
      rows[rows.length - 1] = `${previous}  ${line}`;
    } else {
      rows.push(line);
    }
    previousNumeric = numeric;
  });
  return rows.join('\n');
}
