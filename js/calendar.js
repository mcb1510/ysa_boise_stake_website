import { showError } from './feedback.js?v=2';
// Display dates are local calendar dates; never parse YYYY-MM-DD as UTC.
const $ = id => document.getElementById(id);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Boise', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
const part = name => today.find(p => p.type === name).value;
const todayKey = `${part('year')}-${part('month')}-${part('day')}`;
let year = +part('year'), month = +part('month') - 1, selected = +part('day'), filter = 'all';
let events = [], wards = [], lastFocus;
const imageCache = new Map();
const imageVersion = Date.now();
function loadEventImage(id) {
  if (!imageCache.has(id)) {
    imageCache.set(id, new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(image.src);
      image.onerror = () => resolve(null);
      image.src = `/api/events/${encodeURIComponent(id)}/image?t=${imageVersion}`;
    }));
  }
  return imageCache.get(id);
}
const key = day => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const dateLabel = date => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${date}T12:00:00`));
const timeLabel = time => { const [h, m] = time.split(':'); return `${+h % 12 || 12}:${m} ${+h < 12 ? 'AM' : 'PM'}`; };
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const wardFor = event => wards.find(w => w.id === event.calendarId);
const onDate = date => events.filter(e => e.date === date && (filter === 'all' || wardFor(e).name === filter)).sort((a,b) => a.startTime.localeCompare(b.startTime));

function render() {
  $('monthTitle').textContent = `${new Intl.DateTimeFormat('en-US', {month:'short'}).format(new Date(year, month, 1))}\u00a0\u00a0${year}`;
  $('dateTitle').textContent = dateLabel(key(selected));
  const grid = $('calendarDays');
  grid.replaceChildren();
  for (let i = 0; i < new Date(year, month, 1).getDay(); i++) grid.insertAdjacentHTML('beforeend', '<div class="day empty"></div>');
  for (let day = 1; day <= new Date(year, month + 1, 0).getDate(); day++) {
    const date = key(day);
    const markers = [...new Set(onDate(date).map(e => e.calendarId))].slice(0,6);
    const button = document.createElement('button');
    button.className = `day ${day === selected ? 'selected' : ''} ${date === todayKey ? 'today' : ''}`;
    button.setAttribute('aria-label', dateLabel(date));
    button.setAttribute('aria-pressed', String(day === selected));
    button.innerHTML = `<span class="number">${day}</span><span class="dots">${markers.map(id => `<i class="dot" style="background:${wards.find(w => w.id === id).color}"></i>`).join('')}</span>`;
    button.onclick = () => { selected = day; render(); };
    grid.append(button);
  }
  const list = onDate(key(selected));
  list.forEach(event => loadEventImage(event.id));
  $('count').textContent = `${list.length} ${list.length === 1 ? 'event' : 'events'}`;
  $('events').replaceChildren();
  if (!list.length) $('events').innerHTML = '<article class="event event-empty"><div class="event-main"><h3>Nothing scheduled yet</h3><div class="meta">Choose another day or calendar.</div></div></article>';
  for (const event of list) {
    const ward = wardFor(event), card = document.createElement('article');
    card.className = 'event'; card.tabIndex = 0; card.setAttribute('role', 'button'); card.style.setProperty('--c', ward.color);
    card.innerHTML = `<div class="time">${timeLabel(event.startTime)}</div><div class="event-main"><h3>${escapeHTML(event.title)}</h3><div class="event-range">${timeLabel(event.startTime)} – ${timeLabel(event.endTime)}</div><div class="meta"><span class="pill">${escapeHTML(ward.name)}</span><span>${escapeHTML(event.place)}</span></div></div><span class="chevron">›</span>`;
    card.onclick = () => openModal(event);
    card.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openModal(event); } };
    $('events').append(card);
  }
}

let imageRequest = 0;
function openModal(event) {
  lastFocus = document.activeElement;
  const ward = wardFor(event);
  for (const [id, value] of Object.entries({modalTitle:event.title, detailEvent:event.title, detailDate:dateLabel(event.date), detailTime:`${timeLabel(event.startTime)} – ${timeLabel(event.endTime)}`, detailPlace:event.place, detailDescription:event.description.replace(/<br\s*\/?\s*>/gi, '\n')})) $(id).textContent = value;
  $('modalWard').style.setProperty('--event-color', ward.color);
  $('modalWard').querySelector('span').textContent = ward.name;
  const image = $('eventImage');
  const request = ++imageRequest;
  image.hidden = true;
  $('eventDetails').hidden = true;
  image.alt = `Image for ${event.title}`;
  loadEventImage(event.id).then(imageUrl => {
    if (request !== imageRequest) return;
    if (imageUrl) { image.src = imageUrl; image.hidden = false; }
    $('eventDetails').hidden = false;
  });
  $('eventModal').querySelector('.modal').scrollTop = 0;
  $('eventModal').classList.add('open'); $('eventModal').setAttribute('aria-hidden','false');
  document.body.style.overflow = 'hidden'; $('closeModal').focus();
}
function closeModal() {
  imageRequest++;
  $('eventModal').classList.remove('open'); $('eventModal').setAttribute('aria-hidden','true');
  document.body.style.overflow = ''; lastFocus?.focus();
}
$('closeModal').onclick = closeModal;
$('eventModal').onclick = e => { if(e.target === $('eventModal')) closeModal(); };
document.addEventListener('keydown', e => { if (!$('eventModal').classList.contains('open')) return; if(e.key === 'Escape') closeModal(); if(e.key === 'Tab') { e.preventDefault(); $('closeModal').focus(); } });
function changeMonth(delta) {
  const date = new Date(year, month + delta, 1);
  year = date.getFullYear(); month = date.getMonth(); selected = 1; render();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const element of [$('monthTitle'), $('calendarDays')]) {
    element.getAnimations().forEach(animation => animation.cancel());
    element.animate(
      [{ opacity: 0, transform: `translateX(${delta * 24}px)` }, { opacity: 1, transform: 'translateX(0)' }],
      { duration: 220, easing: 'ease-out' }
    );
  }
}
const monthCalendar = $('monthCalendar');
let swipeStart = null, suppressClick = false;
monthCalendar.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  suppressClick = false;
  const day = event.target.closest('.day:not(.empty)');
  swipeStart = { x: event.clientX, y: event.clientY, id: event.pointerId, day: day ? Number(day.querySelector('.number').textContent) : null };
});
window.addEventListener('pointerup', event => {
  if (!swipeStart || event.pointerId !== swipeStart.id) return;
  const dx = event.clientX - swipeStart.x, dy = event.clientY - swipeStart.y, day = swipeStart.day;
  swipeStart = null;
  if (day !== null && Math.abs(dx) < 10 && Math.abs(dy) < 10) {
    suppressClick = true;
    selected = day; render();
    setTimeout(() => { suppressClick = false; }, 400);
    return;
  }
  if (Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) return;
  suppressClick = true;
  changeMonth(dx < 0 ? 1 : -1);
  setTimeout(() => { suppressClick = false; }, 400);
});
window.addEventListener('pointercancel', () => { swipeStart = null; });
monthCalendar.addEventListener('click', event => {
  if (suppressClick) { event.preventDefault(); event.stopImmediatePropagation(); suppressClick = false; }
}, true);
monthCalendar.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  changeMonth(event.key === 'ArrowLeft' ? -1 : 1);
  monthCalendar.focus();
});
document.querySelectorAll('.filter').forEach(button => button.onclick = () => {
  if(button.id === 'todayBtn') { year = +part('year'); month = +part('month') - 1; selected = +part('day'); filter = 'all'; }
  else filter = button.dataset.filter;
  document.querySelectorAll('.filter').forEach(b => { const active = b.dataset.filter === filter; b.classList.toggle('active',active); b.setAttribute('aria-pressed',String(active)); }); render();
});

try {
  // Local previews and the explicit demo URL use sample data without touching the database.
  const demo = new URLSearchParams(location.search).get('demo') === '1' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  let eventResponse = await fetch(demo ? 'data/events.json' : '/api/events', { cache: 'no-store' });
  if (eventResponse.status === 404 || (eventResponse.ok && !eventResponse.headers.get('content-type')?.includes('application/json'))) eventResponse = await fetch('data/events.json');
  const responses = [await fetch('data/wards.json', { cache: 'no-store' }), eventResponse];
  if(responses.some(r => !r.ok)) throw new Error('Calendar data could not be loaded');
  const [wardData, eventData] = await Promise.all(responses.map(r => r.json()));
  wards = wardData.map(ward => ({ ...ward, color: `var(--ward-${ward.id})` }));
  document.querySelectorAll('.filter').forEach(button => {
    const ward = wards.find(w => w.name === button.dataset.filter);
    if (ward) button.style.setProperty('--bubble-border', ward.color);
  });
  const ids = new Set();
  for(const event of eventData.events) {
    if(!event.id || ids.has(event.id) || !wards.some(w => w.id === event.calendarId) || !/^\d{4}-\d{2}-\d{2}$/.test(event.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(event.startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(event.endTime) || event.endTime <= event.startTime || typeof event.title !== 'string' || typeof event.place !== 'string' || typeof event.description !== 'string') throw new Error('Invalid event data');
    ids.add(event.id);
  }
  events = eventData.events; render();
} catch(error) {
  console.error(error); render(); $('count').textContent = '';
  $('events').textContent = 'The calendar could not load. Please refresh or try again later.';
  showError('The calendar could not load. Please refresh or try again later.');
} finally {
  $('calendarLoading').hidden = true;
  for (const id of ['monthCalendar', 'filters', 'agenda']) $(id).hidden = false;
  document.querySelector('.app').setAttribute('aria-busy', 'false');
}
