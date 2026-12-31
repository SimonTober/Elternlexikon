// Start-Animation: Statusleiste lila, Antippen überspringt, danach entfernen
(function () {
  var s = document.getElementById("startanim"), d = document.documentElement;
  if (d.dataset.start !== "an") { s.remove(); return; }
  var metas = document.querySelectorAll('meta[name="theme-color"]'), alt = [];
  metas.forEach(function (m, i) { alt[i] = m.content; m.content = "#5a49b0"; });
  var fertig = false;
  function ende() { if (fertig) return; fertig = true; s.remove(); delete d.dataset.start; metas.forEach(function (m, i) { m.content = alt[i]; }); }
  s.addEventListener("animationend", function (e) { if (e.target === s) ende(); });
  s.addEventListener("pointerdown", function () { s.classList.add("weg"); setTimeout(ende, 260); });
  setTimeout(ende, 4500);
})();
