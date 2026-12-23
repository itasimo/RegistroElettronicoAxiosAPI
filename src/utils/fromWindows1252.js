// Caratteri di Windows-1252 da \u0080 a \u009F; gli spazi sono i codici non assegnati
const CARATTERI = "€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ";

/**
 * Axios manda trattini, virgolette ed euro con i codici di Windows, che
 * altrove sono caratteri di controllo e si vedono come quadratini.
 * @param {any} value - Valore di un JSON; se non è una stringa resta com'è
 * @returns {any} Valore con i caratteri giusti
 */
export default function fromWindows1252(value) {
    if (typeof value !== "string") return value;
    return value.replace(/[\u0080-\u009F]/g, (c) => CARATTERI[c.charCodeAt(0) - 0x80].trim());
}
