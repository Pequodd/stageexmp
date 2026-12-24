import { setupCatalog } from './catalog.js'

const one = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]

const sections = [
  {
    title: 'Новостройки',
    type: 'new',
    copy: 'Найдите квартиру в новом доме. Выбирайте планировку и этаж, сравнивайте площадь комнат.',
  },
  {
    title: 'Вторичка',
    type: 'flat',
    copy: 'Посмотрите квартиры в знакомых районах города. На показе можно оценить ремонт, двор и вид из окна.',
  },
  {
    title: 'Дома',
    type: 'house',
    copy: 'Для тех, кому важен собственный двор. Подберите дом с террасой, садом или местом для мастерской.',
  },
]

function number(value) {
  return String(value).padStart(2, '0')
}

const time = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Yekaterinburg',
})
function updateTime() {
  one('#time').textContent = time.format(new Date())
}
updateTime()
setInterval(updateTime, 15000)

for (const el of all('[data-roll]')) {
  const text = [...el.textContent]
    .map((char, i) => `<i style="--i:${i}">${char === ' ' ? '&nbsp;' : char}</i>`)
    .join('')
  const box = document.createElement('span')
  box.className = 'roll'
  el.closest('a,button').setAttribute('aria-label', el.textContent)
  box.setAttribute('aria-hidden', 'true')
  box.innerHTML = `<span class="roll-inner">${text}</span><span aria-hidden="true" class="roll-copy">${text}</span>`
  el.replaceChildren(box)
}

function modalEvents(dialog) {
  dialog.addEventListener('click', (event) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    if (
      event.clientX < left ||
      event.clientX > right ||
      event.clientY < top ||
      event.clientY > bottom ||
      event.target.closest('[data-close],a[href^="#"]')
    )
      dialog.close()
  })
}
all('dialog').forEach(modalEvents)
one('.menu-button').onclick = () => one('#menu-dialog').showModal()
one('[data-contact]').onclick = () => one('#contacts').showModal()

// Keep normal vertical panning and pinch zoom on the galleries.
function swipe(element, change) {
  let start
  element.addEventListener(
    'touchstart',
    (event) => {
      start = event.touches.length === 1 ? event.touches[0] : null
    },
    { passive: true },
  )
  element.addEventListener(
    'touchend',
    (event) => {
      if (!start) return
      const end = event.changedTouches[0]
      const dx = end.clientX - start.clientX
      if (Math.abs(dx) > Math.max(45, Math.abs(end.clientY - start.clientY) * 1.35)) change(dx < 0 ? 1 : -1)
      start = null
    },
    { passive: true },
  )
}

const catalog = setupCatalog(swipe)
const models = all('.model')
const photos = all('.feature img')
const feature = one('.feature')
const story = one('.story')
let active = 0

function select(index) {
  active = (index + models.length) % models.length
  const item = sections[active]
  models.forEach((model, i) => {
    model.classList.toggle('active', active === i)
    photos[i].classList.toggle('visible', active === i)
    photos[i].setAttribute('aria-hidden', active !== i)
  })
  one('#slide-num').textContent = one('#chapter').textContent = number(active + 1)
  one('#story-title').textContent = item.title
  one('#story-copy').textContent = item.copy
  feature.setAttribute('aria-label', `Перейти в каталог — ${item.title}`)
}

function moveSlide(step) {
  select(active + step)
}
models.forEach((model, index) => {
  model.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') select(index)
  })
  model.addEventListener('focus', () => select(index))
})
for (const button of all('.picture [data-step]')) button.onclick = () => moveSlide(Number(button.dataset.step))
swipe(one('.picture'), moveSlide)
one('.showcase').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') moveSlide(1)
  if (e.key === 'ArrowLeft') moveSlide(-1)
})
feature.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return
  const box = feature.getBoundingClientRect()
  const clamp = (v, max) => Math.max(32, Math.min(v, max - 32))
  feature.style.setProperty('--mx', clamp(event.clientX - box.left, box.width) + 'px')
  feature.style.setProperty('--my', clamp(event.clientY - box.top, box.height) + 'px')
})
select(0)

for (const link of all('a[href="#catalog"]')) {
  link.addEventListener('click', () => {
    const type = link.matches('.feature, #story-link') ? sections[active].type : link.dataset.type
    catalog.show(link.hasAttribute('data-saved') ? 'saved' : 'buy', type)
  })
}

const stage = one('.stage')
const intro = one('.intro')
const lead = one('.lead')
const chooser = one('.chooser')
const motion = matchMedia('(min-width:901px) and (min-height:630px) and (prefers-reduced-motion:no-preference)')
const progress = (value) => Math.min(1, Math.max(0, value))
function smooth(x) {
  const v = progress(x)
  return v * v * (3 - 2 * v)
}
let queued = false
let travel = 0
let previous = -1
function paint() {
  queued = false
  const t = travel ? progress(scrollY / travel) : 0
  if (previous === t) return
  previous = t
  if (t > 0) stage.classList.add('settled')
  const p = smooth(t / 0.93)
  const tint = smooth((t - 0.15) / 0.53)
  stage.style.setProperty('--p', p.toFixed(4))
  stage.style.setProperty('--tint', tint.toFixed(4))
  stage.style.setProperty('--fade', (1 - smooth((t - 0.065) / 0.27)).toFixed(4))
  stage.style.setProperty('--reveal', smooth((t - 0.36) / 0.33).toFixed(4))
  stage.classList.toggle('inverted', tint >= 0.51)
  lead.inert = chooser.inert = t >= 0.33
  story.inert = t < 0.49
}
function updateSize() {
  travel = motion.matches ? intro.offsetHeight - stage.offsetHeight : 0
  previous = -1
  paint()
}
window.addEventListener(
  'scroll',
  () => {
    if (!queued && travel > 0) {
      requestAnimationFrame(paint)
      queued = true
    }
  },
  { passive: true },
)
window.addEventListener('resize', updateSize)
motion.addEventListener('change', updateSize)
updateSize()
setTimeout(() => stage.classList.add('settled'), 1550)
