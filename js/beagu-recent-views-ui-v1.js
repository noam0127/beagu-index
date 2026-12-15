(() => {
  'use strict';
  const api = window.BeaguRecentViews;
  const host = document.getElementById('beaguRecentViews');
  if (!api || !host) return;

  const full = host.dataset.mode === 'full';
  const list = host.querySelector('[data-recent-list]');
  const status = host.querySelector('[data-recent-status]');
  const query = host.querySelector('[data-recent-query]');
  const pause = host.querySelector('[data-recent-pause]');
  const clear = host.querySelector('[data-recent-clear]');
  const empty = host.querySelector('[data-recent-empty]');
  const emptyTitle = host.querySelector('[data-recent-empty-title]');
  const emptyMessage = host.querySelector('[data-recent-empty-message]');
  const emptyLink = host.querySelector('[data-recent-empty-link]');
  const timeFormat = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit'
  });
  let seq = 0;
  let promise = null;

  const node = (tag, text, cls) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (cls) element.className = cls;
    return element;
  };
  const directory = () => promise || (promise = (
    window.BeaguUnifiedDiscovery
      ? window.BeaguUnifiedDiscovery.directory().then(value => value.directory)
      : fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1', { cache: 'default' })
        .then(response => {
          if (!response.ok) throw Error('directory');
          return response.json();
        }).then(window.BeaguPersonalFeedCore.directoryIndex)
  ).catch(error => { promise = null; throw error; }));

  function setState(state, title, message, explore = false) {
    host.dataset.state = state;
    list.setAttribute('aria-busy', String(state === 'loading'));
    status.classList.toggle('recent-status-sr', full && Boolean(title));
    if (full && title) status.textContent = title;
    if (!empty) return;
    empty.hidden = !title;
    if (emptyTitle) emptyTitle.textContent = title || '';
    if (emptyMessage) emptyMessage.textContent = message || '';
    if (emptyLink) emptyLink.hidden = !explore;
  }

  function fail() {
    status.textContent = '이 브라우저에서 기록을 변경하지 못했습니다.';
  }

  async function render() {
    const ticket = ++seq;
    const history = api.read();
    const available = api.available();
    if (!full) host.hidden = true;
    if (pause) {
      pause.textContent = history.paused ? '기록 다시 시작' : '기록 중지';
      pause.setAttribute('aria-pressed', String(history.paused));
      pause.disabled = !available;
    }
    if (clear) clear.disabled = !available || !history.rows.length;
    if (query) query.disabled = !available;
    list.replaceChildren();
    status.textContent = '';

    if (!available) {
      setState('unavailable', '브라우저 저장소를 사용할 수 없습니다.',
        '브라우저의 저장소 설정을 확인해 주세요. 학교와 지역 검색은 계속 이용할 수 있어요.', true);
      return;
    }
    if (!history.rows.length) {
      setState(history.paused ? 'paused' : 'empty',
        history.paused ? '기록이 중지되어 있습니다.' : '아직 본 학교와 지역이 없습니다.',
        history.paused ? '기록 다시 시작을 누르면 이후에 본 학교와 지역이 저장됩니다.'
          : '관심 있는 학교나 지역을 둘러보면 여기에 모아 볼 수 있어요.', true);
      return;
    }

    setState('loading');
    status.textContent = '기록 확인 중…';
    try {
      const index = await directory();
      if (ticket !== seq) return;
      const text = (query?.value || '').trim().normalize('NFKC').toLocaleLowerCase('ko');
      const resolved = api.core.resolve(history.rows, index);
      const rows = resolved.filter(row => !text || (row.name + ' ' + row.sub)
        .normalize('NFKC').toLocaleLowerCase('ko').includes(text));
      if (!full) host.hidden = !rows.length;
      if (!rows.length) {
        status.textContent = '';
        setState('no-results', text ? '검색 결과가 없습니다.' : '표시할 기록이 없습니다.',
          text ? '학교명이나 지역명을 바꿔서 검색해 보세요.'
            : '현재 공개 명부에서 확인되는 학교와 지역만 표시합니다.', !text);
        return;
      }
      setState('ready');
      status.textContent = full
        ? (history.paused ? '기록 중지됨 · ' : '') + (text ? '검색 결과 ' : '저장된 기록 ') + rows.length + '곳'
        : '';
      let day = '';
      for (const record of full ? rows : rows.slice(0, 4)) {
        if (full) {
          const group = api.core.group(record.at);
          if (group !== day) {
            list.append(node('h2', group, 'recent-day'));
            day = group;
          }
        }
        const row = node('div', undefined, 'recent-row');
        row.dataset.kind = record.color;
        const link = node('a', undefined, 'recent-link');
        link.href = record.href;
        link.append(node('strong', record.name), node('small', record.sub));
        if (record.kind === 'school') {
          window.BeaguRegionHonor?.mountPreview(link, { schoolId: record.id }, index);
        }
        if (full) {
          const time = node('time', timeFormat.format(record.at), 'recent-time');
          time.dateTime = new Date(record.at).toISOString();
          link.append(time);
        }
        row.append(link);
        if (full) {
          const remove = node('button', '삭제', 'recent-remove');
          remove.type = 'button';
          remove.setAttribute('aria-label', record.name + ' 기록 삭제');
          remove.addEventListener('click', () => {
            if (!api.remove(record.kind, record.id)) fail();
          });
          row.append(remove);
        }
        list.append(row);
      }
    } catch {
      if (ticket !== seq) return;
      setState('error', '명부를 확인하지 못했습니다.',
        '저장된 기록은 보존됩니다. 연결을 확인한 뒤 다시 열어 주세요.');
      if (!full) status.textContent = '명부를 확인하지 못했습니다. 기록은 보존됩니다.';
    }
  }

  query?.addEventListener('input', () => void render());
  pause?.addEventListener('click', () => {
    if (!api.setPaused(!api.read().paused)) fail();
  });
  clear?.addEventListener('click', () => {
    if (window.confirm('이 브라우저의 최근 본 학교·지역 기록을 모두 삭제할까요?') && !api.clear()) fail();
  });
  window.addEventListener('beagu:recent-views', () => void render());
  window.addEventListener('storage', event => {
    if (event.key === null || event.key === api.core.KEY) void render();
  });
  window.addEventListener('pageshow', () => void render());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void render(); });
  void render();
})();
