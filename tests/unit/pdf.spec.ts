import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('учебный PDF-счёт', () => {
  it('лежит в public/materials и является PDF-документом', async () => {
    const pdfPath = resolve(process.cwd(), 'public/materials/invoice-demo.pdf');
    const file = await readFile(pdfPath);

    expect(file.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(file.byteLength).toBeGreaterThan(10_000);
  });
});
