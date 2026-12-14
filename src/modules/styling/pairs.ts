/** Clé symétrique d'une association (couleurs ou pièces) : « camel+navy ». */
export function pairKey(a: string, b: string): string {
  return [a, b].sort().join("+");
}
