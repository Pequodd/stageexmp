import { offers } from './offers.js'

const select = (selector) => document.querySelector(selector)
const many = (selector) => [...document.querySelectorAll(selector)]
const icon = (name, style = '') => `<svg aria-hidden="true" class="${style}"><use href="#${name}"/></svg>`
const money = (amount) => new Intl.NumberFormat('ru-RU').format(amount)
const price = (item) => money(item.price) + (item.rent ? ' ₽/мес.' : ' ₽')
const area = (item) => item.area.toLocaleString('ru-RU') + ' м²'
const title = (item) =>
  item.type === 'house' ? 'Дом' : item.rooms ? `${item.rooms}-комнатная квартира` : 'Студия'
const find = (id) => offers.find((item) => item.id === id)
const normalize = (text) =>
  text.toLowerCase().replace(/ё/g, 'е').replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim()
const source = (deal, type) =>
  'https://chel.etagi.com/' +
  (deal === 'rent'
    ? 'realty_rent/'
    : { new: 'zastr/', flat: 'realty/', house: 'realty_out/' }[type] || 'realty/')
const types = { new: 'Новостройка', flat: 'Вторичка', house: 'Дом' }
const storageKey = 'stageexmp.saved.v1'
const plural = new Intl.PluralRules('ru')
const nouns = { one: 'объект', few: 'объекта', many: 'объектов' }

function loadSaved() {
  try {
    return new Set(JSON.parse(localStorage.getItem(storageKey) || '[]').filter(find))
  } catch {
    return new Set()
  }
}

