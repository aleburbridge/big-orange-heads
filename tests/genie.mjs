// SVG image elements don't support decode() in every browser.
export async function checkEgg(face) {
  await face.locator('image[href$="/egg.webp"]').evaluate(async (egg) => {
    const image = new Image()
    image.src = new URL(egg.href.baseVal, document.baseURI).href
    await image.decode()
  })
}
