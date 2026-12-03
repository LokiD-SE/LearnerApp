// Reference solution - templates state what the test cares about: names, quantities, totals, the order of the
// elements. They leave out the header row, the buttons inside the quantity cells and the links. A name is
// written with JSON.stringify, which produces a valid YAML double-quoted string.

export interface CartLine {
  name: string;
  quantity: number;
  total: string;
}

const quoted = (value: string): string => JSON.stringify(value);

export function cartAriaTemplate(lines: CartLine[], grandTotal: string): string {
  const rows = lines.flatMap((line) => [
    '    - row:',
    `      - cell ${quoted(line.name)}`,
    '      - cell:',
    `        - text: ${quoted(String(line.quantity))}`,
    `      - cell ${quoted(line.total)}`,
  ]);
  return [
    '- heading "Your cart" [level=1]',
    '- table "Cart lines":',
    '  - rowgroup:',
    ...rows,
    `- paragraph: ${quoted(`Total ${grandTotal}`)}`,
  ].join('\n');
}

export function payRegionAriaTemplate(grandTotal: string): string {
  return [
    '- region "Payment":',
    '  - textbox "Email for the receipt"',
    `  - button ${quoted(`Pay ${grandTotal}`)} [disabled]`,
  ].join('\n');
}
