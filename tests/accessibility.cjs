const server = require('./local.cjs')
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const url = 'http://127.0.0.1:24123/stageexmp/'
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    for (const width of [1280, 390]) {
      const p = await browser.newPage({
        viewport: { width, height: 800 },
        isMobile: width === 390,
        hasTouch: width === 390,
        reducedMotion: 'reduce',
      })
      p.setDefaultTimeout(4500)
      p.on('pageerror', (err) => console.error(err.message))
      await p.goto(url, { waitUntil: 'load' })
      await p.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
      async function audit(state) {
        const warnings = await p.evaluate(async () =>
          (await axe.run(document)).violations.map((v) => [
            v.id,
            v.nodes.length,
            v.nodes[0].target,
            v.nodes[0].failureSummary,
          ]),
        )
        assert.deepEqual(warnings, [], width + ' ' + state + ' ' + JSON.stringify(warnings))
      }
      await audit('home')
      await p.locator('[name="area"]').fill('100')
      assert.equal(await p.locator('.card').count(), 3)
      await p.click('.reset')
      await p.click('.card button[data-open]')
      await audit('object')
      assert.ok(p.url().endsWith('#object/koroleva'))
      await p.goBack()
      await p.locator('#detail').waitFor({ state: 'hidden' })
      await p.goForward()
      await p.locator('#detail').waitFor({ state: 'visible' })
      await p.keyboard.press('Escape')
      await p.waitForFunction(() => !location.hash.includes('object'))
      await p.goto(url + '#object/sogra')
      await p.locator('#detail').waitFor({ state: 'visible' })
      assert.ok((await p.innerText('#detail')).includes('Согра'))
      await p.keyboard.press('Escape')
      await p.waitForURL(url + '#catalog')
      await p.goto(url + '#home')
      if (width === 390) {
        const c = await p.context().newCDPSession(p)
        const pos = await p.locator('.picture').boundingBox()
        async function swipe(x, y) {
          for (let i = 0; i <= 6; i++)
            await c.send('Input.dispatchTouchEvent', {
              type: i === 0 ? 'touchStart' : 'touchMove',
              touchPoints: [{ x: x - 22 * i, y }],
            })
          await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        }
        await swipe(260, pos.y + 80)
        await p.waitForTimeout(200)
        assert.equal(await p.textContent('#slide-num'), '02')
        await p.click('.menu-button')
        await audit('menu')
      }
      console.log('PASS area, history, link, touch', width)
      await p.close()
    }
  } finally {
    await browser.close()
    server.close()
  }
})()
