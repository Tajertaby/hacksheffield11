import { describe, expect, it } from "vitest";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { detectLanguage, languageFor, LANGUAGES } from "./language";

describe("detecting a lecture's language", () => {
  it.each([
    ["en", "A hash function turns the key into an index in the array of buckets, and that is why lookups are fast."],
    ["es", "La función hash convierte la clave en un índice del array, y por eso las búsquedas son rápidas."],
    [
      "fr",
      "La fonction de hachage transforme la clé en un indice dans le tableau, et c'est pour cela que la recherche est rapide.",
    ],
    [
      "de",
      "Die Hashfunktion wandelt den Schlüssel in einen Index um, und das ist der Grund, warum die Suche schnell ist.",
    ],
    ["it", "La funzione hash trasforma la chiave in un indice dell'array, ed è per questo che la ricerca è veloce."],
    ["pt", "A função hash transforma a chave em um índice do array, e é por isso que a busca é rápida para os dados."],
    ["tr", "Hash fonksiyonu anahtarı bir dizinin indeksine dönüştürür ve bu yüzden arama çok hızlıdır."],
    [
      "pl",
      "Funkcja skrótu zamienia klucz na indeks w tablicy, i dlatego wyszukiwanie jest szybkie dla każdego klucza.",
    ],
    ["el", "Η συνάρτηση κατακερματισμού μετατρέπει το κλειδί σε δείκτη του πίνακα."],
    ["ar", "دالة التجزئة تحول المفتاح إلى فهرس في المصفوفة ولهذا البحث سريع."],
    ["zh", "哈希函数把键转换成数组的索引，所以查找很快。"],
    ["hi", "हैश फ़ंक्शन कुंजी को सरणी के सूचकांक में बदलता है, इसलिए खोज तेज़ है।"],
  ])("recognises %s", (code, text) => {
    expect(detectLanguage(text)).toBe(code);
  });

  it("treats the English demo lecture as English, and empty text as English", () => {
    const text = [demoPack.title, ...demoPack.concepts.flatMap((c) => [c.name, c.summary, ...c.keyFacts])].join(" ");
    expect(detectLanguage(text)).toBe("en");
    expect(detectLanguage("   ")).toBe("en");
  });

  it("offers 12 languages and falls back to English", () => {
    expect(LANGUAGES).toHaveLength(12);
    expect(languageFor("xx").code).toBe("en");
    expect(languageFor("ar").rtl).toBe(true);
  });
});
