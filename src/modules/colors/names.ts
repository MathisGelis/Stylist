import type { ColorFamily } from "@/modules/garments/constants";

const TABLE: [RegExp, ColorFamily][] = [
  [/\b(ivory|ecru|écru|cream|off[- ]?white|bone)\b/, "cream"],
  [/\bwhite\b/, "white"],
  [/\b(black|jet|ebony)\b/, "black"],
  [/\b(grey|gray|charcoal|silver|slate|anthracite)\b/, "grey"],
  [/\bnavy\b|\bmidnight\b/, "navy"],
  [/\b(blue|denim|cobalt|azure|indigo|teal|turquoise|sky)\b/, "blue"],
  [/\b(beige|sand|tan|nude|stone|taupe|oatmeal|champagne)\b/, "beige"],
  [/\b(camel|caramel|cognac|tobacco|ochre|mustard brown)\b/, "camel"],
  [/\b(brown|chocolate|chestnut|coffee|mocha|espresso|walnut)\b/, "brown"],
  [/\b(olive|khaki|army|military|moss)\b/, "khaki"],
  [/\b(green|emerald|sage|forest|mint|bottle)\b/, "green"],
  [/\b(yellow|mustard|lemon|gold|saffron)\b/, "yellow"],
  [/\b(orange|rust|terracotta|apricot|coral|peach|salmon)\b/, "orange"],
  [/\b(burgundy|wine|bordeaux|maroon|oxblood|plum red)\b/, "burgundy"],
  [/\b(red|scarlet|crimson|tomato)\b/, "red"],
  [/\b(pink|blush|rose|fuchsia|magenta)\b/, "pink"],
  [/\b(purple|lavender|lilac|violet|plum|mauve|aubergine)\b/, "purple"],
];

/** Famille de couleur correspondant à un nom de couleur (anglais ou français courant). Null si inconnu. */
export function colorNameToFamily(name: string): ColorFamily | null {
  const n = name.toLowerCase().trim();
  for (const [re, family] of TABLE) if (re.test(n)) return family;
  return null;
}
