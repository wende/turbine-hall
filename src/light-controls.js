import { circuits, lampDefaults } from './fixtures.js'

const el = (id) => document.getElementById(id)
const looks = {
  default: lampDefaults,
  sodium: { ...lampDefaults, sodium: 1.35, work: 0, signal: 0 },
  neon: {
    ...lampDefaults,
    sodiumColor: '#8055ff',
    workColor: '#19ffd5',
    signalColor: '#ff1675',
    signal: 1.45,
  },
  moon: { ...lampDefaults, sodium: 0, work: 0, signal: 0 },
}

// Named looks and custom mixes both fit in shareable links. Only accept
// three hex colours and dimmer values in the same range as the controls.
function readMix(value) {
  if (Object.hasOwn(looks, value)) return looks[value]
  const parts = value?.split('-')
  if (parts?.length !== circuits.length) return lampDefaults
  const mix = {}
  for (const [i, { key }] of circuits.entries()) {
    if (!/^[0-9a-f]{6}\.[0-9]{1,3}$/i.test(parts[i])) return lampDefaults
    const [hex, percent] = parts[i].split('.')
    if (+percent > 200) return lampDefaults
    mix[key + 'Color'] = '#' + hex.toLowerCase()
    mix[key] = +percent / 100
  }
  return mix
}

export function lightControls(options, closeMixer) {
  const params = new URLSearchParams(location.search)
  options.night = params.has('night')
  Object.assign(options, readMix(params.get('look')))
  const buttons = el('looks').querySelectorAll('button')
  function currentLook() {
    return Object.keys(looks).find((key) =>
      Object.entries(looks[key]).every(([id, value]) => options[id] === value),
    )
  }
  function save() {
    const url = new URL(location.href)
    const look = currentLook()
    if (options.night) url.searchParams.set('night', '')
    else url.searchParams.delete('night')
    if (!options.night || look === 'default') url.searchParams.delete('look')
    else {
      const custom = circuits.map(
        ({ key }) => options[key + 'Color'].slice(1) + '.' + Math.round(options[key] * 100),
      )
      url.searchParams.set('look', look ?? custom.join('-'))
    }
    history.replaceState(history.state, '', url)
  }
  for (const { key, label } of circuits) {
    el('swatches').insertAdjacentHTML('beforeend', `<i id="${key}Dot"></i>`)
    el('dimmers').insertAdjacentHTML(
      'beforeend',
      `
      <div class="circuit">
        <input id="${key}Color" type="color" aria-label="${label} color" title="${label} color" />
        <label for="${key}">${label}</label>
        <output for="${key}" id="${key}Value"></output>
        <input id="${key}" type="range" min="0" max="200" step="1" aria-label="${label} brightness" />
      </div>`,
    )
    el(key + 'Color').oninput = (e) => {
      options[key + 'Color'] = e.target.value
      sync()
    }
    el(key).oninput = (e) => {
      options[key] = +e.target.value / 100
      sync()
    }
    el(key + 'Color').onchange = el(key).onchange = save
  }
  function sync() {
    el('day').setAttribute('aria-pressed', String(!options.night))
    el('night').setAttribute('aria-pressed', String(options.night))
    el('lights').hidden = !options.night
    for (const { key } of circuits) {
      const color = options[key + 'Color']
      const percent = Math.round(options[key] * 100)
      el(key + 'Dot').style.background = color
      el(key + 'Dot').style.opacity = percent ? 1 : 0.35
      el(key + 'Color').value = color
      el(key).value = percent
      el(key).setAttribute('aria-valuetext', percent + '%')
      el(key).style.accentColor = color
      el(key + 'Value').value = percent + '%'
    }
    const look = currentLook()
    for (const btn of buttons) btn.setAttribute('aria-pressed', String(btn.dataset.look === look))
  }
  function refresh() {
    sync()
    save()
  }
  function setNight(night) {
    if (!night) closeMixer()
    options.night = night
    refresh()
  }
  for (const btn of buttons)
    btn.onclick = () => {
      Object.assign(options, looks[btn.dataset.look])
      refresh()
    }
  el('day').onclick = () => setNight(false)
  el('night').onclick = () => setNight(true)
  sync()
  return { setNight, refresh }
}
