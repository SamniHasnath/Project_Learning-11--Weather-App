const mapDataEl = document.getElementById("map-data");

if (mapDataEl) {
    const pins = JSON.parse(mapDataEl.textContent);
    const map = L.map("map");

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
    }).addTo(map);

    const bounds = [];
    pins.forEach((pin) => {
        // A custom divIcon so the temperature is visible on the map itself,
        // not hidden behind a click. Only the (numeric, API-sourced) temp
        // goes into the HTML string - city/description never do, see below.
        const tempIcon = L.divIcon({
            className: "map-temp-marker",
            html: `<span class="map-temp-pin">${Math.round(pin.temp)}°</span>`,
            iconSize: [40, 26],
            iconAnchor: [20, 26],
            popupAnchor: [0, -26],
        });
        const marker = L.marker([pin.lat, pin.lon], { icon: tempIcon }).addTo(map);

        // Build the popup as DOM nodes rather than an HTML string - pin.city
        // and pin.description ultimately trace back to a search query, so
        // they go in via textContent/property assignment, never innerHTML.
        const popup = document.createElement("div");
        popup.className = "map-popup";
        const weatherIcon = document.createElement("img");
        weatherIcon.src = `https://openweathermap.org/img/wn/${pin.icon}.png`;
        weatherIcon.alt = pin.description;
        popup.appendChild(weatherIcon);
        const details = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = pin.city;
        details.appendChild(title);
        details.appendChild(document.createElement("br"));
        details.appendChild(document.createTextNode(`${Math.round(pin.temp)}°C, ${pin.description}`));
        popup.appendChild(details);
        marker.bindPopup(popup);

        bounds.push([pin.lat, pin.lon]);
    });

    if (bounds.length === 1) {
        map.setView(bounds[0], 6);
    } else {
        map.fitBounds(bounds, { padding: [40, 40] });
    }
}
