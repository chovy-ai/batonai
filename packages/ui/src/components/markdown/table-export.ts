function cellText(cell: Element): string {
  return (cell.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function readTableRows(table: Element): { headers: string[]; rows: string[][] } {
  const headerCells = Array.from(table.querySelectorAll('thead tr th, thead tr td'));
  const bodyRows = Array.from(table.querySelectorAll('tbody tr'));

  if (headerCells.length > 0) {
    return {
      headers: headerCells.map(cellText),
      rows: bodyRows.map((row) => Array.from(row.querySelectorAll('th, td')).map(cellText)),
    };
  }

  const allRows = Array.from(table.querySelectorAll('tr')).map((row) =>
    Array.from(row.querySelectorAll('th, td')).map(cellText),
  );
  return {
    headers: allRows[0] ?? [],
    rows: allRows.slice(1),
  };
}

export function serializeTableToMarkdown(table: Element): string {
  const { headers, rows } = readTableRows(table);
  const colCount = Math.max(headers.length, ...rows.map((r) => r.length), 0);
  if (colCount === 0) {
    return '';
  }
  const escapeCell = (value: string) => value.replace(/\|/g, '\\|');
  const padRow = (cells: string[]) =>
    Array.from({ length: colCount }, (_, i) => escapeCell(cells[i] ?? ''));
  const lines = [
    `| ${padRow(headers).join(' | ')} |`,
    `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${padRow(row).join(' | ')} |`),
  ];
  return lines.join('\n');
}

export function serializeTableToCsv(table: Element): string {
  const { headers, rows } = readTableRows(table);
  const all = headers.length > 0 ? [headers, ...rows] : rows;
  const escapeCsv = (value: string) => {
    if (/[",\n\r]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };
  return all.map((row) => row.map(escapeCsv).join(',')).join('\n');
}

export function serializeTableToHtml(table: Element): string {
  const { headers, rows } = readTableRows(table);
  const esc = (value: string) =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const thead =
    headers.length > 0
      ? `<thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>`
      : '';
  const tbody =
    rows.length > 0
      ? `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>`
      : '';
  return `<table>${thead}${tbody}</table>`;
}

export function serializeTableForChat(table: Element): { text: string; html: string } {
  const { headers, rows } = readTableRows(table);
  const all = headers.length > 0 ? [headers, ...rows] : rows;
  const colCount = Math.max(...all.map((r) => r.length), 0);
  const widths = Array.from({ length: colCount }, (_, col) =>
    Math.max(3, ...all.map((row) => (row[col] ?? '').length)),
  );
  const formatLine = (cells: string[]) =>
    widths
      .map((w, i) => (cells[i] ?? '').padEnd(w))
      .join('  ')
      .trimEnd();
  const lines: string[] = [];
  if (headers.length > 0) {
    lines.push(formatLine(headers));
    lines.push(widths.map((w) => '-'.repeat(w)).join('  '));
  }
  for (const row of rows) {
    lines.push(formatLine(row));
  }
  return {
    text: lines.join('\n'),
    html: `<meta charset="utf-8">${serializeTableToHtml(table)}`,
  };
}

function measureColumnWidths(
  all: string[][],
  colCount: number,
  fontFamily: string,
  padX: number,
): number[] | null {
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  if (!measureCtx) {
    return null;
  }
  measureCtx.font = `600 13px ${fontFamily}`;
  return Array.from({ length: colCount }, (_, col) => {
    let maxW = 60;
    for (const row of all) {
      maxW = Math.max(maxW, measureCtx.measureText(row[col] ?? '').width);
    }
    return Math.min(320, Math.ceil(maxW) + padX * 2);
  });
}

function drawTableRow(
  ctx: CanvasRenderingContext2D,
  row: string[],
  colWidths: number[],
  options: {
    readonly isHeader: boolean;
    readonly fontFamily: string;
    readonly fg: string;
    readonly border: string;
    readonly outerPad: number;
    readonly padX: number;
    readonly rowHeight: number;
    readonly width: number;
    readonly y: number;
  },
): void {
  const { isHeader, fontFamily, fg, border, outerPad, padX, rowHeight, width, y } = options;
  ctx.font = `${isHeader ? '600' : '400'} 13px ${fontFamily}`;
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';

  let x = outerPad;
  for (let c = 0; c < colWidths.length; c += 1) {
    const colW = colWidths[c] ?? 80;
    ctx.fillText(row[c] ?? '', x + (c === 0 ? 0 : padX), y + rowHeight / 2, colW - padX);
    x += colW;
  }

  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(outerPad, y + rowHeight - 0.5);
  ctx.lineTo(width - outerPad, y + rowHeight - 0.5);
  ctx.stroke();
}

export async function renderTableToPngBlob(table: HTMLTableElement): Promise<Blob | null> {
  if (typeof document === 'undefined') {
    return null;
  }
  const { headers, rows } = readTableRows(table);
  const all = headers.length > 0 ? [headers, ...rows] : rows;
  const colCount = Math.max(...all.map((r) => r.length), 0);
  if (colCount === 0) {
    return null;
  }

  const rootStyle = getComputedStyle(document.documentElement);
  const bg = rootStyle.getPropertyValue('--baton-background').trim() || 'Canvas';
  const fg = rootStyle.getPropertyValue('--baton-foreground').trim() || 'CanvasText';
  const border = rootStyle.getPropertyValue('--baton-border').trim() || 'GrayText';
  const fontFamily = rootStyle.fontFamily || 'system-ui, sans-serif';
  const padX = 16;
  const outerPad = 20;
  const rowHeight = 34;

  const colWidths = measureColumnWidths(all, colCount, fontFamily, padX);
  if (!colWidths) {
    return null;
  }

  const width = colWidths.reduce((a, b) => a + b, 0) + outerPad * 2;
  const height = all.length * rowHeight + outerPad * 2;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  ctx.scale(dpr, dpr);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  let y = outerPad;
  for (let r = 0; r < all.length; r += 1) {
    drawTableRow(ctx, all[r] ?? [], colWidths, {
      isHeader: headers.length > 0 && r === 0,
      fontFamily,
      fg,
      border,
      outerPad,
      padX,
      rowHeight,
      width,
      y,
    });
    y += rowHeight;
  }

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function copyTableFormat(
  table: HTMLTableElement,
  format: 'markdown' | 'csv' | 'html' | 'chat' | 'png',
): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    return false;
  }
  if (format === 'png') {
    const blob = await renderTableToPngBlob(table);
    if (!blob || typeof ClipboardItem === 'undefined' || !navigator.clipboard.write) {
      return false;
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  }
  if (format === 'chat') {
    const { text, html } = serializeTableForChat(table);
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          'text/html': new Blob([html], { type: 'text/html' }),
        }),
      ]);
      return true;
    }
    await navigator.clipboard.writeText(text);
    return true;
  }
  const text =
    format === 'markdown'
      ? serializeTableToMarkdown(table)
      : format === 'csv'
        ? serializeTableToCsv(table)
        : serializeTableToHtml(table);

  if (format === 'html' && typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/plain': new Blob([text], { type: 'text/plain' }),
        'text/html': new Blob([`<meta charset="utf-8">${text}`], { type: 'text/html' }),
      }),
    ]);
    return true;
  }
  await navigator.clipboard.writeText(text);
  return true;
}
