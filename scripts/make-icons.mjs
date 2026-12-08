// Generates every app icon from the one logo vector (Newsreader T, display optical size, weight 500, plus the gold goal line).
import sharp from 'sharp'
import { writeFileSync } from 'node:fs'

const T = `M603.7991333007812 1397.9998779296875H870.2028198242188V75.60028076171875L1044.0025024414062 30.80010986328125V0H429.99945068359375V30.80010986328125L603.7991333007812 75.60028076171875ZM1312.401611328125 1361.99951171875H161.600341796875L279.0006103515625 1384.7997436523438L69.19989013671875 972.5990600585938L38.59979248046875 979.5990600585938L102.599853515625 1504.8001098632812H120.9998779296875L287.2010498046875 1410.7998046875L185.600341796875 1430H1288.401611328125L1186.8009033203125 1410.7998046875L1353.0020751953125 1504.8001098632812H1371.402099609375L1435.4021606445312 979.5990600585938L1404.8020629882812 972.5990600585938L1195.0013427734375 1384.7997436523438Z`
// Content bounds: x 38.6..1435.4, y 0..1716 (T plus goal line, flush with the T's width)
const mark = (color) => `<g transform="translate(-38.6 0)"><path fill="${color}" transform="translate(0 1504.8) scale(1 -1)" d="${T}"/><rect x="38.6" y="1640" width="1396.8" height="76" rx="38" fill="url(#g)"/></g>`
const grad = '<defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#E8C25A"/><stop offset="1" stop-color="#C99A22"/></linearGradient></defs>'
const W = 1396.8, H = 1716

/** size px canvas, markHeight px tall mark centered, radius px corner, background color */
const icon = (size, markH, radius, bg, fg) => {
  const s = markH / H, w = W * s, x = (size - w) / 2, y = (size - markH) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${grad}<rect width="${size}" height="${size}" rx="${radius}" fill="${bg}"/><g transform="translate(${x} ${y}) scale(${s})">${mark(fg)}</g></svg>`
}
/** Android's notification badge uses only the shape (alpha), so it is plain white on transparent. */
const badge = (size, markH) => {
  const s = markH / H, w = W * s, x = (size - w) / 2, y = (size - markH) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><g transform="translate(${x} ${y}) scale(${s})"><g transform="translate(-38.6 0)"><path fill="#fff" transform="translate(0 1504.8) scale(1 -1)" d="${T}"/><rect x="38.6" y="1640" width="1396.8" height="76" rx="38" fill="#fff"/></g></g></svg>`
}
const INK = '#0C1424', CREAM = '#EDEAE0'
const out = [
  ['public/icons/icon-192.png', icon(192, 124, 42, INK, CREAM)],
  ['public/icons/icon-512.png', icon(512, 330, 112, INK, CREAM)],
  ['public/icons/maskable-512.png', icon(512, 300, 0, INK, CREAM)], // mark inside the 80% safe circle
  ['public/icons/apple-touch-icon.png', icon(180, 112, 0, INK, CREAM)],
  ['public/icons/icon-light-512.png', icon(512, 330, 112, '#FAFBFD', '#0F1B33')],
  ['public/icons/badge-96.png', badge(96, 72)],
]
for (const [path, svg] of out) await sharp(Buffer.from(svg)).png().toFile(path)
writeFileSync('public/favicon.svg', icon(64, 40, 14, INK, CREAM))
writeFileSync('public/logo-mark.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${grad}<g color="#0F1B33">${mark('currentColor')}</g></svg>`)
console.log('icons written')
