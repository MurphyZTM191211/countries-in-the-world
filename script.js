const grid = document.getElementById("country-grid");
const search = document.getElementById("country-search");
const headerSearch = document.getElementById("header-country-search");
const earthMapTemplate = document.getElementById("earth-map");
const earthGlobe = document.getElementById("earth-globe");
const earthCanvas = document.getElementById("earth-renderer");
const pointsCanvas = document.getElementById("earth-points");
const sort = document.getElementById("country-sort");
const emptyState = document.getElementById("empty-state");
const loadingState = document.getElementById("loading-state");
const errorState = document.getElementById("error-state");
const totalLabel = document.getElementById("country-total");
const resultsLine = document.getElementById("results-line");
const filterButtons = Array.from(document.querySelectorAll(".filter-chip"));
let countries = [];
let selectedRegion = "all";
let gl;
let earthProgram;
let earthTexture;
let landMaskTexture;
let nightTexture;
let earthHasSatellite = false;
let markerContext;
let globeMode = "rotating";
let currentRotation = 0;
let currentTilt = 0;
let currentZoom = 1;
let rotationStart = 0;
let tiltStart = 0;
let rotationTarget = 0;
let tiltTarget = 0;
let transitionStarted = 0;
let hoveredCountry = null;
let selectedCountry = null;
let isDragging = false;
let dragPointerId = null;
let dragLastX = 0;
let dragLastY = 0;
let dragMoved = false;
let animationFrame = 0;
let cloudOffset = 0;
let weatherGlobeFrame = 0;
let weatherGlobeRotation = 0;
let weatherGlobeTilt = 0;
let weatherGlobeLatitude = null;
let weatherGlobeLongitude = null;
let weatherGlobeImage = null;
let weatherGlobeSource = null;
let weatherGlobePixels = null;
let weatherGlobeDragging = false;
let weatherGlobePointer = null;
let weatherGlobeLastX = 0;
let weatherGlobeLastY = 0;
let weatherCloudOffset = 0;
let weatherWindOffset = 0;
let weatherForecastRequest = 0;
let weatherForecastTimer = 0;
const reducedMotionPreference = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const earthImageryUrl = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?service=WMS&request=GetMap&version=1.1.1&layers=BlueMarble_NextGeneration&styles=&srs=EPSG:4326&bbox=-180,-90,180,90&width=2048&height=1024&format=image/jpeg";
const earthNightLightsUrl = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?service=WMS&request=GetMap&version=1.1.1&layers=VIIRS_CityLights_2012&styles=&srs=EPSG:4326&bbox=-180,-90,180,90&width=2048&height=1024&format=image/png";
const MIN_EARTH_ZOOM = 1;
const MAX_EARTH_ZOOM = 3.5;
const zoomInButton = document.getElementById("earth-zoom-in");
const zoomOutButton = document.getElementById("earth-zoom-out");
const zoomResetButton = document.getElementById("earth-zoom-reset");

const numberFormat = new Intl.NumberFormat("en");
const islandCodes = new Set([
  "AU", "BS", "BB", "CV", "KM", "CY", "DM", "FJ", "FM", "GD", "HT", "IS", "JM",
  "JP", "KI", "MG", "MV", "MT", "MH", "MU", "NR", "NZ", "PW", "PH", "ST", "SC",
  "SG", "SB", "LK", "TO", "TT", "TV", "VU", "WS"
]);
const landlockedCodes = new Set([
  "AF", "AM", "AT", "AZ", "BY", "BT", "BO", "BW", "BF", "BI", "CF", "TD", "CZ",
  "ET", "HU", "KZ", "KG", "LS", "LI", "LU", "MW", "ML", "MD", "MN", "NP", "NE",
  "MK", "PY", "RW", "SM", "RS", "SK", "SS", "SZ", "CH", "TJ", "TM", "UG", "UZ",
  "VA", "ZM", "ZW"
]);

function matchesRegion(country) {
  if (selectedRegion === "all") return true;
  if (selectedRegion === "Island Nations") return islandCodes.has(country.code);
  if (selectedRegion === "Landlocked") return landlockedCodes.has(country.code);
  return country.region === selectedRegion;
}

function setProfileLink(link, country) {
  link.href = "country.html";
  link.addEventListener("click", () => {
    sessionStorage.setItem("selected-country-code", country.code);
  });
}

function showEarthLocation(country) {
  if (!country) return;
  const [latitude, longitude] = country.coordinates;
  const flag = document.getElementById("earth-location-flag");
  flag.src = country.flagUrl;
  flag.alt = `Flag of ${country.name}`;
  flag.hidden = false;
  document.getElementById("earth-location-region").textContent = country.region;
  document.getElementById("earth-location-name").textContent = country.name;
  document.getElementById("earth-location-capital").textContent =
    `${country.capital ? `Capital · ${country.capital} · ` : ""}Country center · ${formatGeoCoordinates(country.coordinates)}`;
  document.getElementById("earth-coordinate").textContent =
    `LAT ${Math.abs(latitude).toFixed(1)}°${latitude < 0 ? "S" : "N"} · LON ${Math.abs(longitude).toFixed(1)}°${longitude < 0 ? "W" : "E"}`;
  const profileLink = document.getElementById("earth-location-link");
  setProfileLink(profileLink, country);
  profileLink.setAttribute("aria-label", `Open ${country.name} country profile`);
}

function updateMotionButton() {
  const motionToggle = document.getElementById("earth-motion-toggle");
  const northToggle = document.getElementById("earth-north-toggle");
  const rotating = globeMode === "rotating";
  motionToggle.disabled = globeMode === "targeting";
  northToggle.disabled = globeMode === "targeting";
  motionToggle.setAttribute("aria-pressed", String(!rotating));
  motionToggle.setAttribute(
    "aria-label",
    globeMode === "targeting"
      ? "Centering selected country"
      : rotating ? "Pause globe rotation" : "Resume globe rotation"
  );
  motionToggle.querySelector("span").textContent = globeMode === "rotating" ? "Ⅱ" : globeMode === "targeting" ? "…" : "▶";
}

function updateZoomControls() {
  const zoomPercent = Math.round(currentZoom * 100);
  zoomResetButton.querySelector("span").textContent = `${zoomPercent}%`;
  zoomResetButton.setAttribute("aria-label", `Reset zoom (currently ${zoomPercent} percent)`);
  zoomResetButton.title = `Reset zoom (currently ${zoomPercent}%)`;
  zoomInButton.disabled = currentZoom >= MAX_EARTH_ZOOM;
  zoomOutButton.disabled = currentZoom <= MIN_EARTH_ZOOM;
  zoomResetButton.disabled = currentZoom === MIN_EARTH_ZOOM;
}

