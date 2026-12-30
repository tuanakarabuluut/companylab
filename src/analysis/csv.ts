const DELIMITERS = [',', ';', '\t'] as const;

export interface Table {
  header: string[];
  rows: string[][];
}

/** Reads CSV as Excel writes it: quoted fields, and commas, semicolons or tabs in between. */
export function parseCsv(text: string): Table | null {
  const content = text.replace(/^\uFEFF/, '');
  const [header, ...rows] = splitRows(content, detectDelimiter(content));
  if (!header || header.length < 2 || rows.length === 0) return null;
  return { header: header.map((name) => name.trim()), rows };
}

function detectDelimiter(text: string): string {
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const count = (delimiter: string) => firstLine.split(delimiter).length;
  return [...DELIMITERS].sort((a, b) => count(b) - count(a))[0] ?? ',';
}

function splitRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let isQuoted = false;

  function endRow() {
    row.push(field);
    if (row.some((value) => value.trim() !== '')) rows.push(row);
    row = [];
    field = '';
  }

  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (isQuoted) {
      if (character !== '"') field += character;
      else if (text[i + 1] === '"') field += text[i++];
      else isQuoted = false;
    } else if (character === '"' && field === '') {
      isQuoted = true;
    } else if (character === delimiter) {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      endRow();
    } else if (character !== '\r') {
      field += character;
    }
  }
  endRow();
  return rows;
}
