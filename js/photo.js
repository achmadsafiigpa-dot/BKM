// Foto DAR: diperkecil di browser (resolusi & kualitas diturunkan) agar muat di Firestore tanpa Firebase Storage / paket Blaze.
import { PHOTO } from "./config.js";

const loadImg = (file) => new Promise((res, rej) => {
  const url = URL.createObjectURL(file), im = new Image();
  im.onload = () => { URL.revokeObjectURL(url); res(im); };
  im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("File bukan gambar yang bisa dibaca (gunakan JPG/PNG)")); };
  im.src = url;
});

/** File gambar -> data URL JPEG (sisi terpanjang <= PHOTO.maxSide, ukuran <= PHOTO.maxChars karakter). */
export async function compressImage(file) {
  if (!/^image\//.test(file.type || "")) throw new Error("Pilih file gambar");
  const im = await loadImg(file);
  let side = Math.min(1, PHOTO.maxSide / Math.max(im.naturalWidth, im.naturalHeight));
  for (let t = 0; t < 4; t++) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.naturalWidth * side)); c.height = Math.max(1, Math.round(im.naturalHeight * side));
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    for (let q = 0.6; q >= 0.34; q -= 0.1) { const url = c.toDataURL("image/jpeg", q); if (url.length <= PHOTO.maxChars) return url; }
    side *= 0.8;
  }
  throw new Error("Foto terlalu besar setelah dikecilkan");
}
