const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const server = require('./local.cjs')
const url = 'http://127.0.0.1:24123/stageexmp/'

async function check(browser, width, offers) {
  const mobile = width === 390
  const page = await browser.newPage({
    viewport: { width, height: mobile ? 844 : 820 },
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'ru-RU',
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(4500)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  const find = (s) => page.locator(s)
  const click = (s) => find(s).first().click()
  const visible = (s) => find(s).first().waitFor({ state: 'visible' })
  const hidden = (s) => find(s).first().waitFor({ state: 'hidden' })
  const cards = find('#cards .card')
  const waitCount = (n) =>
    page.waitForFunction((expected) => document.querySelectorAll('#cards .card').length === expected, n)
  const countSaved = (n) =>
    page.waitForFunction(
      (expected) =>
        [...document.querySelectorAll('.saved-count')].every((e) => Number(e.textContent) === expected),
      n,
    )
  const ids = () => cards.locator('button[data-open]').evaluateAll((els) => els.map((el) => el.dataset.open))
  const expected = async (list) => {
    await waitCount(list.length)
    assert.deepEqual(
      await ids(),
      list.map((o) => o.id),
    )
  }
  const select = (name, value) => find('#filter [name=' + name + ']').selectOption(value)
  const fill = (name, value) => find('#filter [name=' + name + ']').fill(value)
  const deal = async (kind) => {
    await click('[data-deal=' + kind + ']')
    await visible('[data-deal=' + kind + '][aria-pressed=true]')
  }
  const home = async () => {
    await click('footer a[href="#home"]:not(.brand)')
    await page.waitForFunction(() => scrollY < 4)
  }
  const navigate = async (id) => {
    if (mobile) {
      await click('.menu-button')
      await visible('#menu-dialog[open]')
    }
    await click((mobile ? '#menu-dialog' : 'header') + ' nav a[href="#' + id + '"]:not([data-saved])')
    await hidden('#menu-dialog')
    await page.waitForFunction((name) => {
      const box = document.getElementById(name).getBoundingClientRect()
      return box.top < innerHeight && box.bottom > 0
    }, id)
  }
  const sales = offers.filter((o) => !o.rent)
  const rentals = offers.filter((o) => o.rent)
  let step = 'load'
  try {
    await page.goto(url)
    await expected(sales.slice(0, 4))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
    await countSaved(0)

    step = 'contacts'
    await click('header [data-contact]')
    await visible('#contacts[open]')
    assert.equal(await find('#contacts .phone').getAttribute('href'), 'tel:+73512501750')
    assert.equal(await find('#contacts .button').getAttribute('href'), 'https://chel.etagi.com/contacts/')
    await click('#contacts [data-close]')
    await hidden('#contacts')

    step = 'navigation and paging'
    await navigate('catalog')
    for (let i = 0; i < 4 && (await cards.count()) < sales.length; i++) {
      const before = await cards.count()
      await click('#more')
      await page.waitForFunction((n) => document.querySelectorAll('#cards .card').length > n, before)
    }
    await expected(sales)
    await hidden('#more')
    step = 'sort'
    for (const [value, compare] of [
      ['asc', (a, b) => a.price - b.price],
      ['desc', (a, b) => b.price - a.price],
      ['area', (a, b) => b.area - a.area],
    ]) {
      await find('#sort').selectOption(value)
      const sorted = [...sales].sort(compare)
      await page.waitForFunction(
        (id) => document.querySelector('#cards button[data-open]')?.dataset.open === id,
        sorted[0].id,
      )
      assert.deepEqual(
        (await ids()).slice(0, 4),
        sorted.slice(0, 4).map((o) => o.id),
      )
    }
    await find('#sort').selectOption('')

    step = 'filters'
    await select('type', 'house')
    await expected(sales.filter((o) => o.type === 'house'))
    await select('rooms', '4')
    await expected(sales.filter((o) => o.type === 'house' && o.rooms >= 4))
    await fill('price', '17000000')
    await expected(sales.filter((o) => o.type === 'house' && o.rooms >= 4 && o.price <= 17000000))
    await fill('place', 'неттакойулицы')
    await waitCount(0)
    await hidden('#more')
    await click('#filter .reset')
    await expected(sales.slice(0, 4))
    await fill('place', 'центральный')
    await expected(sales.filter((o) => o.district === 'Центральный').slice(0, 4))
    await fill('place', 'Труда')
    await expected(sales.filter((o) => o.address.includes('Труда')))
    await fill('place', '')
    await select('rooms', '0')
    await expected(sales.filter((o) => !o.rooms))
    await click('#filter .reset')
    await deal('rent')
    await expected(rentals)
    await fill('price', '35000')
    await expected(rentals.filter((o) => o.price <= 35000))
    await click('#filter .reset')
    await deal('buy')
    await expected(sales.slice(0, 4))

    step = 'details and gallery'
    await click('#cards button[data-open]')
    await visible('#detail[open] h2')
    assert.ok((await find('#detail h2').first().innerText()).trim())
    assert.ok((await find('#detail').innerText()).includes(sales[0].address))
    const detailImage = (index) =>
      page.waitForFunction(
        (name) =>
          [...document.querySelectorAll('#detail img')].some(
            (img) =>
              img.src.endsWith('/' + name + '.webp') &&
              img.naturalWidth &&
              img.getClientRects().length &&
              getComputedStyle(img).opacity !== '0',
          ),
        sales[0].images[index],
      )
    await detailImage(0)
    await click('#detail [data-step="1"]')
    await detailImage(1)
    await click('#detail [data-step="-1"]')
    await detailImage(0)
    await click('#detail [data-save]')
    await countSaved(1)
    await page.keyboard.press('Escape')
    await hidden('#detail')
    await click('#cards button[data-open]')
    await click('#detail [data-close]')
    await hidden('#detail')

    step = 'saved offers'
    await page.reload()
    await countSaved(1)
    await deal('saved')
    await expected([sales[0]])
    await click('#cards [data-save]')
    await countSaved(0)
    await waitCount(0)
    await deal('buy')
    await waitCount(4)
    await click('#cards [data-save]')
    await countSaved(1)
    await home()
    await click('.chooser [data-saved]')
    await expected([sales[0]])

    step = 'category links'
    await home()
    await click('.model[data-type=house]')
    await expected(sales.filter((o) => o.type === 'house'))
    step = 'services'
    await home()
    await navigate('services')
    await click('#services details:nth-child(2) summary')
    await visible('#services details[open] a[href*="ipoteka/calculator"]')
    await home()
    await navigate('about')
    await visible('#about a[href="tel:+73512501750"]')
    await home()
    assert.deepEqual(errors, [])
    console.log(width + 'px OK')
  } catch (e) {
    console.error({ width, step, errors, ids: await ids(), url: page.url() }, e)
    process.exitCode = 1
  } finally {
    await page.close()
  }
}

;(async () => {
  const { offers } = await import('../docs/offers.js')
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    for (const width of [1280, 390]) await check(browser, width, offers)
  } finally {
    await browser.close()
  }
})()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => server.close())
