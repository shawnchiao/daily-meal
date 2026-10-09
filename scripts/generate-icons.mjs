// 產生 PWA 圖示：node scripts/generate-icons.mjs
import sharp from "sharp";

const BG = "#e8742c";

// 一碗冒著熱氣的湯；maskable 版本把圖案縮小到安全區域內
function svg({ padding }) {
  const s = 512;
  const inner = s - padding * 2;
  const k = inner / 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${padding ? 0 : 112}" fill="${BG}"/>
  <g transform="translate(${padding} ${padding}) scale(${k})" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="26">
    <path d="M196 96c-18 22 18 38 0 62M256 80c-18 26 18 44 0 76M316 96c-18 22 18 38 0 62"/>
    <path d="M92 236h328c0 92-72 164-164 164S92 328 92 236z" fill="#fff"/>
    <path d="M176 424h160"/>
  </g>
</svg>`;
}

const targets = [
  { file: "public/icons/icon-192.png", size: 192, padding: 0 },
  { file: "public/icons/icon-512.png", size: 512, padding: 0 },
  { file: "public/icons/maskable-512.png", size: 512, padding: 72 },
  { file: "public/icons/apple-touch-icon.png", size: 180, padding: 40 },
  { file: "app/icon.png", size: 64, padding: 0 },
];

for (const t of targets) {
  await sharp(Buffer.from(svg({ padding: t.padding }))).resize(t.size, t.size).png().toFile(t.file);
  console.log("wrote", t.file);
}
