/* ═══════════════════════════════════════════════════════════════
 *  vc-dialog.js — the site's own question boxes (round 3 step B, Dec 2026)
 *  Use these in place of the browser's confirm(), prompt() and alert().
 *
 *    vcAsk({ title, text, yes, icon, danger })          -> Promise: true = yes, false = Cancel or Esc
 *    vcAskCode({ title, text, yes, icon, wrong, check }) -> Promise: true = check(code) passed, false = Cancel or Esc
 *        The typed code shows as dots. A wrong code shows a message in the box, so it can be typed again.
 *    vcTell({ title, text, yes, icon })                 -> Promise, when it is closed
 *
 *  The page does NOT stop while a box is open (the browser's own boxes stopped it), so wait for the answer:
 *    async function nextStudent(){ if(!await vcAsk({...})) return;  ... }
 *
 *  Link it in <head>:  <script src="/vc-dialog.js?v=2026-12-15"></script>
 *  It needs /vc-site.css and the Phosphor bold icons on the page. The styles are in this file.
 *  VERSION TAG: when you change this file, change ?v= on every page that links it.
 * ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var CSS = [
    '.vcd{box-sizing:border-box;width:min(520px,calc(100vw - 32px));max-height:calc(100vh - 32px);margin:auto;padding:28px;overflow:auto;border:0;border-radius:var(--radius-card);background:var(--card);color:var(--ink);font-family:var(--font-body);font-size:var(--fs-body);text-align:left;box-shadow:0 18px 50px rgba(0,0,0,.45)}',
    '.vcd::backdrop{background:rgba(15,42,82,.86)}',
    '.vcd form{margin:0}',
    '.vcd .vcd-top{display:flex;align-items:center;gap:14px}',
    '.vcd .vcd-icon{display:flex;flex-shrink:0;align-items:center;justify-content:center;width:52px;height:52px;border-radius:50%;background:var(--aqua-100);color:var(--aqua-700);font-size:26px}',
    '.vcd h2.vcd-title{margin:0;padding:0;border:0;background:none;color:var(--ink);font-family:var(--font-heading);font-size:var(--fs-section-title);font-weight:700;line-height:1.25;text-align:left}',
    '.vcd p.vcd-text{margin:16px 0 0;color:var(--ink);font-size:17px;font-weight:400;line-height:1.5;white-space:pre-line}',
    '.vcd label.vcd-label{display:block;margin:16px 0 0;color:var(--ink);font-size:var(--fs-body);font-weight:700}',
    '.vcd input.vcd-code{display:block;box-sizing:border-box;width:100%;min-height:52px;margin:6px 0 0;padding:8px 14px;border:2px solid var(--ink-muted);border-radius:var(--radius-button);background:var(--card);color:var(--ink);font-family:var(--font-body);font-size:20px;text-align:left;text-transform:none}',
    '.vcd input.vcd-code[type=text]{-webkit-text-security:disc}',
    '.vcd p.vcd-err{margin:12px 0 0;padding:10px 14px;border:2px solid #b71c1c;border-radius:var(--radius-button);background:#fdecec;color:#b71c1c;font-size:var(--fs-body);font-weight:700;line-height:1.4}',
    '.vcd .vcd-btns{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:12px;margin:24px 0 0}',
    '.vcd button.vcd-btn{display:inline-flex;align-items:center;justify-content:center;width:auto;min-height:48px;margin:0;padding:10px 20px;border:2px solid var(--aqua-700);border-radius:var(--radius-button);background:var(--aqua-700);color:#fff;font-family:var(--font-body);font-size:var(--fs-body);font-weight:700;line-height:1.2;text-transform:none;letter-spacing:0;box-shadow:none;cursor:pointer;transform:none}',
    '.vcd button.vcd-btn:hover{border-color:var(--aqua-800);background:var(--aqua-800)}',
    '.vcd button.vcd-no{background:var(--card);color:var(--aqua-700)}',
    '.vcd button.vcd-no:hover{border-color:var(--aqua-800);background:var(--aqua-100);color:var(--aqua-800)}',
    '.vcd.danger .vcd-icon{background:#fdecec;color:#b71c1c}',
    '.vcd.danger button.vcd-yes{border-color:#b71c1c;background:#b71c1c}',
    '.vcd.danger button.vcd-yes:hover{border-color:#8e1515;background:#8e1515}',
    '.vcd :focus-visible{outline:3px solid var(--aqua-700);outline-offset:2px}',
    '.vcd [hidden]{display:none!important}',
    '@media (max-width:600px){.vcd{padding:20px}.vcd button.vcd-btn{flex:1 1 auto}}',
    '@media print{.vcd{display:none!important}}'
  ].join('\n');

  var dots = !!(window.CSS && window.CSS.supports && window.CSS.supports('-webkit-text-security', 'disc'));
  var dlg = null, last = Promise.resolve();

  function el(tag, cls, parent) { var e = document.createElement(tag); e.className = cls; parent.appendChild(e); return e; }

  function build() {
    if (dlg) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    dlg = document.createElement('dialog');
    dlg.setAttribute('aria-labelledby', 'vcdTitle');
    dlg.setAttribute('aria-describedby', 'vcdText');
    var form = el('form', '', dlg); form.method = 'dialog'; form.noValidate = true;
    var top = el('div', 'vcd-top', form), round = el('span', 'vcd-icon', top);
    dlg.icon = el('i', '', round); dlg.icon.setAttribute('aria-hidden', 'true');
    dlg.head = el('h2', 'vcd-title', top); dlg.head.id = 'vcdTitle';
    dlg.text = el('p', 'vcd-text', form); dlg.text.id = 'vcdText';
    dlg.label = el('label', 'vcd-label', form); dlg.label.appendChild(document.createTextNode('Teacher code'));
    /* A plain text field drawn as dots: a real password field makes the browser offer to SAVE the
       teacher's code on a computer the students use. Older browsers get the password field. */
    dlg.code = el('input', 'vcd-code', dlg.label);
    dlg.code.type = dots ? 'text' : 'password';
    dlg.code.autocomplete = 'off'; dlg.code.spellcheck = false; dlg.code.setAttribute('autocapitalize', 'off');
    dlg.err = el('p', 'vcd-err', form); dlg.err.setAttribute('role', 'alert');
    var btns = el('div', 'vcd-btns', form);
    dlg.no = el('button', 'vcd-btn vcd-no', btns); dlg.no.type = 'button'; dlg.no.textContent = 'Cancel';
    dlg.yes = el('button', 'vcd-btn vcd-yes', btns); dlg.yes.type = 'submit';
    dlg.no.addEventListener('click', function () { dlg.close(''); });
    document.body.appendChild(dlg);
  }

  function show(kind, o) {
    build();
    dlg.className = 'vcd' + (o.danger ? ' danger' : '');
    dlg.icon.className = 'ph-bold ' + (o.icon || 'ph-question');
    dlg.head.textContent = o.title;
    dlg.text.textContent = o.text || ''; dlg.text.hidden = !o.text;
    dlg.label.hidden = kind !== 'code'; dlg.code.value = '';
    dlg.err.hidden = true; dlg.err.textContent = '';
    dlg.no.hidden = kind === 'tell';
    dlg.yes.textContent = o.yes || 'OK';
    dlg.returnValue = '';                                   /* Esc leaves this empty = no */
    return new Promise(function (done) {
      function submit(e) {
        e.preventDefault();
        if (kind === 'code' && !o.check(dlg.code.value.trim())) {
          dlg.err.textContent = dlg.code.value.trim() ? (o.wrong || 'That is not the right code. Try again.') : 'Type the code first.';
          dlg.err.hidden = false; dlg.code.value = ''; dlg.code.focus();
          return;
        }
        dlg.close('yes');
      }
      dlg.addEventListener('submit', submit);
      dlg.addEventListener('close', function () {
        dlg.removeEventListener('submit', submit);
        dlg.code.value = '';
        done(dlg.returnValue === 'yes');
      }, { once: true });
      dlg.showModal();
      (kind === 'code' ? dlg.code : o.danger ? dlg.no : dlg.yes).focus();   /* Enter never clears work by accident */
    });
  }

  /* Very old browser without <dialog>: the browser's own boxes still do the job. */
  function plain(kind, o) {
    var words = o.title + (o.text ? '\n\n' + o.text : '');
    if (kind === 'ask') return window.confirm(words);
    if (kind === 'tell') { window.alert(words); return true; }
    var c = window.prompt(words);
    if (c === null) return false;
    if (o.check(c.trim())) return true;
    window.alert(o.wrong || 'That is not the right code.');
    return false;
  }

  function open(kind, o) {
    var ready = document.readyState === 'loading'
      ? new Promise(function (r) { document.addEventListener('DOMContentLoaded', r, { once: true }); }) : Promise.resolve();
    var one = Promise.all([last, ready]).then(function () {  /* one box at a time */
      return typeof HTMLDialogElement === 'function' ? show(kind, o) : plain(kind, o);
    });
    last = one.catch(function () {});
    return one;
  }

  window.vcAsk = function (o) { return open('ask', o); };
  window.vcAskCode = function (o) { return open('code', o); };
  window.vcTell = function (o) { return open('tell', o); };
})();
