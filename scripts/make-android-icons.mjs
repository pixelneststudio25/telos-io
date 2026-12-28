// Draws the Android launcher icons and splash from the app's own icon. Run once after the icon changes.
import sharp from 'sharp'
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
const res = 'android/app/src/main/res'
const bg = '#0B1220'
const square = 'public/icons/icon-512.png'
const maskable = 'public/icons/maskable-512.png'
for (const [d, s] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  const dir = `${res}/mipmap-${d}`
  await sharp(square).resize(s, s).toFile(`${dir}/ic_launcher.png`)
  await sharp(square).resize(s, s).toFile(`${dir}/ic_launcher_round.png`)
  const full = Math.round(s * 2.25)
  await sharp(maskable).resize(full, full).toFile(`${dir}/ic_launcher_foreground.png`)
}
const { data } = await sharp(maskable).extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true })
const hex = '#' + [...data.subarray(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('')
writeFileSync(`${res}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${hex}</color>\n</resources>\n`)
for (const dir of readdirSync(res).filter((n) => n.startsWith('drawable'))) {
  for (const f of readdirSync(`${res}/${dir}`).filter((n) => n === 'splash.png')) {
    const file = `${res}/${dir}/${f}`
    const { width, height } = await sharp(file).metadata()
    const mark = Math.round(Math.min(width, height) * 0.3)
    const png = await sharp({ create: { width, height, channels: 4, background: bg } })
      .composite([{ input: await sharp(square).resize(mark, mark).png().toBuffer() }]).png().toBuffer()
    writeFileSync(file, png)
  }
}
rmSync(`${res}/drawable-v24/ic_launcher_foreground.xml`, { force: true })
