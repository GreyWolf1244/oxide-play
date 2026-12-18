// Demo-only look switcher badge (shows only with ?demo=1). Set data-look on the script tag.
(function () {
  try {
    var q = new URLSearchParams(location.search);
    if (q.get("demo") !== "1") return;
    var cur = (document.currentScript && document.currentScript.dataset.look) || "";
    var looks = [["classic", "Classic", "../torque-classic/"], ["soft", "Soft", "../torque-soft/"], ["tech", "Tech", "../torque/"]];
    var css = "#look-badge{position:fixed;right:12px;bottom:12px;z-index:9999;display:flex;align-items:center;gap:2px;padding:4px;border-radius:999px;" +
      "font:500 12px/1 Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;background:rgba(20,26,44,.72);color:#e8eeff;" +
      "-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 6px 20px rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.14)}" +
      "#look-badge span{padding:0 6px 0 8px;opacity:.7}#look-badge a{color:inherit;text-decoration:none;padding:6px 10px;border-radius:999px;opacity:.85}" +
      "#look-badge a:hover{opacity:1;background:rgba(255,255,255,.12)}#look-badge a.on{background:#fff;color:#0c1324;opacity:1}" +
      "@media (max-width:719px){#look-badge{right:8px;bottom:calc(86px + env(safe-area-inset-bottom));font-size:11px;opacity:.92}#look-badge span{display:none}#look-badge a{padding:5px 8px}}";
    var mount = function () {
      if (document.getElementById("look-badge")) return;
      var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
      var d = document.createElement("nav"); d.id = "look-badge"; d.setAttribute("aria-label", "Switch look");
      d.innerHTML = "<span>Look</span>" + looks.map(function (l) {
        return '<a href="' + l[2] + '?demo=1"' + (l[0] === cur ? ' class="on" aria-current="page"' : "") + ">" + l[1] + "</a>";
      }).join("");
      document.body.appendChild(d);
    };
    if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
  } catch (e) {}
})();