function setEarthZoom(zoom) {
  const nextZoom = Math.min(MAX_EARTH_ZOOM, Math.max(MIN_EARTH_ZOOM, zoom));
  if (nextZoom === currentZoom) return;
  currentZoom = nextZoom;
  earthGlobe.style.setProperty("--earth-zoom", String(currentZoom));
  globeMode = "paused";
  updateMotionButton();
  updateZoomControls();
  drawEarthFrame();
  requestAnimationFrame(resizeEarth);
}

function projectLocation(country) {
  const [latitude, longitude] = country.coordinates.map((value) => value * Math.PI / 180);
  const rotatedLongitude = longitude + currentRotation;
  const cosLatitude = Math.cos(latitude);
  const horizontal = cosLatitude * Math.sin(rotatedLongitude);
  const vertical = Math.sin(latitude);
  const depth = cosLatitude * Math.cos(rotatedLongitude);
  const x = horizontal;
  const y = vertical * Math.cos(currentTilt) - depth * Math.sin(currentTilt);
  const z = vertical * Math.sin(currentTilt) + depth * Math.cos(currentTilt);
  return { x, y, z };
}

function drawEarthPoints() {
  if (!markerContext || !pointsCanvas.width) return;
  const pixelRatio = pointsCanvas.width / pointsCanvas.clientWidth;
  const width = pointsCanvas.clientWidth;
  const height = pointsCanvas.clientHeight;
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) * .485;
  markerContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  markerContext.clearRect(0, 0, width, height);

  countries.forEach((country) => {
    if (!country.coordinates) return;
    const position = projectLocation(country);
    if (position.z <= 0.015) return;
    const x = centerX + position.x * radius;
    const y = centerY - position.y * radius;
    const highlighted = country === selectedCountry || country === hoveredCountry;
    markerContext.beginPath();
    markerContext.arc(x, y, highlighted ? 3.8 : 1.65, 0, Math.PI * 2);
    markerContext.fillStyle = highlighted ? "#d95d39" : "rgba(242, 247, 237, .9)";
    markerContext.fill();
    if (highlighted) {
      markerContext.beginPath();
      markerContext.arc(x, y, 7, 0, Math.PI * 2);
      markerContext.strokeStyle = "rgba(255,255,255,.92)";
      markerContext.lineWidth = 1.5;
      markerContext.stroke();
    }
  });

}

function drawEarthFrame() {
  if (!gl || !earthProgram) return;
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(earthProgram);
  gl.uniform1f(gl.getUniformLocation(earthProgram, "uRotation"), currentRotation);
  gl.uniform1f(gl.getUniformLocation(earthProgram, "uTilt"), currentTilt);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, earthTexture);
  gl.uniform1i(gl.getUniformLocation(earthProgram, "uDayTexture"), 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, landMaskTexture);
  gl.uniform1i(gl.getUniformLocation(earthProgram, "uLandMaskTexture"), 1);
  gl.uniform1i(gl.getUniformLocation(earthProgram, "uHasLandMask"), Number(Boolean(landMaskTexture)));
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, nightTexture);
  gl.uniform1i(gl.getUniformLocation(earthProgram, "uNightTexture"), 2);
  gl.uniform1i(gl.getUniformLocation(earthProgram, "uHasSatellite"), Number(earthHasSatellite));
  gl.uniform1i(gl.getUniformLocation(earthProgram, "uHasNightLights"), Number(Boolean(nightTexture)));
  gl.uniform1f(gl.getUniformLocation(earthProgram, "uCloudOffset"), cloudOffset);
  gl.drawElements(gl.TRIANGLES, 48 * 96 * 6, gl.UNSIGNED_SHORT, 0);
  drawEarthPoints();
}

function renderEarth(now) {
  const deltaSeconds = Math.min((now - (renderEarth.lastFrame || now)) / 1000, .05);
  if (globeMode === "rotating") {
    currentRotation += (Math.PI * 2 / 94) * deltaSeconds;
  } else if (globeMode === "targeting") {
    const progress = Math.min((now - transitionStarted) / 1400, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const delta = Math.atan2(Math.sin(rotationTarget - rotationStart), Math.cos(rotationTarget - rotationStart));
    currentRotation = rotationStart + delta * eased;
    currentTilt = tiltStart + (tiltTarget - tiltStart) * eased;
    if (progress === 1) {
      currentRotation = rotationTarget;
      currentTilt = tiltTarget;
      globeMode = "paused";
      updateMotionButton();
    }
  }
  cloudOffset = (cloudOffset + deltaSeconds * .002) % 1;
  renderEarth.lastFrame = now;
  drawEarthFrame();
  if (globeMode !== "paused") animationFrame = requestAnimationFrame(renderEarth);
  else animationFrame = 0;
}

function startEarthAnimation() {
  if (!animationFrame) animationFrame = requestAnimationFrame(renderEarth);
}

function selectEarthLocation(country) {
  if (!country?.coordinates) return;
  selectedCountry = country;
  hoveredCountry = null;
  showEarthLocation(country);
  const longitude = country.coordinates[1] * Math.PI / 180;
  const latitude = country.coordinates[0] * Math.PI / 180;
  rotationStart = currentRotation;
  tiltStart = currentTilt;
  rotationTarget = -longitude;
  tiltTarget = latitude;
  transitionStarted = performance.now();
  globeMode = reducedMotionPreference ? "paused" : "targeting";
  updateMotionButton();
  if (reducedMotionPreference) {
    currentRotation = rotationTarget;
    currentTilt = tiltTarget;
  }
  drawEarthFrame();
  if (!reducedMotionPreference) startEarthAnimation();
}

function alignEarthNorth() {
  rotationStart = currentRotation;
  tiltStart = currentTilt;
  rotationTarget = currentRotation;
  tiltTarget = 0;
  transitionStarted = performance.now();
  globeMode = reducedMotionPreference ? "paused" : "targeting";
  if (reducedMotionPreference) currentTilt = 0;
  updateMotionButton();
  drawEarthFrame();
  if (!reducedMotionPreference) startEarthAnimation();
}

function resizeEarth() {
  if (!gl || !markerContext) return;
  const bounds = earthCanvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2, 2048 / Math.max(bounds.width, bounds.height));
  const width = Math.max(1, Math.round(bounds.width * pixelRatio));
  const height = Math.max(1, Math.round(bounds.height * pixelRatio));
  if (earthCanvas.width !== width || earthCanvas.height !== height) {
    earthCanvas.width = width;
    earthCanvas.height = height;
    pointsCanvas.width = width;
    pointsCanvas.height = height;
    gl.viewport(0, 0, width, height);
    drawEarthFrame();
  }
}

