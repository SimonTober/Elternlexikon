// Theme vor dem ersten Rendern setzen, damit nichts aufblitzt
// Glas-Effekt: eigene Wahl, sonst wie am Gerät („Transparenz reduzieren“)
try { var g = localStorage.getItem("glas"); document.documentElement.dataset.glas = g || (window.matchMedia && matchMedia("(prefers-reduced-transparency: reduce)").matches ? "aus" : "an"); } catch (e) { document.documentElement.dataset.glas = "an"; }
try { var t = localStorage.getItem("theme"); document.documentElement.dataset.theme = t || (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); } catch (e) { document.documentElement.dataset.theme = "light"; }
// Statusleiste in der Farbe des App-Schemas (nicht des Geräts): iOS legt sie beim Start fest
document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) { m.content = document.documentElement.dataset.theme === "dark" ? "#16141f" : "#f5f3fa"; });
// Kein status-bar-style setzen: „default“ erzwingt Weiß, „black-translucent“ lässt iOS 26 Logo und „Eli“ verschwimmen.
// Ohne Angabe färbt iOS die Statusleiste mit theme-color (oben passend zum App-Schema gesetzt).
// Start-Animation nur beim echten Neustart (sessionStorage leert sich, wenn die App ganz geschlossen wird)
try { if (!sessionStorage.getItem("gestartet") && !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) document.documentElement.dataset.start = "an"; sessionStorage.setItem("gestartet", "1"); } catch (e) {}