export function setupCatalog(swipe) {
  const form = select('#filter')
  const { type, rooms, price: budget, place, area: minArea } = form.elements
  const sort = select('#sort')
  const results = select('#cards')
  const more = select('#more')
  const dialog = select('#detail')
  const saved = loadSaved()
  let deal = 'buy'
  let limit = 4
  let current
  let photo = 0

  function savedLabel(item) {
    return (saved.has(item.id) ? 'Удалить из избранного' : 'Добавить в избранное') + ' — ' + item.address
  }
  function saveButton(item) {
    return `<button data-save="${item.id}" class="icon-button" aria-label="${savedLabel(item)}"
       aria-pressed="${saved.has(item.id)}">${icon('heart')}</button>`
  }
  function updateCounts() {
    for (const count of many('.saved-count')) count.textContent = saved.size
  }
  function save(id) {
    if (saved.has(id)) saved.delete(id)
    else saved.add(id)
    try {
      localStorage.setItem(storageKey, JSON.stringify([...saved]))
    } catch {
      /* Keep session state when storage is blocked. */
    }
    updateCounts()
    for (const el of many(`[data-save="${id}"]`)) {
      el.setAttribute('aria-pressed', saved.has(id))
      el.setAttribute('aria-label', savedLabel(find(id)))
    }
    if (deal === 'saved') {
      const focused = !dialog.open
      render()
      if (focused) select('[data-deal="saved"]').focus({ preventScroll: true })
    }
  }

  function card(item) {
    return `<article class="card">
      <button data-open="${item.id}">
        <span class="card-photo">
          <img loading="lazy" src="images/${item.images[0]}.webp" alt="">
          <span class="card-type">${item.rent ? 'Аренда' : types[item.type]}</span>
        </span>
        <span class="card-text">
          <span class="cost">${price(item)}${icon('up-right')}</span>
          <span>${title(item)} · ${area(item)}</span>
          <span class="address">${item.address}</span>
        </span>
      </button>
      ${saveButton(item)}
    </article>`
  }

  function filtered() {
    const cap = Number(budget.value.replace(/\D/g, ''))
    const terms = normalize(place.value).split(' ')
    const list = offers.filter((item) => {
      if (deal === 'saved' ? !saved.has(item.id) : item.rent !== (deal === 'rent')) return false
      if (type.value && item.type !== type.value) return false
      if (rooms.value && Math.min(item.rooms, 4) !== Number(rooms.value)) return false
      if (budget.value && item.price > cap) return false
      if (minArea.value && item.area < Number(minArea.value)) return false
      const location = normalize(item.address + ' ' + item.district + ' район')
      return terms.every((word) => location.includes(word))
    })
    if (sort.value === 'asc') list.sort((a, b) => a.price - b.price)
    if (sort.value === 'desc') list.sort((a, b) => b.price - a.price)
    if (sort.value === 'area') list.sort((a, b) => b.area - a.area)
    return list
  }

  function render() {
    const list = filtered()
    const count = list.length
    select('#found').textContent = `${count} ${nouns[plural.select(count)]}`
    select('#real').href = source(deal, type.value)
    results.innerHTML = list.slice(0, limit).map(card).join('')
    more.hidden = count <= limit
    if (!count) {
      const emptySaved = deal === 'saved' && !saved.size
      results.innerHTML = `<div class="no-results">
        <h3>${emptySaved ? 'Здесь пока пусто' : 'Подходящих объектов нет'}</h3>
        <p>${emptySaved ? 'Нажмите на сердце рядом с фотографией, чтобы сохранить объект.' : 'Попробуйте другой район или увеличьте бюджет.'}</p>
        <button class="button" data-clear>${emptySaved ? 'Перейти к покупке' : 'Сбросить фильтры'}${icon('arrow')}</button>
      </div>`
    }
  }

  function show(next = 'buy', category = '') {
    deal = next
    type.value = category
    rooms.value = budget.value = minArea.value = place.value = sort.value = ''
    limit = 4
    for (const tab of many('[data-deal]')) {
      tab.setAttribute('aria-pressed', tab.dataset.deal === deal)
    }
    render()
  }

  function displayPhoto(delta) {
    const images = current.images
    photo = (photo + delta + images.length) % images.length
    const img = dialog.querySelector('.detail-gallery img')
    img.src = `images/${images[photo]}.webp`
    img.alt = `${current.address}, фото ${photo + 1} из ${images.length}`
    const position = dialog.querySelector('.position')
    position.textContent = `${photo + 1} / ${images.length}`
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      img.animate(
        [
          { opacity: 0.55, transform: 'scale(1.02)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
        { duration: 420, easing: 'ease-out' },
      )
  }

  function open(item, push = true) {
    current = item
    photo = 0
    if (push) history.pushState({ fromListing: true }, '', '#object/' + item.id)
    const category = item.rent ? 'Аренда' : types[item.type]
    dialog.innerHTML = `
      <div class="detail-gallery">
        <img alt="">
        <div class="slideshow-bar">
          <span class="position" aria-live="polite"></span>
          <div class="arrows">
            <button data-step="-1" aria-label="Предыдущее фото">${icon('arrow', 'back')}</button>
            <button data-step="1" aria-label="Следующее фото">${icon('arrow')}</button>
          </div>
        </div>
      </div>
      <div class="detail-text">
        <div class="sheet-head">${category}
          ${saveButton(item)}
          <button data-close aria-label="Закрыть карточку" autofocus>${icon('close')}</button>
        </div>
        <h2 id="detail-title">${title(item)}, ${area(item)}</h2>
        <p class="detail-address">${item.address}<br>${item.district} район, Челябинск</p>
        <p>${item.description}</p>
        <div class="facts">
          <span>${item.type === 'house' ? item.floor : 'Этаж ' + item.floor}</span>
          <span>${item.rooms ? 'Комнат — ' + item.rooms : 'Студия'}</span>
        </div>
        <strong class="detail-price">${price(item)}</strong>
        <small>Демонстрационный объект. Адрес, фотографии и цена приведены для примера.</small>
        <a class="button primary" href="${source(item.rent ? 'rent' : 'buy', item.type)}" target="_blank" rel="noopener">
          Объявления на «Этажах»${icon('up-right')}
        </a>
      </div>`
    dialog.showModal()
    dialog.scrollTop = 0
    displayPhoto(0)
    swipe(dialog.querySelector('.detail-gallery'), displayPhoto)
  }

  for (const tab of many('[data-deal]')) tab.onclick = () => show(tab.dataset.deal)
  form.addEventListener('reset', (e) => {
    e.preventDefault()
    show(deal)
  })
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    select('.results').scrollIntoView()
  })
  form.addEventListener('input', (e) => {
    if (e.target === budget) {
      const amount = budget.value.replace(/\D/g, '')
      budget.value = amount ? money(Number(amount)) : ''
    }
    if (e.target === minArea) minArea.value = minArea.value.replace(/\D/g, '')
    limit = 4
    render()
  })
  sort.onchange = render
  more.onclick = () => {
    const start = limit
    limit += 4
    render()
    results.querySelectorAll('[data-open]')[start]?.focus({ preventScroll: true })
  }
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.dataset.open) open(find(button.dataset.open))
    if (button.dataset.save) save(button.dataset.save)
    if (button.hasAttribute('data-clear')) show(deal === 'saved' && !saved.size ? 'buy' : deal)
    if (button.dataset.step && dialog.contains(button)) displayPhoto(Number(button.dataset.step))
  })
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') displayPhoto(1)
    if (event.key === 'ArrowLeft') displayPhoto(-1)
  })
  dialog.addEventListener('close', () => {
    if (location.hash === '#object/' + current.id) {
      if (history.state?.fromListing) history.back()
      else history.replaceState(null, '', '#catalog')
    }
    if (deal === 'saved' && !saved.has(current.id)) select('[data-deal="saved"]').focus({ preventScroll: true })
  })

  // A shared URL opens over the matching catalogue. Back returns to the list in place.
  function route() {
    const item = location.hash.startsWith('#object/') && find(location.hash.slice(8))
    if (item) {
      if (!history.state?.fromListing) {
        show(item.rent ? 'rent' : 'buy', item.type)
        select('#catalog').scrollIntoView({ behavior: 'instant' })
      }
      if (!dialog.open || current !== item) open(item, false)
    } else if (dialog.open) {
      dialog.close()
    }
  }
  updateCounts()
  show()
  window.addEventListener('hashchange', route)
  route()
  return { show }
}
