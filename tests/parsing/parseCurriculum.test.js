import parseCurriculum from "@/parsing/parseCurriculum.js";
import parsePeriodi from "@/parsing/parsePeriodi.js";

test("curriculum: anno diviso, crediti numerici", () => {
    const riga = {
        idPlesso: "XXPS000000", descScuola: "Liceo", descCorso: "Scientifico", annoScolastico: "2025/2026",
        classe: 4, sezione: "A", descEsito: "Ammesso", credito: "12",
    };
    const [anno, senza] = parseCurriculum([riga, { ...riga, credito: "" }]);
    expect(anno).toEqual({
        codiceMeccanografico: "XXPS000000", scuola: "Liceo", indirizzo: "Scientifico",
        annoScolastico: ["2025", "2026"], classe: "4", sezione: "A", esito: "Ammesso", crediti: 12,
    });
    expect(senza.crediti).toBe(0);
    expect(parseCurriculum([])).toEqual([]);
});

test("periodi: di tutti i plessi", () => {
    const frazione = { idFrazione: 7, descFrazione: "PRIMO QUADRIMESTRE", dataInizio: "14/09/2026", dataFine: "15/01/2027" };
    expect(parsePeriodi({ frazioniTemporali: [{ idPlesso: "A", frazioni: [frazione] }, { idPlesso: "B" }] })).toEqual([
        { id: 7, idPlesso: "A", quadrimestre: "PRIMO QUADRIMESTRE", inizio: "14/09/2026", fine: "15/01/2027" },
    ]);
});
