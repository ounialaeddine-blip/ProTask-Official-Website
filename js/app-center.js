/* ProTask App Center: a window listing the apps a team can add, grouped by category.
   Opens from any element with data-act="apps". It uses the shell through window.PT. */
(function () {
  'use strict';

  /* The icon set has no "apps" picture yet, so add it to the shared sprite. */
  var sprite = document.getElementById('icon-sprite');
  if (sprite) sprite.insertAdjacentHTML('beforeend', '<symbol id="i-apps" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></g></symbol>');

  /* status comes from `key` (the connection wizard, connect.html?s=key); no key means not built yet. */
  var APPS = {
    drive:     { name: 'Google Drive', logo: 'drive', key: 'drive', text: 'Bring Drive folders into Files.' },
    dropbox:   { name: 'Dropbox', logo: 'dropbox', key: 'dropbox', text: 'Bring Dropbox folders into Files.' },
    excel:     { name: 'Excel', logo: 'excel', key: 'excel', text: 'Open and edit spreadsheets.' },
    word:      { name: 'Word', logo: 'word', key: 'word', text: 'Open and edit documents.' },
    ppt:       { name: 'PowerPoint', logo: 'powerpoint', key: 'ppt', text: 'Open and edit presentations.' },
    pdf:       { name: 'PDF reader', logo: 'acrobat', key: 'pdf', text: 'Read PDF files inside ProTask.' },
    gcalendar: { name: 'Google Calendar', logo: 'gcalendar', text: 'See task deadlines in your calendar.' },
    slack:     { name: 'Slack', logo: 'slack', text: 'Send task updates to a channel.' },
    teams:     { name: 'Microsoft Teams', logo: 'teams', text: 'Send task updates to your team.' },
    github:    { name: 'GitHub', logo: 'github', text: 'Link commits and pull requests to tasks.' },
    figma:     { name: 'Figma', logo: 'figma', text: 'Preview designs on a task.' }
  };
  var CATS = [
    { id: 'featured', name: 'Featured', icon: 'sparkle', apps: ['drive', 'dropbox', 'gcalendar', 'github'] },
    { id: 'storage', name: 'Cloud storage', icon: 'folder', apps: ['drive', 'dropbox'] },
    { id: 'docs', name: 'Files & documents', icon: 'link', apps: ['word', 'excel', 'ppt', 'pdf'] },
    { id: 'calendar', name: 'Calendars', icon: 'calendar', apps: ['gcalendar'] },
    { id: 'communication', name: 'Communication', icon: 'chat', apps: ['slack', 'teams'] },
    { id: 'development', name: 'Development', icon: 'tasks', apps: ['github'] },
    { id: 'design', name: 'Design', icon: 'whiteboard', apps: ['figma'] }
  ];

  function card(id) {
    var a = APPS[id], PT = window.PT, on = a.key && PT.connected(a.key), action;
    if (!a.key) action = '<span class="ac-soon">Coming soon</span>';
    else action = '<a class="btn btn--line btn--sm" href="connect.html?s=' + a.key + '" aria-label="' + (on ? 'Manage ' : 'Add ') + a.name + '">' + (on ? 'Manage' : 'Add') + '</a>';
    return '<li class="ac-app"><span class="ac-logo"><img src="icons/brands/' + a.logo + '.svg" width="26" height="26" alt=""></span>' +
      '<div class="ac-info"><h4>' + a.name + (on ? '<span class="ac-on">' + PT.icon('check', 12) + 'Added</span>' : '') + '</h4><p>' + a.text + '</p></div>' + action + '</li>';
  }

  function open() {
    var PT = window.PT; if (!PT) return;
    /* Opened from the "More" menu: give focus back to that button when the window closes. */
    var more = document.querySelector('.rail-more'); if (more && document.activeElement && document.activeElement.closest('.pop')) more.focus();
    PT.closePop();
    var shell = document.querySelector('.shell'); if (shell) shell.classList.remove('is-open'); /* close the phone menu */
    var nav = CATS.map(function (c, i) {
      return '<button type="button" class="ac-cat" data-cat="' + c.id + '"' + (i ? '' : ' aria-current="true"') + '>' + PT.icon(c.icon, 18) + '<span>' + c.name + '</span></button>';
    }).join('');
    var list = CATS.map(function (c) {
      return '<section class="ac-sec" id="ac-' + c.id + '" aria-labelledby="ac-h-' + c.id + '"><h3 id="ac-h-' + c.id + '" tabindex="-1">' + c.name + '</h3><ul class="ac-grid">' + c.apps.map(card).join('') + '</ul></section>';
    }).join('');
    var m = PT.modalShell('m-apps', '<span class="ac-mark" aria-hidden="true">' + ['drive', 'figma', 'github', 'slack'].map(function (l) {
      return '<img src="icons/brands/' + l + '.svg" width="16" height="16" alt="">';
    }).join('') + '</span>App Center', 'Add the tools your team already uses.',
      '<button type="button" class="ac-x" aria-label="Close App Center">' + PT.icon('close', 18) + '</button>' +
      '<div class="ac-body"><nav class="ac-nav" aria-label="App categories">' + nav + '</nav><div class="ac-list">' + list +
      '<p class="ac-note">Demo: added apps are saved in this browser only. No real account is linked yet.</p></div></div>');
    m.classList.add('modal--apps');
    var box = m.querySelector('.ac-list'), cats = m.querySelectorAll('.ac-cat');
    function mark(id) {
      Array.prototype.forEach.call(cats, function (b) {
        if (b.getAttribute('data-cat') === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
    }
    var picked = 0; /* a click keeps its category marked while the list moves there */
    m.addEventListener('click', function (e) {
      if (e.target.closest('.ac-x')) { PT.closeOverlay(); return; }
      var b = e.target.closest('.ac-cat'); if (!b) return;
      var id = b.getAttribute('data-cat'), sec = m.querySelector('#ac-' + id);
      picked = Date.now(); mark(id);
      box.scrollTop += sec.getBoundingClientRect().top - box.getBoundingClientRect().top;
      m.querySelector('#ac-h-' + id).focus({ preventScroll: true });
    });
    box.addEventListener('scroll', function () {
      if (Date.now() - picked < 300) return;
      var top = box.getBoundingClientRect().top + 40, id = CATS[0].id;
      Array.prototype.forEach.call(box.querySelectorAll('.ac-sec'), function (s) { if (s.getBoundingClientRect().top <= top) id = s.id.slice(3); });
      mark(id);
    });
    PT.openOverlay(m, '.ac-x');
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-act="apps"]')) open();
  });
})();
