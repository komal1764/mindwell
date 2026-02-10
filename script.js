document.addEventListener("DOMContentLoaded", () => {
  const sidebar = document.getElementById("hospitalList");
  let map, routingControl;
  let userLat, userLon;

  let allPlaces = [];
  let allMarkers = [];

  // 🧠 MANUAL MENTAL-HEALTH CLINICS (ONLY CLINICS / CENTRES)
  const manualClinics = [
    { name: "Trijog – Mental Health Services", lat: 19.0821, lon: 72.8416, address: "Powai, Mumbai" },
    { name: "Mindsight Clinic", lat: 19.0896, lon: 72.8656, address: "Malad West, Mumbai" },
    { name: "Holistic Mind Therapy", lat: 19.1136, lon: 72.8697, address: "Kandivali West, Mumbai" },
    { name: "Amaha Mental Health Centre", lat: 19.0728, lon: 72.8826, address: "Bandra West, Mumbai" },
    { name: "Harmony Mind Clinic", lat: 19.0759, lon: 72.8777, address: "Charni Road, Mumbai" },
    { name: "Beyond Therapies", lat: 19.1197, lon: 72.8464, address: "Mulund West, Mumbai" },
    { name: "MindFrames – Clinical Psychology Centre", lat: 19.0724, lon: 72.8828, address: "Parel, Mumbai" },
    { name: "Manpravah – Therapy Centre", lat: 19.0330, lon: 73.0297, address: "Vashi, Navi Mumbai" },
    { name: "The Good Place – Soul Therapy Clinic", lat: 19.0637, lon: 72.9990, address: "Nerul, Navi Mumbai" },
    {
  name: "TEST FAR CLINIC – Pune",
  lat: 18.5204,
  lon: 73.8567,
  address: "Pune, Maharashtra"
}

  ];

  // 🔵 USER LOCATION ICON
  const userIcon = L.icon({
    iconUrl: "https://maps.gstatic.com/mapfiles/ms2/micons/blue-dot.png",
    iconSize: [32, 32],
    iconAnchor: [16, 32]
  });

  // ➕ CLINIC ICON
  const clinicIcon = L.icon({
    iconUrl: "https://maps.gstatic.com/mapfiles/ms2/micons/hospitals.png",
    iconSize: [32, 32],
    iconAnchor: [16, 32]
  });

  // 📏 DISTANCE FUNCTION (HAVERSINE)
  function getDistanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;

    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * Math.PI / 180) *
      Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) ** 2;

    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  // 📍 GET USER LOCATION
  navigator.geolocation.getCurrentPosition(
    pos => {
      userLat = pos.coords.latitude;
      userLon = pos.coords.longitude;
      initMap();
      loadClinics();
    },
    () => {
      userLat = 19.0330;
      userLon = 73.0297;
      initMap();
      loadClinics();
    }
  );

  // 🗺️ INIT MAP
  function initMap() {
    map = L.map("map").setView([userLat, userLon], 15);

    const sidebarEl = document.querySelector(".sidebar");
    L.DomEvent.disableClickPropagation(sidebarEl);
    L.DomEvent.disableScrollPropagation(sidebarEl);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors"
    }).addTo(map);

    L.marker([userLat, userLon], { icon: userIcon }).addTo(map);
  }

  // 🧠 LOAD CLINICS (WITH 50 KM FILTER)
  function loadClinics() {
    sidebar.innerHTML = "Loading mental-health clinics…";
    clearMarkers();

    const query = `
      [out:json][timeout:60];
      (
        node["amenity"="clinic"]["healthcare"](around:4000,${userLat},${userLon});
        way["amenity"="clinic"]["healthcare"](around:4000,${userLat},${userLon});
      );
      out center tags;
    `;

    fetch("https://overpass.kumi.systems/api/interpreter", {
      method: "POST",
      body: query
    })
      .then(res => res.json())
      .then(data => {
        const merged = [
          ...(data.elements || []),
          ...manualClinics.map(c => ({
            tags: { name: c.name },
            lat: c.lat,
            lon: c.lon,
            address: c.address
          }))
        ];

        // 🔥 FILTER ≤ 50 KM
        allPlaces = merged.filter(p => {
          const lat = p.lat ?? p.center?.lat;
          const lon = p.lon ?? p.center?.lon;
          if (lat == null || lon == null) return false;
          return getDistanceKm(userLat, userLon, lat, lon) <= 50;
        });

        renderSidebar(allPlaces);
        renderMarkers(allPlaces);
      })
      .catch(() => {
        sidebar.innerHTML = "Failed to load clinics.";
      });
  }

  // 📍 MARKERS
  function renderMarkers(places) {
    clearMarkers();
    places.forEach(place => {
      const latlng = place.lat
        ? [place.lat, place.lon]
        : [place.center.lat, place.center.lon];

      const marker = L.marker(latlng, { icon: clinicIcon }).addTo(map);
      marker.on("click", () => focusOnClinic(place, latlng));
      allMarkers.push(marker);
    });
  }

  // 📋 SIDEBAR + SEARCH
  function renderSidebar(places) {
    sidebar.innerHTML = "";

    const search = document.createElement("input");
    search.placeholder = "Search by clinic or city…";
    sidebar.appendChild(search);

    let currentResults = places;

    search.addEventListener("input", () => {
      const q = search.value.toLowerCase().trim();

      if (!q) {
        renderMarkers(allPlaces);
        renderSidebar(allPlaces);
        map.setView([userLat, userLon], 15);
        return;
      }

      currentResults = allPlaces.filter(p => {
        const name = (p.tags?.name || "").toLowerCase();
        const address = (p.address || "").toLowerCase();
        return name.includes(q) || address.includes(q);
      });

      renderMarkers(currentResults);
      renderSidebarList(currentResults);

      if (currentResults.length) {
        const bounds = L.latLngBounds(
          currentResults.map(p =>
            p.lat ? [p.lat, p.lon] : [p.center.lat, p.center.lon]
          )
        );
        map.fitBounds(bounds, { padding: [60, 60] });
      }
    });

    renderSidebarList(places);
  }

  function renderSidebarList(places) {
    sidebar.querySelectorAll(".hospital-card").forEach(el => el.remove());

    places.forEach(place => {
      const latlng = place.lat
        ? [place.lat, place.lon]
        : [place.center.lat, place.center.lon];

      const distance = getDistanceKm(userLat, userLon, latlng[0], latlng[1]).toFixed(1);

      const card = document.createElement("div");
      card.className = "hospital-card";
      card.innerHTML = `
        <h3>${place.tags?.name}</h3>
        <p>${place.address || "Location near you"}</p>
        <p style="font-size:12px;color:#1976d2">${distance} km away</p>
      `;
      card.onclick = () => focusOnClinic(place, latlng);
      sidebar.appendChild(card);
    });
  }

  // 🎯 FOCUS + ROUTE
  function focusOnClinic(place, latlng) {
    clearMarkers();
    L.marker(latlng, { icon: clinicIcon }).addTo(map);

    if (routingControl) map.removeControl(routingControl);

    routingControl = L.Routing.control({
      waypoints: [
        L.latLng(userLat, userLon),
        L.latLng(latlng[0], latlng[1])
      ],
      addWaypoints: false,
      draggableWaypoints: false,
      show: false,
      createMarker: () => null
    })
      .on("routesfound", e => {
        map.fitBounds(e.routes[0].coordinates, { padding: [50, 50] });
      })
      .addTo(map);

    sidebar.innerHTML = `
      <button onclick="resetView()" style="
        width:100%;padding:8px;margin-bottom:10px;
        background:#1976d2;color:white;border:none;border-radius:6px">
        ← Back to nearby clinics
      </button>
      <div class="hospital-card">
        <h3>${place.tags?.name}</h3>
        <p>Mental-health clinic</p>
      </div>
    `;
  }

  // 🔁 RESET
  function resetView() {
    if (routingControl) map.removeControl(routingControl);
    map.setView([userLat, userLon], 15);
    loadClinics();
  }

  function clearMarkers() {
    allMarkers.forEach(m => map.removeLayer(m));
    allMarkers = [];
  }

  window.resetView = resetView;
});
