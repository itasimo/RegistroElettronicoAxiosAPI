/**
 * Parsea i periodi dell'anno scolastico
 * @param {Object} rawData - Risposta di GET_STRUCTURAL
 * @returns {Array} Periodi di tutti i plessi della scuola
 */
export default function parsePeriodi(rawData) {
    return (rawData?.frazioniTemporali ?? []).flatMap((plesso) =>
        (plesso.frazioni ?? []).map((frazione) => ({
            id: frazione.idFrazione,
            idPlesso: plesso.idPlesso,
            quadrimestre: frazione.descFrazione,
            inizio: frazione.dataInizio,
            fine: frazione.dataFine,
        })),
    );
}
