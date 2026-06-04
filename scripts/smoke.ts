import { findToxicMatch, normalizeForToxic } from "../src/utils/normalize.js";
import { containsLink, containsUsername } from "../src/utils/filters.js";
import { hashText } from "../src/utils/hash.js";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) {
    pass++;
    console.log(`  ✅ ${name}`);
  } else {
    fail++;
    console.log(`  ❌ ${name}`);
  }
}

console.log("Toxic filter (tahan bypass):");
const toxic = [normalizeForToxic("anjing")];
check("deteksi langsung", findToxicMatch("dasar anjing", toxic) !== null);
check("leetspeak 4nj1ng", findToxicMatch("4nj1ng lah", toxic) !== null);
check("spasi sisip a n j i n g", findToxicMatch("a n j i n g", toxic) !== null);
check("huruf berulang anjiiing", findToxicMatch("anjiiing", toxic) !== null);
check("kata bersih lolos", findToxicMatch("halo apa kabar", toxic) === null);

console.log("Filter link:");
check("https url", containsLink("cek https://contoh.com ya"));
check("t.me link", containsLink("join t.me/channel"));
check("domain polos", containsLink("buka contoh.com sekarang"));
check("teks biasa lolos", !containsLink("aku suka kamu titik"));

console.log("Filter @username:");
check("mention @username", containsUsername("dm @adminkeren dong"));
check("email bukan mention", !containsUsername("email a@bc"));

console.log("Hash duplikat:");
check("normalisasi sama -> hash sama", hashText("Halo Dunia") === hashText("halo   dunia"));
check("beda teks -> hash beda", hashText("halo") !== hashText("hai"));

console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
process.exit(fail === 0 ? 0 : 1);
