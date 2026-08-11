// A plain onsubmit="return confirm(...)" attribute is an inline script and
// gets silently blocked by this app's CSP (script-src 'self'), so
// destructive form submits confirm via this external listener instead.
document.querySelectorAll("form[data-confirm]").forEach((form) => {
    form.addEventListener("submit", (e) => {
        if (!confirm(form.dataset.confirm)) {
            e.preventDefault();
        }
    });
});
