/** "6,5" => 6.5; null se il testo non è un numero */
function numero(testo) {
    const pulito = String(testo ?? "").trim().replace(",", ".");
    return /^\d+(\.\d+)?$/.test(pulito) ? Number(pulito) : null;
}

/**
 * Valore numerico di un voto. Axios lo manda solo dall'API mobile, dove usa 0
 * per i voti che non fanno media: in quel caso si ricava dal testo.
 * @param {String} voto - Testo del voto ("7", "6,5", "8+", "+")
 * @param {String} [votoValore] - Valore numerico di Axios
 * @returns {Number|null} Valore, o null se il voto non è numerico
 */
export default function valoreVoto(voto, votoValore) {
    const valore = numero(votoValore);
    if (valore) return valore;

    const [, base, segno] = /^(.*?)([+-]?)$/.exec(String(voto ?? "").trim()) ?? [];
    const intero = numero(base);
    if (intero === null) return null;
    return intero + (segno === "+" ? 0.25 : segno === "-" ? -0.25 : 0); // come fa Axios
}
