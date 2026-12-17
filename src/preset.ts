import { fileURLToPath } from 'node:url'
export function previewAnnotations(entries: string[] = []) {
  return [...entries, fileURLToPath(new URL('./preview.js', import.meta.url))]
}
