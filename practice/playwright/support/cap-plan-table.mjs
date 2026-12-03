// Prints the capstone's risk register with the tags the plan gives each test. Run from practice/playwright:
//   node support/cap-plan-table.mjs [--impl exercises|solutions]
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const impl = process.argv.includes('--impl') ? process.argv[process.argv.indexOf('--impl') + 1] : 'exercises';
const root = resolve(import.meta.dirname, '..');
const { riskScore, tagsFor, needsAnOwner } = await import(
  pathToFileURL(resolve(root, impl, 'capstone', 'cap-tags.ts')).href
);
const { shopPlan } = await import(pathToFileURL(resolve(root, 'support', 'cap-test-plan.ts')).href);

console.log('id       L  I  score  tags');
for (const test of [...shopPlan].sort((a, b) => riskScore(b) - riskScore(a))) {
  const tags = test.automate
    ? tagsFor(test).join(' ')
    : `not automated${test.mandatory ? ' (mandatory)' : ''}`;
  console.log(
    `${test.id.padEnd(8)} ${test.likelihood}  ${test.impact}  ${String(riskScore(test)).padStart(5)}  ${tags}`,
  );
}
console.log(`needs an owner: ${needsAnOwner(shopPlan).join(', ')}`);