function createShader(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Earth shader compilation failed: ${message}`);
  }
  return shader;
}

function uploadEarthTexture(source) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function loadEarthImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load Earth imagery: ${url}`));
    image.src = url;
  });
}

function getWeatherDescription(code) {
  if (code === 0) return "Clear";
  if ([1, 2].includes(code)) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Variable";
}

function formatWeatherDate(dateString) {
  return new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric" })
    .format(new Date(`${dateString}T12:00:00`));
}

function updateWeatherForecastStatus(message, isError = false) {
  const status = document.getElementById("weather-forecast-status");
  status.textContent = message;
  status.dataset.error = String(isError);
}

async function loadWeatherForecast(latitude, longitude, placeName) {
  const requestId = ++weatherForecastRequest;
  updateWeatherForecastStatus(`Loading forecast for ${placeName}…`);
  document.getElementById("weather-forecast-current").hidden = true;
  document.getElementById("weather-forecast-days").replaceChildren();
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&temperature_unit=celsius&wind_speed_unit=kmh&precipitation_unit=mm&forecast_days=5&timezone=auto`;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Forecast request failed (${response.status})`);
    const forecast = await response.json();
    if (requestId !== weatherForecastRequest) return;
    const current = forecast.current;
    const currentPanel = document.getElementById("weather-forecast-current");
    currentPanel.hidden = false;
    currentPanel.innerHTML = `
      <div class="weather-current-summary">
        <strong class="weather-current-temp">${Math.round(current.temperature_2m)}°</strong>
        <span class="weather-current-description">${getWeatherDescription(current.weather_code)} · feels like ${Math.round(current.apparent_temperature)}°</span>
      </div>
      <div class="weather-current-metrics">
        <div><strong>${Math.round(current.relative_humidity_2m)}%</strong><span>Humidity</span></div>
        <div><strong>${Math.round(current.wind_speed_10m)} km/h</strong><span>Wind</span></div>
        <div><strong>${current.precipitation} mm</strong><span>Precipitation</span></div>
      </div>`;
    const days = document.getElementById("weather-forecast-days");
    const fragment = document.createDocumentFragment();
    forecast.daily.time.forEach((date, index) => {
      const day = document.createElement("article");
      day.className = "weather-day";
      day.innerHTML = `<strong>${formatWeatherDate(date)}</strong><span>${getWeatherDescription(forecast.daily.weather_code[index])}</span><span class="weather-day-temp">${Math.round(forecast.daily.temperature_2m_max[index])}° / ${Math.round(forecast.daily.temperature_2m_min[index])}°</span><span>${forecast.daily.precipitation_probability_max[index]}% rain</span>`;
      fragment.appendChild(day);
    });
    days.replaceChildren(fragment);
    updateWeatherForecastStatus(`${placeName} · 5-day forecast`);
    document.getElementById("weather-forecast-updated").textContent =
      `Live data · ${new Date(forecast.current.time).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · Open-Meteo`;
  } catch (error) {
    if (requestId !== weatherForecastRequest) return;
    console.error("Weather forecast could not be loaded:", error);
    updateWeatherForecastStatus("Forecast unavailable. Check your connection and try again.", true);
  }

}

function refreshSelectedWeatherForecast() {
  const select = document.getElementById("weather-location");
  if (!select.value) return;
  const option = select.options[select.selectedIndex];
  const [latitude, longitude] = select.value.split(",").map(Number);
  loadWeatherForecast(latitude, longitude, option.dataset.placeName);
}

function startWeatherAutoRefresh() {
  clearInterval(weatherForecastTimer);
  weatherForecastTimer = setInterval(refreshSelectedWeatherForecast, 5 * 60 * 1000);
}

function stopWeatherAutoRefresh() {
  clearInterval(weatherForecastTimer);
  weatherForecastTimer = 0;
}

function populateWeatherLocations() {
  const select = document.getElementById("weather-location");
  const places = countries
    .filter((country) => country.coordinates)
    .sort((a, b) => a.name.localeCompare(b.name));
  const fragment = document.createDocumentFragment();
  places.forEach((country) => {
    const option = document.createElement("option");
    option.value = `${country.coordinates[0]},${country.coordinates[1]}`;
    option.textContent = `${country.name} · ${country.capital || "Country center"}`;
    option.dataset.placeName = country.name;
    fragment.appendChild(option);
  });
  select.replaceChildren(fragment);
  select.disabled = false;
  select.addEventListener("change", () => {
    const option = select.options[select.selectedIndex];
    const [latitude, longitude] = select.value.split(",").map(Number);
    weatherGlobeLatitude = latitude * Math.PI / 180;
    weatherGlobeLongitude = longitude * Math.PI / 180;
    weatherGlobeRotation = -weatherGlobeLongitude;
    weatherGlobeTilt = weatherGlobeLatitude;
    drawWeatherGlobe();
    loadWeatherForecast(latitude, longitude, option.dataset.placeName);
  });
  if (places.length) {
    const [latitude, longitude] = places[0].coordinates;
    weatherGlobeLatitude = latitude * Math.PI / 180;
    weatherGlobeLongitude = longitude * Math.PI / 180;
    weatherGlobeRotation = -weatherGlobeLongitude;
    weatherGlobeTilt = weatherGlobeLatitude;
    loadWeatherForecast(latitude, longitude, places[0].name);
  }
}

