import { nomeTipoPermesso } from "./parsePermessi.js";

// La scuola attiva o disattiva le funzioni con un carattere per ognuna in `studente.security`
const flag = (studente, posizione) => String(studente?.security ?? "").charAt(posizione);

/**
 * Motivi con cui lo studente può giustificare
 * @param {Object} studente - Studente restituito da parseStudente
 * @param {Object} strutturali - Risposta di GET_STRUCTURAL
 * @returns {Array} [{ testo, valore }]; vuoto se la scuola non chiede il motivo
 */
export function opzioniMotivi(studente, strutturali) {
    if (studente?.flagGiustifica === false) {
        throw new Error("Questo account non è autorizzato a giustificare.");
    }
    if (flag(studente, 33) === "0") return [];

    const motivi = (strutturali?.motiviAssenza ?? []).map((motivo) => ({
        testo: motivo.desc.replace(/\u0096/g, "–").replace(/\s+/g, " ").trim(), // \u0096: trattino di Windows
        valore: String(motivo.id),
    }));
    const facoltativo = flag(studente, 33) === "2";
    return facoltativo ? [{ testo: "Non specificato", valore: "" }, ...motivi] : motivi;
}

/**
 * Tipi di permesso che lo studente può richiedere
 * @param {Object} studente - Studente restituito da parseStudente
 * @param {Object} [strutturali] - Risposta di GET_STRUCTURAL
 * @returns {Array} [{ testo, valore }]; vuoto se la scuola non accetta richieste
 */
export function opzioniPermessi(studente, strutturali) {
    if (flag(studente, 14) === "1" || flag(studente, 29) === "0") return [];
    return ["E", "U", "A"].map((lettera) => ({
        testo: nomeTipoPermesso(lettera, strutturali),
        valore: lettera,
    }));
}
