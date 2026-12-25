/** Local player profiles: the "who is playing" chip and the "Who's playing?" dialog. Names are user text: always esc() them. */
import { COLORS, MAX_NAME, players, record, type Player } from '../players.ts';
import { LEVEL_IDS } from '../game/level.ts';
import { formatNumber as num, t } from '../i18n.ts';
import { icons } from './icons.ts';

const svg = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const ico = {
  down: svg('M5 9l7 7 7-7'), left: svg('M15 5l-7 7 7 7'), right: svg('M9 5l7 7-7 7'), plus: svg('M12 4v16M4 12h16'), check: svg('M4 13l5 5L20 6'), close: svg('M6 6l12 12M18 6L6 18'),
  pencil: svg('M4 20l1-5L16 4l4 4L9 19zM14 6l4 4'), trash: svg('M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13'),
};

export const avatar = (p: Player, esc: (s: string) => string) =>
  `<span class="av" style="--c:${COLORS[p.color] ?? COLORS[0]}" aria-hidden="true">${esc((Array.from(p.name)[0] ?? '').toLocaleUpperCase())}</span>`;
export const chipHtml = (p: Player, esc: (s: string) => string) => `${avatar(p, esc)}<span class="whoName">${esc(p.name)}</span>${ico.down}`;

/** `el` is a modal overlay in the same style as the guide; the caller opens and closes it. */
export function createPlayersDialog(esc: (s: string) => string, close: () => void) {
  const el = document.createElement('div');
  el.className = 'howto plDlg';
  el.hidden = true;
  el.innerHTML = `
    <div class="hwPanel" role="dialog" aria-modal="true" data-aria="players.title">
      <header>
        <button type="button" class="round" data-act="back" data-aria="back" data-title="back.esc">${icons.back}</button>
        <div><h2 data-td="players.title"></h2></div>
      </header>
      <ul class="plGrid"></ul>
      <footer><p data-t="players.privacy"></p></footer>
    </div>`;
  const grid = el.querySelector<HTMLUListElement>('.plGrid')!;

  /** The one inline thing in progress: a name field ('' is a new player) or a delete question. */
  let edit: { kind: 'name' | 'delete'; id: string } | null = null;
  const field = () => grid.querySelector<HTMLInputElement>('input');
  const btn = (act: string, id: string, cls: string, html: string, label = '', extra = '') =>
    `<button type="button" class="${cls}" data-act="${act}" data-id="${id}"${label ? ` aria-label="${esc(label)}" title="${esc(label)}"` : ''} ${extra}>${html}</button>`;
  const nameForm = (id: string, value: string, face: string) => `
    <div class="plForm">${face}
      <input type="text" data-id="${id}" maxlength="${MAX_NAME}" value="${esc(value)}" aria-label="${esc(t('players.name'))}" placeholder="${esc(t('players.name'))}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done">
      <div class="plActs">
        ${btn('save', id, 'plBtn go', `${ico.check}<span>${t('players.save')}</span>`)}
        ${btn('cancel', id, 'plBtn', ico.close, t('players.cancel'))}
      </div>
    </div>`;

  function card(p: Player, draft: string | null) {
    const on = p.id === players.active.id, mine = edit?.id === p.id ? edit.kind : null;
    if (mine === 'name') return `<li class="pl${on ? ' on' : ''}">${nameForm(p.id, draft ?? p.name, avatar(p, esc))}</li>`;
    const status = p.moves ? `<span class="plState ok">${ico.check}${t('players.learned')}</span>` : !p.body ? `<span class="plState">${t('players.noCamera')}</span>` : '';
    const acts = mine === 'delete'
      ? `<p class="plAsk" role="alert">${esc(t('players.confirm', { name: p.name }))}</p>
         ${btn('delete', p.id, 'plBtn danger', t('players.yes'))}${btn('cancel', p.id, 'plBtn', t('players.no'))}`
      : btn('rename', p.id, 'plBtn', ico.pencil, t('players.rename', { name: p.name })) +
        btn('forget', p.id, 'plBtn teach', t('players.teach'), '', p.body || p.moves ? '' : 'disabled') +
        (players.list.length > 1 ? btn('ask', p.id, 'plBtn', ico.trash, t('players.delete', { name: p.name })) : '');
    return `<li class="pl${on ? ' on' : ''}">
      ${btn('pick', p.id, 'plPick', `${avatar(p, esc)}<span class="plName">${esc(p.name)}</span><span class="plBest">${icons.star}${t('menu.best')}: <b>${num(record(p))}</b></span><span class="plDiff">${t('level.n', { n: LEVEL_IDS.indexOf(p.level) + 1 })} · ${t(`difficulty.${p.difficulty}`)}</span>${status}`, '', `aria-pressed="${on}"`)}
      <div class="plActs${mine === 'delete' ? ' asking' : ''}">${acts}</div>
    </li>`;
  }

  const find = (act: string, id?: string) => grid.querySelector<HTMLButtonElement>(`[data-act="${act}"]${id ? `[data-id="${id}"]` : ''}:not(:disabled)`);
  const focus = (e: HTMLElement | null | undefined) => { e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: 'nearest' }); };

  function render() {
    const a = document.activeElement as HTMLElement | null, had = a && grid.contains(a) ? { act: a.dataset.act, id: a.dataset.id } : null;
    const draft = field()?.value ?? null;
    if (edit?.id && !players.list.some((p) => p.id === edit!.id)) edit = null;
    const add = players.full ? '' : `<li class="pl add">${edit?.kind === 'name' && !edit.id
      ? nameForm('', draft ?? '', `<span class="av new" aria-hidden="true">${ico.plus}</span>`)
      : btn('add', '', 'plPick', `<span class="av new" aria-hidden="true">${ico.plus}</span><span class="plName">${t('players.add')}</span>`)}</li>`;
    grid.innerHTML = players.list.map((p) => card(p, edit?.id === p.id ? draft : null)).join('') + add;
    if (had) focus(had.act ? find(had.act, had.id) ?? find('pick', players.active.id) : field());
  }

  function startName(id: string) {
    edit = null;
    render(); // drop any other field first, so its draft is not carried over
    edit = { kind: 'name', id };
    render();
    focus(field());
    field()?.select();
  }
  function stop(back: 'rename' | 'ask' | 'add', id: string) {
    edit = null;
    render();
    focus(find(back, id));
  }
  const cancel = () => { if (edit) stop(edit.kind === 'delete' ? 'ask' : edit.id ? 'rename' : 'add', edit.id); };
  function save() {
    const input = field();
    if (!input || edit?.kind !== 'name') return;
    const name = input.value.trim(), { id } = edit;
    if (!name) { focus(input); return; }
    edit = null;
    input.remove(); // or the redraw after the change would treat it as a draft
    if (id) { players.rename(id, name); render(); focus(find('rename', id)); }
    else { players.add(name); render(); focus(find('pick', players.active.id)); }
  }

  el.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-act]');
    if (!b) return;
    const id = b.dataset.id ?? '';
    switch (b.dataset.act) {
      case 'back': close(); break;
      case 'pick': close(); players.select(id); break;
      case 'add': startName(''); break;
      case 'rename': startName(id); break;
      case 'save': save(); break;
      case 'cancel': cancel(); break;
      case 'forget': players.forgetBody(id); focus(find('pick', id)); break;
      case 'ask': edit = { kind: 'delete', id }; render(); focus(find('cancel', id)); break;
      case 'delete': edit = null; players.remove(id); focus(find('pick', players.active.id)); break;
    }
  });

  return {
    el,
    render,
    /** Draw afresh and focus the current player. Call once the overlay is visible. */
    open() { edit = null; grid.innerHTML = ''; render(); grid.scrollTop = 0; focus(find('pick', players.active.id)); },
    clear() { edit = null; grid.innerHTML = ''; },
    /** True when the key belonged to an inline field or question, so the dialog must stay open. */
    onKey(e: KeyboardEvent): boolean {
      const typing = e.target instanceof HTMLInputElement;
      if (e.key === 'Escape' && edit) { e.preventDefault(); if (!e.repeat) cancel(); return true; }
      if (!typing) return false;
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!e.repeat) save(); }
      return e.key !== 'Escape';
    },
  };
}
