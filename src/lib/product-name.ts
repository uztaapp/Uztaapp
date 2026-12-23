export function capitalizeProductName(name: string, language?: string) {
  return name
    .trim()
    .replace(/\p{L}/u, (letter) => letter.toLocaleUpperCase(language));
}
