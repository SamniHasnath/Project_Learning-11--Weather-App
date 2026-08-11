// Dark is the default theme (matches body's base CSS variables); "light-mode"
// is the opt-in class, persisted so it survives a page reload/navigation.
const themeToggle = document.getElementById("theme-toggle");
const themeSetButtons = document.querySelectorAll("[data-theme-set]");

function setTheme(theme) {
    document.body.classList.toggle("light-mode", theme === "light");
    localStorage.setItem("theme", theme);
    themeSetButtons.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.themeSet === theme);
    });
}

setTheme(localStorage.getItem("theme") === "light" ? "light" : "dark");

if (themeToggle) {
    themeToggle.addEventListener("click", () => {
        setTheme(document.body.classList.contains("light-mode") ? "dark" : "light");
    });
}

themeSetButtons.forEach((btn) => {
    btn.addEventListener("click", () => setTheme(btn.dataset.themeSet));
});