function drawWeatherGlobe() {
  const canvas = document.getElementById("weather-renderer");
  const context = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  if (!width || !height) return;
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) * .47;
  context.clearRect(0, 0, width, height);
  const output = context.createImageData(width, height);
  const pixels = output.data;
  const source = weatherGlobeSource;
  const sourceWidth = source?.width || 2048;
  const sourceHeight = source?.height || 1024;
  const sourcePixels = weatherGlobePixels;
  const cosTilt = Math.cos(weatherGlobeTilt);
  const sinTilt = Math.sin(weatherGlobeTilt);
  for (let y = 0; y < height; y += 1) {
    const relativeY = (centerY - y) / radius;
    for (let x = 0; x < width; x += 1) {
      const relativeX = (x - centerX) / radius;
      const distanceSquared = relativeX * relativeX + relativeY * relativeY;
      const pixelIndex = (y * width + x) * 4;
      if (distanceSquared > 1) {
        pixels[pixelIndex + 3] = 0;
        continue;
      }
      const depth = Math.sqrt(1 - distanceSquared);
      const latitude = Math.asin(relativeY * cosTilt + depth * sinTilt);
      const longitude = Math.atan2(relativeX, depth * cosTilt - relativeY * sinTilt) - weatherGlobeRotation;
      const sourceX = Math.floor(((longitude + Math.PI) / (Math.PI * 2)) * sourceWidth) % sourceWidth;
      const sourceY = Math.floor((Math.PI / 2 - latitude) / Math.PI * sourceHeight);
      const sourceIndex = sourcePixels
        ? (Math.max(0, Math.min(sourceHeight - 1, sourceY)) * sourceWidth + (sourceX < 0 ? sourceX + sourceWidth : sourceX)) * 4
        : -1;
      let red = 7;
      let green = 29;
      let blue = 61;
      if (sourceIndex >= 0) {
        red = sourcePixels[sourceIndex];
        green = sourcePixels[sourceIndex + 1];
        blue = sourcePixels[sourceIndex + 2];
      }
      const light = Math.max(-0.2, relativeX * -0.42 + relativeY * 0.46 + depth * 0.78);
      const illumination = .32 + .73 * Math.max(0, Math.min(1, (light + .2) / .72));
      const edge = Math.pow(1 - depth, 2.7);
      pixels[pixelIndex] = Math.min(255, red * illumination + 28 * edge);
      pixels[pixelIndex + 1] = Math.min(255, green * illumination + 73 * edge);
      pixels[pixelIndex + 2] = Math.min(255, blue * illumination + 140 * edge);
      pixels[pixelIndex + 3] = 255;
    }
  }
  context.putImageData(output, 0, 0);

  if (weatherGlobeLatitude !== null && weatherGlobeLongitude !== null) {
    const cosLatitude = Math.cos(weatherGlobeLatitude);
    const rotatedLongitude = weatherGlobeLongitude + weatherGlobeRotation;
    const depth = cosLatitude * Math.cos(rotatedLongitude);
    const horizontal = cosLatitude * Math.sin(rotatedLongitude);
    const vertical = Math.sin(weatherGlobeLatitude);
    const x = horizontal;
    const y = vertical * cosTilt - depth * sinTilt;
    const facing = vertical * sinTilt + depth * cosTilt;
    if (facing > .015) {
      const markerX = centerX + x * radius;
      const markerY = centerY - y * radius;
      const markerRadius = Math.max(6, Math.min(width, height) * .018);
      context.save();
      context.translate(markerX, markerY);
      context.beginPath();
      context.arc(0, 0, markerRadius * 1.7, 0, Math.PI * 2);
      context.strokeStyle = "rgba(255,255,255,.92)";
      context.lineWidth = Math.max(1.5, markerRadius * .22);
      context.stroke();
      context.beginPath();
      context.arc(0, 0, markerRadius, 0, Math.PI * 2);
      context.fillStyle = "#d95d39";
      context.fill();
      context.beginPath();
      context.arc(0, 0, markerRadius * .35, 0, Math.PI * 2);
      context.fillStyle = "#fff";
      context.fill();
      context.restore();
    }
  }
}

function resizeWeatherGlobe() {
  const canvas = document.getElementById("weather-renderer");
  const bounds = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(bounds.width * ratio));
  canvas.height = Math.max(1, Math.round(bounds.height * ratio));
  drawWeatherGlobe();
}

function animateWeatherGlobe(now) {
  const deltaSeconds = Math.min((now - (animateWeatherGlobe.lastFrame || now)) / 1000, .05);
  weatherGlobeRotation += (Math.PI * 2 / 94) * deltaSeconds;
  animateWeatherGlobe.lastFrame = now;
  drawWeatherGlobe();
  weatherGlobeFrame = requestAnimationFrame(animateWeatherGlobe);
}

async function loadWeatherSatelliteData() {
  const status = document.getElementById("weather-data-status");
  status.textContent = "Loading NASA satellite precipitation…";
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - 2);
  const time = date.toISOString().slice(0, 10);
  const url = `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?service=WMS&request=GetMap&version=1.1.1&layers=IMERG_Precipitation_Rate&styles=&srs=EPSG:4326&bbox=-180,-90,180,90&width=2048&height=1024&format=image/png&time=${time}`;
  try {
    const image = await loadEarthImage(url);
    weatherGlobeImage = image;
    weatherGlobeSource = document.createElement("canvas");
    weatherGlobeSource.width = 2048;
    weatherGlobeSource.height = 1024;
    const sourceContext = weatherGlobeSource.getContext("2d", { willReadFrequently: true });
    sourceContext.drawImage(image, 0, 0, 2048, 1024);
    weatherGlobePixels = sourceContext.getImageData(0, 0, 2048, 1024).data;
    drawWeatherGlobe();
    status.textContent = `NASA GPM IMERG precipitation · ${time}`;
  } catch (error) {
    console.error("Satellite precipitation imagery could not be loaded:", error);
    status.textContent = "Satellite imagery unavailable. Forecast data remains available.";
  }
}

function openWeatherView() {
  const modal = document.getElementById("weather-modal");
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  resizeWeatherGlobe();
  loadWeatherSatelliteData();
  refreshSelectedWeatherForecast();
  startWeatherAutoRefresh();
  if (!weatherGlobeFrame) weatherGlobeFrame = requestAnimationFrame(animateWeatherGlobe);
  document.querySelector(".weather-dialog").focus();
}

function closeWeatherView() {
  document.getElementById("weather-modal").hidden = true;
  document.body.style.overflow = "";
  cancelAnimationFrame(weatherGlobeFrame);
  weatherGlobeFrame = 0;
  stopWeatherAutoRefresh();
  document.getElementById("weather-open").focus();
}

async function loadCountryBoundaryMeshes() {
  const [response, topojson] = await Promise.all([
    fetch("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json"),
    import("https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm")
  ]);
  if (!response.ok) throw new Error(`Country boundary request failed (${response.status})`);
  const topology = await response.json();
  return {
    internal: topojson.mesh(topology, topology.objects.countries, (a, b) => a !== b).coordinates,
    coast: topojson.mesh(topology, topology.objects.countries, (a, b) => a === b).coordinates,
    land: topojson.feature(topology, topology.objects.countries).features
  };
}

function drawLandRing(context, ring, width, height, wrapOffset) {
  if (!ring.length) return;
  let previousLongitude = ring[0][0];
  context.moveTo((previousLongitude + 180) * width / 360 + wrapOffset, (90 - ring[0][1]) * height / 180);
  ring.slice(1).forEach(([longitude, latitude]) => {
    while (longitude - previousLongitude > 180) longitude -= 360;
    while (longitude - previousLongitude < -180) longitude += 360;
    context.lineTo((longitude + 180) * width / 360 + wrapOffset, (90 - latitude) * height / 180);
    previousLongitude = longitude;
  });
  context.closePath();
}

