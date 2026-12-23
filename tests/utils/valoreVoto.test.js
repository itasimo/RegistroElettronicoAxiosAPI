import valoreVoto from "@/utils/valoreVoto.js";

test.each([
    ["7", 7], ["6,5", 6.5], ["6.5", 6.5], ["8+", 8.25], ["7-", 6.75], [" 9 ", 9], ["10", 10], ["6,5+", 6.75],
])("%s dal testo", (voto, atteso) => expect(valoreVoto(voto)).toBe(atteso));

test.each(["+", "-", "", "NC", "Buono", "6/7", null, undefined])("%s non è numerico", (voto) =>
    expect(valoreVoto(voto)).toBeNull());

test("il valore di Axios ha la precedenza, tranne 0 (non fa media)", () => {
    expect(valoreVoto("6½", "6,5")).toBe(6.5);
    expect(valoreVoto("8", "0")).toBe(8);
    expect(valoreVoto("+", "0")).toBeNull();
});
