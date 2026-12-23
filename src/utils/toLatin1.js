const SOSTITUZIONI = {
    "\u2018": "'", "\u2019": "'", "\u201C": '"', "\u201D": '"',
    "\u2013": "-", "\u2014": "-", "\u2026": "...", "\u20AC": "euro", "\u00A0": " ",
};

/**
 * Prepara i testi di un comando: la cifratura di Axios accetta solo Latin-1.
 * Virgolette, trattini, puntini ed euro vengono sostituiti; per gli altri
 * caratteri (es. emoji) lancia un errore leggibile invece di quello di `btoa`.
 * @param {any} value - Stringa, o oggetto con valori stringa
 * @returns {any} Valore convertito
 */
export default function toLatin1(value) {
    if (typeof value === "string") {
        const text = value.replace(/[^\u0000-\u00FF]|\u00A0/g, (c) => SOSTITUZIONI[c] ?? c);
        const invalid = text.match(/[^\u0000-\u00FF]/u);
        if (invalid) {
            throw new Error(`Il testo contiene un carattere non supportato dal registro: ${invalid[0]}`);
        }
        return text;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toLatin1(v)]));
    }
    return value;
}