function drawLandFeatures(context, features, width, height) {
  context.fillStyle = "#fff";
  features.forEach((feature) => {
    const polygons = feature.geometry.type === "Polygon"
      ? [feature.geometry.coordinates]
      : feature.geometry.coordinates;
    polygons.forEach((rings) => {
      [-width, 0, width].forEach((wrapOffset) => {
        context.beginPath();
        rings.forEach((ring) => drawLandRing(context, ring, width, height, wrapOffset));
        context.fill("evenodd");
      });
    });
  });
}

function drawAntarcticaCap(context, width, height, fillStyle) {
  const coastline = [
    [0, .90], [.06, .91], [.12, .895], [.18, .90], [.24, .91], [.29, .89],
    [.32, .86], [.34, .84], [.36, .86], [.39, .89], [.45, .91], [.51, .90],
    [.58, .91], [.64, .89], [.70, .90], [.76, .89], [.82, .90], [.88, .885],
    [.94, .90], [1, .89]
  ];
  context.beginPath();
  context.moveTo(coastline[0][0] * width, coastline[0][1] * height);
  for (let index = 1; index < coastline.length; index += 1) {
    const [x, y] = coastline[index];
    const [nextX, nextY] = coastline[Math.min(index + 1, coastline.length - 1)];
    context.quadraticCurveTo(
      x * width,
      y * height,
      (x + nextX) * width / 2,
      (y + nextY) * height / 2
    );
  }
  context.lineTo(width, height);
  context.lineTo(0, height);
  context.closePath();
  context.fillStyle = fillStyle;
  context.fill();
}

function strokeMapLines(context, lines, width, height) {
  context.beginPath();
  lines.forEach((line) => {
    let previousLongitude = null;
    line.forEach(([longitude, latitude]) => {
      const x = (longitude + 180) * width / 360;
      const y = (90 - latitude) * height / 180;
      if (previousLongitude !== null && Math.abs(longitude - previousLongitude) > 180) {
        context.stroke();
        context.beginPath();
        context.moveTo(x, y);
      } else if (previousLongitude === null) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
      previousLongitude = longitude;
    });
  });
  context.stroke();
}

