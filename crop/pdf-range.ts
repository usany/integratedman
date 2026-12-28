#!/usr/bin/env node
import { PDFDocument } from 'pdf-lib';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const HELP = `
pdf-range - extract a page range from a PDF file

Usage:
  node pdf-range.ts <input.pdf> <range> [output.pdf]

Arguments:
  input.pdf   Path to the source PDF file.
  range       Pages to extract. 1-based, in order given.
              Examples: "3"  "1-5"  "2-4,7,9-11"
  output.pdf  Optional output path. Defaults to <input>-pages-<range>.pdf

Examples:
  node pdf-range.ts report.pdf 1-5
  node pdf-range.ts report.pdf 2-4,7,9-11 excerpt.pdf
`;

function fail(msg: string): never {
  console.error('Error: ' + msg);
  console.error(HELP);
  process.exit(1);
}

/**
 * Parse a range string like "3", "1-5", "2-4,7,9-11" into a sorted,
 * de-duplicated array of 1-based page numbers.
 */
export function parseRange(str: string): number[] {
  const pages = new Set<number>();
  for (const part of str.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const m = token.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) fail(`Invalid page token: "${token}"`);
    const start = Number(m[1]);
    const end = m[2] !== undefined ? Number(m[2]) : start;
    if (start < 1 || end < start) fail(`Invalid page range: "${token}"`);
    for (let p = start; p <= end; p++) pages.add(p);
  }
  if (pages.size === 0) fail('No pages specified');
  return [...pages].sort((a, b) => a - b);
}

function basenameNoExt(path: string): string {
  const base = path.replace(/\\/g, '/').split('/').pop() || 'output';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length < 2 || args[0] === '-h' || args[0] === '--help') {
    console.log(HELP);
    process.exit(args[0] === '-h' || args[0] === '--help' ? 0 : 1);
  }

  const [input, rangeStr, outputArg] = args;
  const pages = parseRange(rangeStr);

  const srcBytes = await readFile(resolve(input));
  const src = await PDFDocument.load(srcBytes, { ignoreEncryption: true });

  const max = src.getPageCount();
  for (const p of pages) {
    if (p > max) fail(`Page ${p} out of range (PDF has ${max} pages)`);
  }

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, pages.map((p) => p - 1));
  for (const page of copied) out.addPage(page);

  const outBytes = await out.save();
  const outPath =
    outputArg ||
    resolve(input, '..', `${basenameNoExt(input)}-pages-${rangeStr.replace(/[^\w,-]/g, '')}.pdf`);

  await writeFile(outPath, outBytes);
  console.log(`Wrote ${copied.length} page(s) -> ${outPath}`);
}

main().catch((err: unknown) => {
  console.error('Error: ' + (err instanceof Error ? err.message : String(err)));
  process.exit(1);
});