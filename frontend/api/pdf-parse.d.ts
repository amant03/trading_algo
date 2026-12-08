declare module 'pdf-parse/lib/pdf-parse.js' {
  const pdfParse: (data: Uint8Array) => Promise<{ text?: string }>;
  export default pdfParse;
}
