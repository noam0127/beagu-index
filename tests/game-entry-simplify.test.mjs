// Game-entry simplification: heading + search only, chosen school kept
// through to the computer duel, desktop scroll / keyboard focus rules.
// Runs against ../patched/ in the local candidate folder, or against the
// repository root when copied into tests/.
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const patchedRoot = new URL('../patched/', import.meta.url);
const root = existsSync(new URL('js/arcade-school-picker-v1.js', patchedRoot))
  ? patchedRoot : new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- static entry copy -------------------------------------------------
const pickerSrc = read('js/arcade-school-picker-v1.js');
assert.match(pickerSrc, /"arcade-school-heading","학교를 선택하세요"/);
assert.match(pickerSrc, /placeholder="학교명 검색"/);
assert.doesNotMatch(pickerSrc, /arcade-school-brief-note|학교를 선택해주세요|배구지수 자료가 없는 학교는/);
assert.match(pickerSrc, /beagu-survey-limit/, 'survey disclosure stays (policy notice, not entry copy)');
const duel = read('teacher-volleyball-duel.html');
assert.match(duel, /<h2 id="invite-guide-title">학교를 선택하세요<\/h2>/);
assert.doesNotMatch(duel, /school-guide-copy|대표할 학교를 선택하세요/);
const page = read('js/volleyball-pvp/r21/page.mjs');
assert.doesNotMatch(page, /queueMicrotask\(\(\)=>\{if\(!core\.controller\.state\(\)\.selectedSchool\)openSchoolGuide/);
const solo = read('teacher-volleyball.html');
assert.match(solo, /<h2 id="volley-ready-title">선생님배구 1\.0<\/h2>/, 'overlay keeps game title; picker above carries the prompt (no duplicate)');
assert.doesNotMatch(solo, /scrollIntoView\?\.\(\{behavior:"smooth"/, 'no smooth-scroll/focus race');
assert.match(read('styles/arcade-school-picker-v1.css'), /scroll-margin-top:88px/);
console.log('PASS static entry copy: 학교를 선택하세요 + 학교명 검색 only');

// ---- minimal DOM -------------------------------------------------------
class El {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase(); this.ownerDocument = doc;
    this.children = []; this.className = ''; this.dataset = {};
    this.attrs = {}; this.listeners = {}; this.textContent = '';
    this.hidden = false; this.disabled = false; this.value = '';
    this.classList = {add: c => { this.className = (this.className + ' ' + c).trim(); }};
    this.scrollCalls = []; this.focusCalls = [];
  }
  get childElementCount() { return this.children.length; }
  append(...items) { for (const i of items) { i.parentElement = this; this.children.push(i); } }
  replaceChildren(...items) { this.children = []; this.append(...items); }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  dispatch(k, event = {}) {
    event.preventDefault ||= () => { event.defaultPrevented = true; };
    for (const fn of this.listeners[k] || []) fn(event);
    return event;
  }
  contains(el) { return el === this || this.children.some(c => c.contains?.(el)); }
  querySelectorAll(sel) {
    const cls = sel.replace(/^\./, ''), out = [];
    const walk = el => { for (const c of el.children) { if ((c.className || '').split(' ').includes(cls)) out.push(c); walk(c); } };
    walk(this); return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  focus(opts) { this.ownerDocument.activeElement = this; this.focusCalls.push(opts); }
  scrollIntoView(opts) { this.scrollCalls.push(opts); }
}

function makeWorld({search = '', stored = null} = {}) {
  const doc = {activeElement: null, createElement: tag => new El(tag, doc)};
  doc.body = new El('body', doc); doc.activeElement = doc.body;
  const mount = new El('section', doc);
  doc.querySelector = sel => sel === '#arcade-school-picker' ? mount : null;
  const store = new Map(stored ? [['beagu-arcade-school-id', stored]] : []);
  const fetches = [];
  const school = id => ({school_id: id, school_name: '검증초등학교', region: '부산', eligible: true, difficulty: 'normal'});
  const win = {
    location: {search},
    sessionStorage: {
      getItem: k => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
      removeItem: k => store.delete(k),
    },
  };
  const fetchStub = async url => {
    fetches.push(url);
    const q = new URL(url).searchParams;
    const body = q.has('schools')
      ? {schools: [{school_id: 'AAA1111', school_name: '검증초등학교', sido_standard: '부산'},
                   {school_id: 'BBB2222', school_name: '검증2초등학교', sido_standard: '부산'}]}
      : {school: school(q.get('school_id'))};
    return {ok: true, status: 200, json: async () => body};
  };
  runInNewContext(pickerSrc, {
    window: win, document: doc, fetch: fetchStub, performance,
    URLSearchParams, setTimeout, clearTimeout, Map, Promise,
  });
  return {doc, mount, store, fetches, Picker: win.ArcadeSchoolPicker};
}

// a. tab-session restore: school kept, focus not stolen on load
{
  const w = makeWorld({stored: 'AAA1111'});
  const picker = new w.Picker('#arcade-school-picker');
  await sleep(20);
  assert.equal(picker.get()?.school_id, 'AAA1111');
  assert.equal(w.doc.activeElement, w.doc.body, 'restore must not steal focus');
  assert.equal(picker.input.focusCalls.length, 0);
  console.log('PASS restore from tab session without focus theft');
}
// b. explicit ?school_id= wins over the kept choice (duel -> computer duel)
{
  const w = makeWorld({search: '?school_id=BBB2222', stored: 'AAA1111'});
  const picker = new w.Picker('#arcade-school-picker');
  await sleep(20);
  assert.equal(picker.get()?.school_id, 'BBB2222');
  assert.equal(w.store.get('beagu-arcade-school-id'), 'BBB2222');
  console.log('PASS URL school_id wins and becomes the kept choice');
}
// c. invalid stored id is ignored, no request
{
  const w = makeWorld({stored: '../etc'});
  const picker = new w.Picker('#arcade-school-picker');
  await sleep(20);
  assert.equal(picker.get(), null);
  assert.equal(w.fetches.length, 0);
  console.log('PASS invalid stored id ignored');
}
// d. search -> keyboard -> select: focus returns to input, choice stored
{
  const w = makeWorld();
  const picker = new w.Picker('#arcade-school-picker');
  picker.input.value = '검증';
  await picker.search();
  const options = picker.results.querySelectorAll('.arcade-school-option');
  assert.equal(options.length, 2);
  picker.input.focus({preventScroll: true});
  picker.input.dispatch('keydown', {key: 'ArrowDown', isComposing: true});
  assert.equal(w.doc.activeElement, picker.input, 'IME composition keys stay in the input');
  picker.input.dispatch('keydown', {key: 'ArrowDown'});
  assert.equal(w.doc.activeElement, options[0]);
  picker.results.dispatch('keydown', {key: 'ArrowDown'});
  assert.equal(w.doc.activeElement, options[1]);
  picker.results.dispatch('keydown', {key: 'ArrowUp'});
  assert.equal(w.doc.activeElement, options[0]);
  picker.results.dispatch('keydown', {key: 'ArrowUp'});
  assert.equal(w.doc.activeElement, picker.input, 'ArrowUp from first result returns to search');
  picker.input.dispatch('keydown', {key: 'ArrowDown'});
  options[0].dispatch('click');
  await sleep(20);
  assert.equal(picker.get()?.school_id, 'AAA1111');
  assert.equal(w.store.get('beagu-arcade-school-id'), 'AAA1111', 'choice kept for computer duel');
  assert.equal(w.doc.activeElement, picker.input, 'focus restored after result button is removed');
  // e. explicit change clears the kept choice and refocuses search
  picker.resetForChange();
  assert.equal(picker.get(), null);
  assert.equal(w.store.has('beagu-arcade-school-id'), false);
  assert.equal(w.doc.activeElement, picker.input);
  assert.equal(picker.mount.scrollCalls.at(-1)?.block, 'nearest');
  console.log('PASS keyboard navigation, select focus restore, change clears kept choice');
}
// f. Escape closes results and returns focus to search
{
  const w = makeWorld();
  const picker = new w.Picker('#arcade-school-picker');
  picker.input.value = '검증';
  await picker.search();
  picker.input.dispatch('keydown', {key: 'ArrowDown'});
  picker.results.dispatch('keydown', {key: 'Escape'});
  assert.equal(picker.results.childElementCount, 0);
  assert.equal(w.doc.activeElement, picker.input);
  console.log('PASS Escape closes results back to search');
}
// g. lobby: both computer and human duel wait for a school
{
  const {mountLobby} = await import(new URL('js/volleyball-pvp/r21/lobby.mjs', root));
  const nodes = [];
  const doc = {createElement(tag) {
    return {tag, attrs: {}, children: [], append(...i) { this.children.push(...i); },
      setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(k, fn) { this[k] = fn; }};
  }};
  const rootEl = {ownerDocument: doc, append(...i) { nodes.push(...i); }};
  let state = {school: null, room: null, busy: false};
  const lobby = mountLobby({root: rootEl, controller: {state: () => state, run: async () => true}, onSolo: () => {}});
  const [soloBtn, randomBtn] = nodes.filter(n => n.tag === 'button');
  assert.equal(soloBtn.disabled, true, 'computer duel disabled before school selection');
  assert.equal(randomBtn.disabled, true);
  state = {school: '검증초등학교', room: null, busy: false};
  lobby.render();
  assert.equal(soloBtn.disabled, false);
  assert.equal(randomBtn.disabled, false);
  console.log('PASS lobby gates both duels on school selection');
}
console.log('ALL PASS game-entry-simplify');
