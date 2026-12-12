// Settings → Opening hours: hides a day's times until it's ticked as open, and adds blank special days.
(function () {
  "use strict";
  const form = document.querySelector(".sw-opening-hours-admin form");
  if (!form) {
    return;
  }

  // Each "Open" checkbox names the times it shows with aria-controls (a day has two pairs, a special day one).
  function sync(checkbox) {
    checkbox
      .getAttribute("aria-controls")
      .split(/\s+/)
      .forEach(function (id) {
        const times = document.getElementById(id);
        if (times) {
          times.hidden = !checkbox.checked;
        }
      });
  }
  form.querySelectorAll("input[type=checkbox][aria-controls]").forEach(sync);
  form.addEventListener("change", function (event) {
    if (event.target.matches("input[type=checkbox][aria-controls]")) {
      sync(event.target);
    }
  });

  // "Add another special day" copies the blank row from the template, numbered after the last one.
  const list = form.querySelector(".sw-special-days");
  const template = document.getElementById("sw-special-day-template");
  const add = form.querySelector(".sw-add-special-day");
  if (!list || !template || !add) {
    return;
  }
  const ATTRIBUTES = ["id", "name", "for", "aria-controls"];
  add.hidden = false;
  add.addEventListener("click", function () {
    const index = String(list.children.length);
    const row = template.content.firstElementChild.cloneNode(true);
    row.querySelectorAll("[id], [name], [for], [aria-controls]").forEach(function (element) {
      ATTRIBUTES.forEach(function (attribute) {
        const value = element.getAttribute(attribute);
        if (value !== null) {
          element.setAttribute(attribute, value.split("__INDEX__").join(index));
        }
      });
    });
    const legend = row.querySelector("legend");
    legend.textContent = legend.textContent.split("__NUMBER__").join(String(list.children.length + 1));
    list.appendChild(row);
    row.querySelectorAll("input[type=checkbox][aria-controls]").forEach(sync);
    row.querySelector("input[type=date]").focus();
  });
})();
