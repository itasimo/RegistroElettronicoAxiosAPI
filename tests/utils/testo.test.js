import toLatin1 from "@/utils/toLatin1.js";
import toTitleCase from "@/utils/toTitleCase.js";

describe("toLatin1", () => {
    test("sostituisce i caratteri tipografici e lascia gli accenti", () => {
        expect(toLatin1("“Così” l’ora – 5 €…")).toBe("\"Così\" l'ora - 5 euro...");
        expect(toLatin1("a\u00A0b")).toBe("a b");
    });
    test("converte i testi dentro un oggetto e lascia il resto", () => {
        expect(toLatin1({ a: "’", b: { c: "—" }, n: 1, z: null })).toEqual({ a: "'", b: { c: "-" }, n: 1, z: null });
    });
    test("rifiuta quello che il registro non può scrivere", () => {
        expect(() => toLatin1("ok 👍")).toThrow("👍");
    });
});

describe("toTitleCase", () => {
    test.each([
        ["MARIO ROSSI", "Mario Rossi"], ["nicolò", "Nicolò"], ["D'ANGELO", "D'angelo"], ["", ""],
        ["ÈLIA", "Èlia"], // iniziale accentata
    ])("%s", (testo, atteso) => expect(toTitleCase(testo)).toBe(atteso));
});
