// A plain onsubmit="return confirm(...)" attribute is an inline script and
// gets silently blocked by this app's CSP (script-src 'self'), so
// destructive form submits confirm via this external listener instead.
//
// Uses a custom Yes/No dialog rather than window.confirm() - the native
// dialog's button wording (OK/Cancel) is controlled by the browser, not us.

function showConfirmDialog(message) {
    return new Promise((resolve) => {
        const overlay = document.createElement("div");
        overlay.className = "confirm-overlay";

        const dialog = document.createElement("div");
        dialog.className = "confirm-dialog";
        dialog.setAttribute("role", "alertdialog");
        dialog.setAttribute("aria-modal", "true");

        const text = document.createElement("p");
        text.textContent = message;

        const actions = document.createElement("div");
        actions.className = "confirm-actions-row";

        const noBtn = document.createElement("button");
        noBtn.type = "button";
        noBtn.className = "btn-secondary btn-small";
        noBtn.textContent = "No";

        const yesBtn = document.createElement("button");
        yesBtn.type = "button";
        yesBtn.className = "btn-danger btn-small";
        yesBtn.textContent = "Yes";

        actions.append(noBtn, yesBtn);
        dialog.append(text, actions);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);

        const previouslyFocused = document.activeElement;

        function cleanup(result) {
            overlay.remove();
            document.removeEventListener("keydown", onKeydown);
            if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
            resolve(result);
        }

        function onKeydown(e) {
            if (e.key === "Escape") cleanup(false);
        }

        yesBtn.addEventListener("click", () => cleanup(true));
        noBtn.addEventListener("click", () => cleanup(false));
        overlay.addEventListener("click", (e) => {
            if (e.target === overlay) cleanup(false);
        });
        document.addEventListener("keydown", onKeydown);

        // Defaults to "No" so an accidental Enter/Space doesn't confirm a
        // destructive action (delete account, clear history, etc.).
        noBtn.focus();
    });
}

document.querySelectorAll("form[data-confirm]").forEach((form) => {
    form.addEventListener("submit", (e) => {
        e.preventDefault();
        showConfirmDialog(form.dataset.confirm).then((confirmed) => {
            if (confirmed) form.submit();
        });
    });
});
