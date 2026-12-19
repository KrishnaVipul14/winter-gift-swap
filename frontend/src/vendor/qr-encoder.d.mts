// Minimal typing for the vendored qrcode-generator 2.0.4 ESM module.
declare function createQr(type: 0, correction: 'M'): {
  addData(data: string): void;
  make(): void;
  createDataURL(cellSize: number, margin: number): string;
};

export default createQr;
