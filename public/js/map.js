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
        const marker = L.marker([pin.lat, pin.lon]).addTo(map);

        // Build the popup as DOM nodes rather than an HTML string - pin.city
        // and pin.description ultimately trace back to a search query, so
        // they go in via textContent, never innerHTML.
        const popup = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = pin.city;
        popup.appendChild(title);
        popup.appendChild(document.createElement("br"));
        popup.appendChild(document.createTextNode(`${pin.temp}°C, ${pin.description}`));
        marker.bindPopup(popup);

        bounds.push([pin.lat, pin.lon]);
    });

    if (bounds.length === 1) {
        map.setView(bounds[0], 6);
    } else {
        map.fitBounds(bounds, { padding: [40, 40] });
    }
}
