/* One empty state for every page: picture, short explanation, one button.
   The pictures are test images that live only on your computer, in
   images/empty/ (ignored by Git). A missing picture is simply hidden. */
(function () {
  var PICTURES = { project: 'project.webp', tasks: 'tasks.webp', planner: 'planner.webp', chat: 'chat.webp', files: 'files.png' };
  window.PTEmpty = function (key, title, text, button) {
    return '<div class="es"><img class="es-img" src="images/empty/' + PICTURES[key] + '" alt="" width="160" height="160" onerror="this.remove()">' +
      '<h2 class="es-title">' + title + '</h2><p class="es-text">' + text + '</p>' + (button || '') + '</div>';
  };
}());
