declare module 'pdf-parse/lib/pdf-parse.js' {
  const pdfParse: (data: Buffer | Uint8Array, options?: { pagerender?: (pageData: unknown) => Promise<string> }) => Promise<{ text: string; numpages: number }>;
  export default pdfParse;
}
