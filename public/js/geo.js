// Populates the hidden lat/lon fields and does a real form submit, so the
// server renders the full dashboard with results — no fetch/JSON/reload
// dance that can silently drop the response.
const geoBtn = document.getElementById("geo-btn");
const geoForm = document.getElementById("geo-form");
const geoStatus = document.getElementById("geo-status");

if (geoBtn) {
    geoBtn.addEventListener("click", () => {
        if (!navigator.geolocation) {
            geoStatus.textContent = "Geolocation isn't supported by this browser.";
            geoStatus.classList.add("error");
            return;
        }

        geoStatus.textContent = "Locating…";
        geoStatus.classList.remove("error");
        geoBtn.disabled = true;

        navigator.geolocation.getCurrentPosition(
            (position) => {
                document.getElementById("geo-lat").value = position.coords.latitude;
                document.getElementById("geo-lon").value = position.coords.longitude;
                geoForm.submit();
            },
            (err) => {
                geoBtn.disabled = false;
                geoStatus.classList.add("error");
                geoStatus.textContent =
                    err.code === err.PERMISSION_DENIED
                        ? "Location access denied."
                        : "Couldn't determine your location.";
            },
            { timeout: 10000 }
        );
    });

    // "Use current location on open" preference (see /settings) - the
    // server can't request geolocation itself, so it flags the button and
    // this just clicks it for the user on page load.
    if (geoBtn.dataset.autoGeo === "true") {
        geoBtn.click();
    }
}
