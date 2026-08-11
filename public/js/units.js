// Every server-rendered temperature carries its raw Celsius value in
// data-c, so switching units is a pure client-side re-render — no
// re-fetch, no server round trip.
const CELSIUS = "c";
const FAHRENHEIT = "f";

function toFahrenheit(celsius) {
    return Math.round((celsius * 9) / 5 + 32);
}

function applyUnit(unit) {
    document.querySelectorAll(".js-temp").forEach((el) => {
        const celsius = Number(el.dataset.c);
        const value = unit === FAHRENHEIT ? toFahrenheit(celsius) : celsius;
        const suffix = el.dataset.showUnit ? "°" + unit.toUpperCase() : "°";
        el.textContent = value + suffix;
    });

    const toggle = document.getElementById("unit-toggle");
    if (toggle) {
        toggle.textContent = unit === FAHRENHEIT ? "°F" : "°C";
        toggle.setAttribute("aria-pressed", String(unit === FAHRENHEIT));
    }

    document.querySelectorAll("[data-unit-set]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.unitSet === unit);
    });
}

let currentUnit = localStorage.getItem("unit") || CELSIUS;
applyUnit(currentUnit);

function setUnit(unit) {
    currentUnit = unit;
    localStorage.setItem("unit", currentUnit);
    applyUnit(currentUnit);
}

const unitToggle = document.getElementById("unit-toggle");
if (unitToggle) {
    unitToggle.addEventListener("click", () => {
        setUnit(currentUnit === CELSIUS ? FAHRENHEIT : CELSIUS);
    });
}

document.querySelectorAll("[data-unit-set]").forEach((btn) => {
    btn.addEventListener("click", () => setUnit(btn.dataset.unitSet));
});
