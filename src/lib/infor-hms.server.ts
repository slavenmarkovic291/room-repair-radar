import { extractText, getDocumentProxy } from 'unpdf';
import { parseInforHmsText, type InforHmsResult } from './infor-hms';

export async function readNativeInforPdf(dataUrl: string): Promise<InforHmsResult | null> {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return parseInforHmsText(text);
}