function buildDetailedDayMap(fallbackMap, boundaries, satelliteImage) {
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.drawImage(satelliteImage || fallbackMap, 0, 0, width, height);
  const antarcticaGradient = context.createLinearGradient(0, height * .84, 0, height);
  antarcticaGradient.addColorStop(0, "#e9eff1");
  antarcticaGradient.addColorStop(1, "#cbd8de");
  drawAntarcticaCap(context, width, height, antarcticaGradient);
  if (!boundaries) return canvas;

  context.strokeStyle = "rgba(230, 241, 252, .06)";
  context.lineWidth = 1.2;
  for (let longitude = -165; longitude <= 180; longitude += 15) {
    const x = (longitude + 180) * width / 360;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let latitude = -75; latitude <= 75; latitude += 15) {
    const y = (90 - latitude) * height / 180;
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  context.strokeStyle = "rgba(245, 249, 255, .62)";
  context.lineWidth = 1.8;
  strokeMapLines(context, boundaries.internal, width, height);
  context.save();
  context.strokeStyle = "rgba(230, 243, 252, .68)";
  context.lineWidth = 2.2;
  strokeMapLines(context, boundaries.coast, width, height);
  context.restore();
  return canvas;
}

function buildLandMask(fallbackMap, boundaries) {
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (boundaries) drawLandFeatures(context, boundaries.land, width, height);
  else context.drawImage(fallbackMap, 0, 0, width, height);
  drawAntarcticaCap(context, width, height, "#fff");
  return canvas;
}

function loadDetailedEarthTexture(fallbackMap) {
  const boundaries = loadCountryBoundaryMeshes().catch((error) => {
    console.error("Detailed country borders could not be loaded:", error);
    return null;
  });
  const nightLights = loadEarthImage(earthNightLightsUrl).catch((error) => {
    console.warn("Night-light imagery could not be loaded:", error);
    return null;
  });
  const imagery = loadEarthImage(earthImageryUrl).catch((error) => {
    console.warn("Satellite imagery could not be loaded; using the atlas map instead:", error);
    return null;
  });
  Promise.all([boundaries, imagery, nightLights])
    .then(([mapBoundaries, satelliteImage, nightLightImage]) => {
      earthTexture = uploadEarthTexture(buildDetailedDayMap(
        fallbackMap,
        mapBoundaries,
        satelliteImage
      ));
      landMaskTexture = uploadEarthTexture(buildLandMask(fallbackMap, mapBoundaries));
      nightTexture = nightLightImage ? uploadEarthTexture(nightLightImage) : null;
      earthHasSatellite = Boolean(satelliteImage);
      drawEarthFrame();
    })
    .catch((error) => console.error("Earth imagery could not be assembled:", error));
}

function initializeEarth() {
  gl = earthCanvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) {
    console.error("WebGL is unavailable; the 3D Earth could not be initialized.");
    document.getElementById("earth-location-capital").textContent = "This browser does not support the interactive globe.";
    return;
  }
  markerContext = pointsCanvas.getContext("2d");
  const vertexShader = createShader(gl.VERTEX_SHADER, `
    attribute vec3 aPosition;
    attribute vec2 aUv;
    uniform float uRotation;
    uniform float uTilt;
    varying vec2 vUv;
    varying vec3 vSurface;
    varying vec3 vGlobePosition;
    void main() {
      float c = cos(uRotation);
      float s = sin(uRotation);
      vec3 longitudePoint = vec3(c * aPosition.x + s * aPosition.z, aPosition.y, -s * aPosition.x + c * aPosition.z);
      vec3 point = vec3(
        longitudePoint.x,
        cos(uTilt) * longitudePoint.y - sin(uTilt) * longitudePoint.z,
        sin(uTilt) * longitudePoint.y + cos(uTilt) * longitudePoint.z
      );
      vSurface = point;
      vGlobePosition = aPosition;
      vUv = aUv;
      gl_Position = vec4(point.xy, 0.0, 1.0);
    }
  `);
  const fragmentShader = createShader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D uDayTexture;
    uniform sampler2D uLandMaskTexture;
    uniform sampler2D uNightTexture;
    uniform float uCloudOffset;
    uniform int uHasLandMask;
    uniform int uHasSatellite;
    uniform int uHasNightLights;
    varying vec2 vUv;
    varying vec3 vSurface;
    varying vec3 vGlobePosition;
    float hash(vec3 point) {
      return fract(sin(dot(point, vec3(127.1, 311.7, 74.7))) * 43758.5453);
    }
    float noise(vec3 point) {
      vec3 cell = floor(point);
      vec3 blend = fract(point);
      blend = blend * blend * (3.0 - 2.0 * blend);
      float a = hash(cell);
      float b = hash(cell + vec3(1.0, 0.0, 0.0));
      float c = hash(cell + vec3(0.0, 1.0, 0.0));
      float d = hash(cell + vec3(1.0, 1.0, 0.0));
      float e = hash(cell + vec3(0.0, 0.0, 1.0));
      float f = hash(cell + vec3(1.0, 0.0, 1.0));
      float g = hash(cell + vec3(0.0, 1.0, 1.0));
      float h = hash(cell + vec3(1.0, 1.0, 1.0));
      return mix(
        mix(mix(a, b, blend.x), mix(c, d, blend.x), blend.y),
        mix(mix(e, f, blend.x), mix(g, h, blend.x), blend.y),
        blend.z
      );
    }
    void main() {
      if (vSurface.z <= 0.0) discard;
      vec3 normal = normalize(vSurface);
      vec3 lightDirection = normalize(vec3(-0.42, 0.52, 1.0));
      float sun = dot(normal, lightDirection);
      float daylight = smoothstep(-0.16, 0.24, sun);
      vec4 mapColor = texture2D(uDayTexture, vUv);
      float land = uHasLandMask == 1
        ? smoothstep(0.35, 0.82, texture2D(uLandMaskTexture, vUv).a)
        : smoothstep(0.35, 0.82, mapColor.a);
      vec3 ocean = vec3(0.008, 0.052, 0.11);
      vec3 dayColor = mix(ocean, mapColor.rgb, land);
      vec3 nightColor = mix(vec3(0.002, 0.008, 0.021), vec3(0.012, 0.04, 0.064), land);
      if (uHasSatellite == 1) {
        dayColor = mix(ocean, mapColor.rgb, land);
        nightColor = mix(vec3(0.001, 0.006, 0.02), mapColor.rgb * 0.16, land);
        if (uHasNightLights == 1) {
          vec3 lights = texture2D(uNightTexture, vUv).rgb;
          nightColor += lights * vec3(1.0, 0.57, 0.25) * 2.5;
        }
      }
      dayColor *= 0.44 + 0.74 * max(sun, 0.0);
      vec3 color = mix(nightColor, dayColor, daylight);
      vec3 cloudPoint = normalize(vGlobePosition + vec3(uCloudOffset * 0.4, 0.0, 0.0));
      float clouds = noise(cloudPoint * 7.0) * 0.58 + noise(cloudPoint * 14.0) * 0.29 + noise(cloudPoint * 28.0) * 0.13;
      clouds = smoothstep(0.59, 0.72, clouds);
      color = mix(color, vec3(0.82, 0.88, 0.95), clouds * (0.18 + 0.05 * daylight));
      float oceanGlint = pow(max(dot(reflect(-lightDirection, normal), vec3(0.0, 0.0, 1.0)), 0.0), 24.0);
      color += vec3(0.13, 0.39, 0.66) * oceanGlint * (1.0 - land) * daylight * 0.32;
      float atmosphere = pow(1.0 - max(vSurface.z, 0.0), 2.8);
      color += vec3(0.12, 0.43, 0.83) * atmosphere * 0.24;
      gl_FragColor = vec4(color, 1.0);
    }
  `);
  earthProgram = gl.createProgram();
  gl.attachShader(earthProgram, vertexShader);
  gl.attachShader(earthProgram, fragmentShader);
  gl.linkProgram(earthProgram);
  if (!gl.getProgramParameter(earthProgram, gl.LINK_STATUS)) {
    throw new Error(`Earth shader linking failed: ${gl.getProgramInfoLog(earthProgram)}`);
  }
  gl.useProgram(earthProgram);

  const vertices = [];
  const indices = [];
  const longitudeSegments = 96;
  const latitudeSegments = 48;
  for (let row = 0; row <= latitudeSegments; row += 1) {
    const latitude = -Math.PI / 2 + Math.PI * row / latitudeSegments;
    for (let column = 0; column <= longitudeSegments; column += 1) {
      const longitude = -Math.PI + Math.PI * 2 * column / longitudeSegments;
      const cosLatitude = Math.cos(latitude);
      vertices.push(
        cosLatitude * Math.sin(longitude),
        Math.sin(latitude),
        cosLatitude * Math.cos(longitude),
        column / longitudeSegments,
        row / latitudeSegments
      );
    }
  }
  for (let row = 0; row < latitudeSegments; row += 1) {
    for (let column = 0; column < longitudeSegments; column += 1) {
      const topLeft = row * (longitudeSegments + 1) + column;
      const bottomLeft = topLeft + longitudeSegments + 1;
      indices.push(topLeft, bottomLeft, topLeft + 1, bottomLeft, bottomLeft + 1, topLeft + 1);
    }
  }
  const vertexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  const positionAttribute = gl.getAttribLocation(earthProgram, "aPosition");
  const uvAttribute = gl.getAttribLocation(earthProgram, "aUv");
  gl.enableVertexAttribArray(positionAttribute);
  gl.vertexAttribPointer(positionAttribute, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(uvAttribute);
  gl.vertexAttribPointer(uvAttribute, 2, gl.FLOAT, false, 20, 12);
  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const textureSvg = earthMapTemplate.cloneNode(true);
  textureSvg.setAttribute("width", "1024");
  textureSvg.setAttribute("height", "512");
  const textureImage = new Image();
  const textureUrl = URL.createObjectURL(new Blob(
    [new XMLSerializer().serializeToString(textureSvg)],
    { type: "image/svg+xml;charset=utf-8" }
  ));
  textureImage.onload = () => {
    const textureCanvas = document.createElement("canvas");
    textureCanvas.width = 1024;
    textureCanvas.height = 512;
    textureCanvas.getContext("2d").drawImage(textureImage, 0, 0, 1024, 512);
    earthTexture = uploadEarthTexture(textureCanvas);
    URL.revokeObjectURL(textureUrl);
    loadDetailedEarthTexture(textureCanvas);
    startEarthAnimation();
  };
  textureImage.onerror = () => {
    URL.revokeObjectURL(textureUrl);
    console.error("The Earth map texture could not be loaded.");
  };
  textureImage.src = textureUrl;
  markerContext = pointsCanvas.getContext("2d");
  resizeEarth();
  window.addEventListener("resize", resizeEarth);
}

function findEarthMarker(pointerX, pointerY) {
  const bounds = earthCanvas.getBoundingClientRect();
  const radius = Math.min(bounds.width, bounds.height) * .485;
  let closest = null;
  let closestDistance = 13;
  countries.forEach((country) => {
    if (!country.coordinates) return;
    const point = projectLocation(country);
    if (point.z <= 0.015) return;
    const x = bounds.width / 2 + point.x * radius;
    const y = bounds.height / 2 - point.y * radius;
    const distance = Math.hypot(pointerX - x, pointerY - y);
    if (distance < closestDistance) {
      closest = country;
      closestDistance = distance;
    }
  });
  return closest;
}

function renderCountries() {
  const term = search.value.trim().toLocaleLowerCase();
  const visibleCountries = countries
    .filter((country) => {
      const searchable = `${country.name} ${country.capital} ${country.region} ${country.subregion} ${country.currencies.join(" ")}`.toLocaleLowerCase();
      return searchable.includes(term) && matchesRegion(country);
    })
    .sort((a, b) => {
      if (sort.value === "capital") return a.capital.localeCompare(b.capital);
      const direction = sort.value === "name-desc" ? -1 : 1;
      return direction * a.name.localeCompare(b.name);
    });

  grid.replaceChildren();
  const fragment = document.createDocumentFragment();

  visibleCountries.forEach((country, index) => {
    const card = document.createElement("a");
    card.className = "country-card";
    setProfileLink(card, country);
    card.dataset.countryCode = country.code;
    card.setAttribute("aria-label", `View ${country.name} country details`);
    card.style.setProperty("--card-index", String(Math.min(index, 20)));

    const flag = document.createElement("img");
    flag.className = "country-flag";
    flag.src = country.flagUrl;
    flag.alt = "";
    flag.loading = "lazy";
    flag.width = 48;
    flag.height = 34;
    flag.addEventListener("error", () => {
      const fallback = document.createElement("span");
      fallback.className = "country-flag-fallback";
      fallback.setAttribute("aria-hidden", "true");
      fallback.textContent = country.code;
      flag.replaceWith(fallback);
    }, { once: true });

    const number = document.createElement("span");
    number.className = "country-number";
    number.textContent = String(index + 1).padStart(2, "0");

    const details = document.createElement("span");
    details.className = "country-card-copy";
    const region = document.createElement("span");
    region.className = "country-region";
    region.dataset.region = country.region;
    region.textContent = country.region || "World";
    const name = document.createElement("span");
    name.className = "country-name";
    name.textContent = country.name;
    const capital = document.createElement("span");
    capital.className = "country-capital";
    capital.textContent = country.capital || "Capital not listed";

    const meta = document.createElement("span");
    meta.className = "country-meta";
    const capitalMeta = document.createElement("span");
    capitalMeta.append("Capital", Object.assign(document.createElement("strong"), { textContent: country.capital || "Not listed" }));
    const codeMeta = document.createElement("span");
    codeMeta.append("Country code", Object.assign(document.createElement("strong"), { textContent: country.code }));
    const populationMeta = document.createElement("span");
    populationMeta.append("Population", Object.assign(document.createElement("strong"), {
      textContent: country.population ? numberFormat.format(country.population) : "Reference data"
    }));
    meta.append(capitalMeta, populationMeta, codeMeta);
    details.append(region, name);

    const arrow = document.createElement("span");
    arrow.className = "country-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "↗";

    card.append(number, flag, details, meta, arrow);
    fragment.appendChild(card);
  });

  grid.appendChild(fragment);
  emptyState.hidden = visibleCountries.length > 0;
  resultsLine.textContent = `Showing ${numberFormat.format(visibleCountries.length)} of ${numberFormat.format(countries.length)} places`;
  if (term && visibleCountries.length === 1) selectEarthLocation(visibleCountries[0]);
}

async function loadCountries() {
  loadingState.hidden = false;
  errorState.hidden = true;
  grid.hidden = true;
  totalLabel.textContent = "Loading the world…";
  resultsLine.textContent = "Getting the atlas ready…";

  try {
    countries = await loadCountryData();

    totalLabel.textContent = `${numberFormat.format(countries.length)} places / one world`;
    grid.hidden = false;
    renderCountries();
    populateWeatherLocations();
  } catch (error) {
    console.error("Unable to load country data:", error);
    totalLabel.textContent = "Atlas unavailable";
    resultsLine.textContent = "";
    grid.hidden = true;
    errorState.hidden = false;
  } finally {
    loadingState.hidden = true;
  }
}

search.addEventListener("input", renderCountries);
headerSearch.addEventListener("input", () => {
  search.value = headerSearch.value;
  renderCountries();
});
search.addEventListener("input", () => {
  headerSearch.value = search.value;
});
sort.addEventListener("change", renderCountries);

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedRegion = button.dataset.region;
    filterButtons.forEach((filterButton) => {
      const active = filterButton === button;
      filterButton.classList.toggle("active", active);
      filterButton.setAttribute("aria-pressed", String(active));
    });
    renderCountries();
  });
});

document.getElementById("retry-button").addEventListener("click", loadCountries);

document.getElementById("weather-open").addEventListener("click", openWeatherView);
document.getElementById("weather-close").addEventListener("click", closeWeatherView);
document.getElementById("weather-backdrop").addEventListener("click", closeWeatherView);
document.getElementById("weather-refresh").addEventListener("click", () => {
  loadWeatherSatelliteData();
  refreshSelectedWeatherForecast();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.getElementById("weather-modal").hidden) closeWeatherView();
});

const weatherCanvas = document.getElementById("weather-renderer");
weatherCanvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  weatherGlobeDragging = true;
  weatherGlobePointer = event.pointerId;
  weatherGlobeLastX = event.clientX;
  weatherGlobeLastY = event.clientY;
  weatherCanvas.setPointerCapture(event.pointerId);
  cancelAnimationFrame(weatherGlobeFrame);
  weatherGlobeFrame = 0;
});
weatherCanvas.addEventListener("pointermove", (event) => {
  if (!weatherGlobeDragging || event.pointerId !== weatherGlobePointer) return;
  const bounds = weatherCanvas.getBoundingClientRect();
  weatherGlobeRotation += (event.clientX - weatherGlobeLastX) * Math.PI * 2 / bounds.width;
  weatherGlobeTilt = Math.max(-Math.PI / 2, Math.min(Math.PI / 2,
    weatherGlobeTilt + (event.clientY - weatherGlobeLastY) * Math.PI * 2 / bounds.height));
  weatherGlobeLastX = event.clientX;
  weatherGlobeLastY = event.clientY;
  drawWeatherGlobe();
});
const stopWeatherDrag = (event) => {
  if (event.pointerId !== weatherGlobePointer) return;
  weatherGlobeDragging = false;
  weatherGlobePointer = null;
  animateWeatherGlobe.lastFrame = 0;
  weatherGlobeFrame = requestAnimationFrame(animateWeatherGlobe);
};
weatherCanvas.addEventListener("pointerup", stopWeatherDrag);
weatherCanvas.addEventListener("pointercancel", stopWeatherDrag);
window.addEventListener("resize", resizeWeatherGlobe);
grid.addEventListener("pointerover", (event) => {
  const card = event.target.closest(".country-card");
  if (card && card.contains(event.relatedTarget)) return;
  const country = card && countries.find((item) => item.code === card.dataset.countryCode);
  if (country) selectEarthLocation(country);
});
grid.addEventListener("focusin", (event) => {
  const card = event.target.closest(".country-card");
  const country = card && countries.find((item) => item.code === card.dataset.countryCode);
  if (country) selectEarthLocation(country);
});

const motionToggle = document.getElementById("earth-motion-toggle");
if (reducedMotionPreference) globeMode = "paused";
updateMotionButton();
updateZoomControls();
motionToggle.addEventListener("click", () => {
  globeMode = globeMode === "rotating" ? "paused" : "rotating";
  updateMotionButton();
  startEarthAnimation();
});
document.getElementById("earth-north-toggle").addEventListener("click", alignEarthNorth);
zoomInButton.addEventListener("click", () => setEarthZoom(currentZoom * 1.25));
zoomOutButton.addEventListener("click", () => setEarthZoom(currentZoom / 1.25));
zoomResetButton.addEventListener("click", () => setEarthZoom(MIN_EARTH_ZOOM));
earthGlobe.addEventListener("transitionend", (event) => {
  if (event.propertyName === "transform") resizeEarth();
});

const earthVisual = document.querySelector(".hero-visual");
const fullscreenToggle = document.getElementById("earth-fullscreen-toggle");

function updateFullscreenButton() {
  const fullscreen = document.fullscreenElement === earthVisual;
  fullscreenToggle.setAttribute("aria-pressed", String(fullscreen));
  fullscreenToggle.setAttribute("aria-label", fullscreen ? "Exit full screen globe" : "View globe full screen");
  fullscreenToggle.title = fullscreen ? "Exit full screen" : "View globe full screen";
  fullscreenToggle.querySelector("span").textContent = fullscreen ? "⤡" : "⛶";
}

fullscreenToggle.disabled = !document.fullscreenEnabled || typeof earthVisual.requestFullscreen !== "function";
updateFullscreenButton();
fullscreenToggle.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement === earthVisual) await document.exitFullscreen();
    else await earthVisual.requestFullscreen();
  } catch (error) {
    console.error("The globe could not change full screen mode:", error);
  }
});
document.addEventListener("fullscreenchange", () => {
  updateFullscreenButton();
  requestAnimationFrame(resizeEarth);
});

earthCanvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  isDragging = true;
  dragPointerId = event.pointerId;
  dragLastX = event.clientX;
  dragLastY = event.clientY;
  dragMoved = false;
  globeMode = "paused";
  hoveredCountry = null;
  earthCanvas.setPointerCapture(event.pointerId);
  earthCanvas.style.cursor = "grabbing";
  updateMotionButton();
});
earthCanvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  setEarthZoom(currentZoom * Math.exp(-event.deltaY * .001));
}, { passive: false });
earthCanvas.addEventListener("pointermove", (event) => {
  if (isDragging && event.pointerId === dragPointerId) {
    const bounds = earthCanvas.getBoundingClientRect();
    const deltaX = event.clientX - dragLastX;
    const deltaY = event.clientY - dragLastY;
    dragLastX = event.clientX;
    dragLastY = event.clientY;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 2) dragMoved = true;
    currentRotation += deltaX * Math.PI * 2 / bounds.width;
    currentTilt = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, currentTilt + deltaY * Math.PI * 2 / bounds.height));
    drawEarthFrame();
    return;
  }
  const bounds = earthCanvas.getBoundingClientRect();
  const country = findEarthMarker(event.clientX - bounds.left, event.clientY - bounds.top);
  if (country === hoveredCountry) return;
  hoveredCountry = country;
  earthCanvas.style.cursor = country ? "pointer" : "grab";
  if (country) showEarthLocation(country);
  else if (selectedCountry) showEarthLocation(selectedCountry);
  drawEarthFrame();
});
earthCanvas.addEventListener("pointerup", (event) => {
  if (!isDragging || event.pointerId !== dragPointerId) return;
  const bounds = earthCanvas.getBoundingClientRect();
  isDragging = false;
  dragPointerId = null;
  if (earthCanvas.hasPointerCapture(event.pointerId)) earthCanvas.releasePointerCapture(event.pointerId);
  earthCanvas.style.cursor = "grab";
  if (!dragMoved) {
    const country = findEarthMarker(event.clientX - bounds.left, event.clientY - bounds.top);
    if (country) {
      selectEarthLocation(country);
      return;
    }
  } else {
    hoveredCountry = findEarthMarker(event.clientX - bounds.left, event.clientY - bounds.top);
    if (hoveredCountry) showEarthLocation(hoveredCountry);
    else if (selectedCountry) showEarthLocation(selectedCountry);
  }
  drawEarthFrame();
});
earthCanvas.addEventListener("pointercancel", () => {
  isDragging = false;
  dragPointerId = null;
  earthCanvas.style.cursor = "grab";
  drawEarthFrame();
});
earthCanvas.addEventListener("pointerleave", () => {
  if (isDragging) return;
  hoveredCountry = null;
  earthCanvas.style.cursor = "grab";
  if (selectedCountry) showEarthLocation(selectedCountry);
  else {
    document.getElementById("earth-location-flag").hidden = true;
    document.getElementById("earth-location-region").textContent = "Select a place";
    document.getElementById("earth-location-name").textContent = "Explore the globe";
    document.getElementById("earth-location-capital").textContent = "Drag to rotate, or click a country marker to center it.";
    document.getElementById("earth-location-link").href = "#countries";
    document.getElementById("earth-coordinate").textContent = "LAT 0° · LON 0°";
  }
  drawEarthFrame();
});
  
const themeToggle = document.getElementById("theme-toggle");
const savedTheme = localStorage.getItem("atlas-theme");
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === "dark";
  themeToggle.setAttribute("aria-pressed", String(dark));
  themeToggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0b1120" : "#faf8f5";
}

applyTheme(savedTheme || (prefersDark ? "dark" : "light"));
themeToggle.addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("atlas-theme", nextTheme);
  applyTheme(nextTheme);
});

try {
  initializeEarth();
} catch (error) {
  console.error("Unable to initialize the 3D Earth:", error);
  document.getElementById("earth-location-capital").textContent = "The interactive globe could not be initialized in this browser.";
}

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    search.focus();
  }
});

loadCountries();
