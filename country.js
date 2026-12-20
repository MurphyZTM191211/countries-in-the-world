const queriedCountryCode = new URLSearchParams(window.location.search).get("code")?.toUpperCase();
const countryCode = queriedCountryCode || sessionStorage.getItem("selected-country-code")?.toUpperCase();

if (queriedCountryCode) {
  sessionStorage.setItem("selected-country-code", queriedCountryCode);
  window.history.replaceState({}, "", "country.html");
}
const profile = document.getElementById("country-profile");
const loading = document.getElementById("country-loading");
const errorState = document.getElementById("country-error");
const notFoundState = document.getElementById("country-not-found");
const landscapePalettes = {
  Africa: [
    { sky: "#f8c77c", sun: "#fff0a6", far: "#ba8058", middle: "#d49560", near: "#5c8055", accent: "#f1d88c" },
    { sky: "#a7d5cf", sun: "#ffe394", far: "#758976", middle: "#719d6a", near: "#426c50", accent: "#f3dc9c" }
  ],
  Americas: [
    { sky: "#95d4e5", sun: "#ffe493", far: "#698b98", middle: "#6d9d82", near: "#3d735b", accent: "#f0d48a" },
    { sky: "#b8c5ed", sun: "#ffe39b", far: "#7279a5", middle: "#719a86", near: "#476e68", accent: "#e6ce91" }
  ],
  Asia: [
    { sky: "#a9dce6", sun: "#ffe79c", far: "#708da4", middle: "#79a875", near: "#436c58", accent: "#f0d58b" },
    { sky: "#f2c99e", sun: "#fff0ae", far: "#9b806f", middle: "#a5a16d", near: "#657859", accent: "#f5dfa1" }
  ],
  Europe: [
    { sky: "#a7d8e6", sun: "#ffe9a8", far: "#7f96a0", middle: "#7da88d", near: "#527867", accent: "#f2d89a" },
    { sky: "#c3c9e9", sun: "#ffe3a2", far: "#7984a1", middle: "#879d91", near: "#5c786c", accent: "#f0dbad" }
  ],
  Oceania: [
    { sky: "#82d6df", sun: "#ffe99f", far: "#578c91", middle: "#45aaa5", near: "#267577", accent: "#f4dc9b" },
    { sky: "#f3cc91", sun: "#fff0a6", far: "#a47c59", middle: "#559c99", near: "#367f77", accent: "#f2d486" }
  ],
  Other: [
    { sky: "#b4d7da", sun: "#ffe79d", far: "#788e91", middle: "#76a18a", near: "#4a7565", accent: "#f0d991" }
  ]
};

const landscapeThemes = {
  AD: "alpine", AF: "alpine", AM: "alpine", AT: "alpine", BT: "alpine", CH: "alpine", KG: "alpine", NP: "alpine", TJ: "alpine",
  AE: "desert", BH: "desert", DZ: "desert", EG: "desert", IQ: "desert", JO: "desert", KW: "desert", LY: "desert", MA: "desert", MR: "desert", NE: "desert", OM: "desert", QA: "desert", SA: "desert", SD: "desert", TN: "desert",
  BD: "delta", KH: "delta", MM: "delta", VN: "delta",
  BR: "forest", CD: "forest", CG: "forest", CO: "forest", GA: "forest", ID: "forest", MY: "forest", SR: "forest",
  IS: "fjord", NO: "fjord", NZ: "fjord",
  AU: "outback", BW: "outback", NA: "outback",
  BE: "lowland", DK: "lowland", NL: "lowland",
  BO: "highland", CL: "highland", EC: "highland", ET: "highland", PE: "highland",
  FJ: "islands", KI: "islands", MH: "islands", MV: "islands", NR: "islands", PW: "islands", SC: "islands", SB: "islands", TO: "islands", TV: "islands", VU: "islands", WS: "islands",
  GR: "coast", HR: "coast", IT: "coast", PT: "coast",
  KE: "savanna", RW: "savanna", TZ: "savanna", UG: "savanna", ZA: "savanna", ZM: "savanna", ZW: "savanna",
  CN: "terraces", JP: "terraces", PH: "terraces"
};

function appendListItems(list, values, emptyText) {
  list.replaceChildren();
  const items = values.length ? values : [emptyText];

  items.forEach((value) => {
    const item = document.createElement("li");
    item.textContent = value;
    list.appendChild(item);
  });
}

async function findCountryPhoto(country, topic) {
  const searchTerms = [
    `${country.name} ${topic}`,
    `${country.capital} ${topic}`,
    country.name
  ];
  const excludedTerms = ["postmark", "stamp", "map", "flag", "coat of arms", "location map"];

  for (const search of searchTerms) {
    const parameters = new URLSearchParams({
      action: "query",
      generator: "search",
      gsrsearch: `${search} -postmark -stamp -map -flag -coat_of_arms`,
      gsrnamespace: "6",
      gsrlimit: "30",
      prop: "imageinfo",
      iiprop: "url|mime",
      iiurlwidth: "1200",
      format: "json",
      origin: "*"
    });
    const response = await fetch(`https://commons.wikimedia.org/w/api.php?${parameters}`);
    if (!response.ok) throw new Error(`Country photo request failed (${response.status})`);
    const data = await response.json();
    const pages = Object.values(data.query?.pages || {});
    const photo = pages.find((page) => {
      const image = page.imageinfo?.[0];
      const title = page.title?.toLocaleLowerCase() || "";
      return image?.mime?.startsWith("image/")
        && image.mime !== "image/svg+xml"
        && image.thumburl
        && !excludedTerms.some((term) => title.includes(term));
    });
    if (photo) return photo.imageinfo[0].thumburl;
  }
  return null;
}

function applyPostcardPhoto(image, countryName, topic, url) {
  image.alt = `${topic} in ${countryName}`;
  if (!url) {
    image.hidden = true;
    return;
  }
  image.src = url;
  image.onerror = () => {
    image.hidden = true;
  };
}

async function loadCountryPostcards(country) {
  const topics = [
    ["postcard-nature", "landscape"],
    ["postcard-place", "architecture"],
    ["postcard-culture", "culture"]
  ];
  const fallback = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(getCountryLandscape(country))}`;
  const photos = await Promise.all(topics.map(async ([id, topic]) => {
    try {
      return [id, await findCountryPhoto(country, topic)];
    } catch (error) {
      console.warn(`A ${topic} postcard could not be loaded:`, error);
      return [id, null];
    }
  }));

  photos.forEach(([id, url]) => {
    const image = document.getElementById(id);
    applyPostcardPhoto(image, country.name, id.replace("postcard-", ""), url || fallback);
  });
}

function setNeighborLink(link, country, label) {
  if (!country) {
    link.hidden = true;
    return;
  }

  link.hidden = false;
  link.href = "country.html";
  link.addEventListener("click", () => {
    sessionStorage.setItem("selected-country-code", country.code);
  });
  link.querySelector("strong").textContent = country.name;
  link.setAttribute("aria-label", `${label}: ${country.name}`);
}

function getCountryLandscape(country) {
  const [firstCode, secondCode] = country.code;
  const seed = firstCode.charCodeAt(0) * 257 + secondCode.charCodeAt(0) * 17;
  const palettes = landscapePalettes[country.region] || landscapePalettes.Other;
  const palette = palettes[seed % palettes.length];
  const fallbackThemes = ["alpine", "coast", "desert", "forest", "lowland", "savanna", "islands"];
  const theme = landscapeThemes[country.code] || fallbackThemes[seed % fallbackThemes.length];
  const sunX = 180 + (seed % 800);
  const sunY = 84 + (seed % 70);

  function ridgePath(baseY, height, offset) {
    let path = `M0 ${baseY}`;
    for (let x = 0; x < 1200; x += 150) {
      const peak = baseY - 35 - ((seed * (x + offset)) % height);
      path += ` L${x + 75} ${peak} L${x + 150} ${baseY - ((seed + x) % 22)}`;
    }
    return `${path} L1200 520 L0 520 Z`;
  }

  const sceneShapes = {
    alpine: `<path d="${ridgePath(365, 150, 43)}" fill="${palette.far}"/>
      <path d="M0 360 145 171 218 264 346 103 470 266 605 138 759 293 912 132 1050 281 1144 175 1200 237 V520 H0Z" fill="${palette.middle}"/>
      <path d="m308 158 38-55 38 55-22-9-16 13-16-13zM875 177l37-45 38 45-22-8-16 11-16-11z" fill="#f8f3df"/>`,
    highland: `<path d="${ridgePath(365, 166, 29)}" fill="${palette.far}"/>
      <path d="M0 374 130 260 240 321 375 182 512 316 654 202 786 327 931 194 1065 315 1150 236 1200 278V520H0Z" fill="${palette.middle}"/>
      <path d="M0 424Q170 391 360 427T760 418T1200 427V520H0Z" fill="${palette.near}"/>
      <path d="M340 219 375 182l35 36-22-7-13 9-12-9zM897 228l34-34 34 35-20-6-14 8-12-8z" fill="#f8f3df"/>`,
    coast: `<path d="${ridgePath(355, 116, 67)}" fill="${palette.far}"/>
      <path d="M0 330Q250 303 500 338T1000 325T1200 331V520H0Z" fill="${palette.middle}"/>
      <path d="M0 354Q270 327 540 359T1050 348T1200 354V520H0Z" fill="#3c9eac"/>
      <path d="M0 390Q270 362 560 397T1080 383T1200 389M0 450Q260 425 550 459T1070 443T1200 450" fill="none" stroke="${palette.accent}" stroke-width="5" opacity=".8"/>
      <path d="M0 320l130-42 105 53 89-35 77 41v75H0z" fill="${palette.near}"/>`,
    forest: `<path d="${ridgePath(364, 90, 51)}" fill="${palette.far}"/>
      <path d="M0 365Q220 308 470 359T920 350T1200 363V520H0Z" fill="${palette.middle}"/>
      <g fill="${palette.near}"><path d="m80 425 48-150 50 150h-31v75h-38v-75z"/><path d="m205 450 38-119 40 119h-25v63h-29v-63z"/><path d="m940 420 55-170 57 170h-35v91h-43v-91z"/><path d="m1080 446 39-122 41 122h-26v67h-29v-67z"/></g>`,
    lowland: `<path d="M0 331Q180 307 380 333T770 324T1200 332V520H0Z" fill="${palette.far}"/>
      <path d="M0 370Q270 348 530 374T990 364T1200 372V520H0Z" fill="${palette.middle}"/>
      <path d="M0 432Q280 404 520 433T1000 423T1200 430V520H0Z" fill="${palette.near}"/>
      <path d="M0 384Q260 370 510 391T1000 383T1200 387M0 451Q260 433 520 455T1000 447T1200 451" fill="none" stroke="${palette.accent}" stroke-width="5" opacity=".7"/>`,
    savanna: `<path d="M0 333Q240 311 475 337T900 326T1200 335V520H0Z" fill="${palette.far}"/>
      <path d="M0 379Q270 357 550 385T1010 375T1200 382V520H0Z" fill="${palette.middle}"/>
      <path d="M0 432Q270 412 540 440T1000 428T1200 435V520H0Z" fill="${palette.near}"/>
      <g fill="${palette.near}"><path d="m175 407 31-105 32 105h-20v92h-24v-92z"/><ellipse cx="206" cy="298" rx="74" ry="23"/><path d="m970 416 27-91 29 91h-18v83h-21v-83z"/><ellipse cx="997" cy="316" rx="66" ry="20"/></g>`,
    islands: `<path d="M0 330Q300 300 560 337T1020 328T1200 334V520H0Z" fill="#318ea0"/>
      <path d="M0 389Q280 359 560 393T1060 382T1200 389M0 447Q300 416 600 450T1080 438T1200 445" fill="none" stroke="${palette.accent}" stroke-width="5" opacity=".78"/>
      <path d="M170 355q70-50 150-5l-20 27-94 8zM495 380q76-59 160-5l-20 30-113 5zM845 355q70-47 145-4l-18 25-109 9z" fill="${palette.middle}"/>
      <g fill="${palette.near}" stroke="${palette.near}" stroke-width="7"><path d="M243 355v-74m0 0-35-23m35 23 37-30m-37 30 4-42M568 379v-93m0 0-38-25m38 25 39-31m-39 31 5-43"/></g>`,
    desert: `<path d="M0 332Q210 264 450 338T870 320T1200 331V520H0Z" fill="${palette.far}"/>
      <path d="M0 386Q260 311 520 386T1010 372T1200 382V520H0Z" fill="${palette.middle}"/>
      <path d="M0 442Q285 360 560 440T1030 428T1200 437V520H0Z" fill="${palette.near}"/>
      <path d="M0 388Q300 318 600 395M0 448Q280 386 565 449" fill="none" stroke="${palette.accent}" stroke-width="5" opacity=".72"/>`,
    delta: `<path d="${ridgePath(320, 80, 31)}" fill="${palette.far}"/>
      <path d="M0 355Q220 325 440 359T880 350T1200 358V520H0Z" fill="${palette.middle}"/>
      <path d="M0 378q260-30 470 0T1200 375M0 417q250-25 500 5t700-4M0 462q260-23 540 5t660-4" fill="none" stroke="#238e9d" stroke-width="15"/>
      <path d="M0 386q260-30 470 0t730-3M0 425q250-25 500 5t700-4M0 470q260-23 540 5t660-4" fill="none" stroke="${palette.accent}" stroke-width="3"/>`,
    terraces: `<path d="${ridgePath(365, 145, 39)}" fill="${palette.far}"/>
      <path d="M430 385Q690 235 1200 316V520H360Z" fill="${palette.middle}"/>
      <path d="M455 360Q745 278 1200 333M426 394Q730 312 1200 366M399 428Q715 347 1200 399M382 463Q704 383 1200 432M374 493Q705 415 1200 462" fill="none" stroke="${palette.accent}" stroke-width="8" opacity=".92"/>`,
    outback: `<path d="M0 337Q250 317 510 340T960 326T1200 335V520H0Z" fill="${palette.far}"/>
      <path d="M0 380Q240 359 510 388T1000 374T1200 382V520H0Z" fill="${palette.middle}"/>
      <path d="M0 443Q300 417 590 447T1050 432T1200 439V520H0Z" fill="${palette.near}"/>
      <path d="M790 341q55-86 110 0zM870 341v72" fill="${palette.far}"/>`
  };
  const scene = sceneShapes[theme] || sceneShapes.alpine;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 520">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${palette.sky}"/>
        <stop offset="1" stop-color="${palette.accent}"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="520" fill="url(#sky)"/>
    <circle cx="${sunX}" cy="${sunY}" r="${38 + (seed % 22)}" fill="${palette.sun}" opacity=".94"/>
    <path d="M65 177q32-20 64 0t64 0M855 120q26-16 52 0t52 0" fill="none" stroke="#fff" stroke-width="4" opacity=".3"/>
    ${scene}
    <path d="M0 ${480 + seed % 15} Q280 455 520 480 T960 470 T1200 482" fill="none" stroke="${palette.accent}" stroke-width="3" opacity=".6"/>
  </svg>`;
}

function showCountry(country, countries, index) {
  const region = country.subregion || country.region || "The world";
  const capital = country.capital || "Not listed";

  document.getElementById("profile-name").textContent = country.name;
  document.getElementById("profile-region").textContent = country.region;
  document.getElementById("profile-native").textContent = country.nativeName || country.name;
  document.getElementById("profile-coordinate").textContent = country.coordinates
    ? `COUNTRY CENTER · ${formatGeoCoordinates(country.coordinates)}`
    : "COUNTRY CENTER · Coordinates not listed";
  document.getElementById("profile-earth-region").textContent = country.region;
  document.getElementById("profile-earth-name").textContent = country.name;
  document.getElementById("profile-earth-coordinate").textContent = country.coordinates
    ? formatGeoCoordinates(country.coordinates)
    : "Coordinates not listed";
  document.getElementById("profile-intro").textContent =
    `${country.name} is in ${region}. This profile brings together geographic identifiers and key reference facts, alongside an original landscape illustration made for this country.`;
  document.getElementById("profile-capital").textContent = capital;
  document.getElementById("profile-subregion").textContent = region;
  document.getElementById("profile-code").textContent = country.code;
  document.getElementById("profile-code-duplicate").textContent = country.code;
  document.getElementById("profile-name-bento").textContent = country.name;
  document.getElementById("profile-native-bento").textContent = country.nativeName || country.name;
  document.getElementById("vital-currency").textContent = country.currencies.join(", ") || "Not listed";
  document.getElementById("vital-language").textContent = country.languages.join(", ") || "Not listed";
  document.getElementById("vital-timezone").textContent = country.timezones[0] || "Not listed";
  document.getElementById("vital-driving").textContent = country.drivingSide ? `${country.drivingSide.charAt(0).toUpperCase()}${country.drivingSide.slice(1)}` : "Not listed";
  document.getElementById("vital-area").textContent = country.area ? `${new Intl.NumberFormat("en").format(country.area)} km²` : "Reference data";
  document.getElementById("vital-population").textContent = country.population ? new Intl.NumberFormat("en").format(country.population) : "Reference data";
  document.getElementById("profile-summary").textContent =
    `The capital is ${capital}. Use the reference details below to learn which languages, currencies, and international calling codes are associated with ${country.name}.`;
  document.getElementById("profile-phone").textContent = country.phone.length
    ? country.phone.join(", ")
    : "Not listed";
  document.getElementById("profile-phone-detail").textContent = country.phone.length
    ? country.phone.join(", ")
    : "Not listed";
  document.getElementById("profile-heading-country").textContent = country.name + ".";

  appendListItems(document.getElementById("profile-languages"), country.languages, "Not listed");
  appendListItems(document.getElementById("profile-currencies"), country.currencies, "Not listed");

  const landscape = document.getElementById("profile-landscape");
  landscape.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(getCountryLandscape(country))}`;
  landscape.alt = `Original landscape illustration for ${country.name}`;
  landscape.hidden = false;
  landscape.onerror = () => {
    landscape.hidden = true;
  };

  const flag = document.getElementById("profile-flag");
  const bentoFlag = document.getElementById("bento-profile-flag");
  const emblem = document.getElementById("bento-profile-emblem");
  const fallback = document.getElementById("profile-flag-fallback");
  flag.src = country.flagUrl;
  flag.alt = `Flag of ${country.name}`;
  bentoFlag.src = country.flagUrl;
  bentoFlag.alt = `Flag of ${country.name}`;
  emblem.src = country.coatOfArms;
  emblem.alt = country.coatOfArms ? `Coat of arms of ${country.name}` : "";
  emblem.hidden = !country.coatOfArms;
  flag.hidden = false;
  fallback.textContent = country.code;
  fallback.hidden = true;
  flag.onerror = () => {
    flag.hidden = true;
    fallback.hidden = false;
    bentoFlag.hidden = true;
  };

  setNeighborLink(document.getElementById("profile-previous"), countries[index - 1], "Previous place");
  setNeighborLink(document.getElementById("profile-next"), countries[index + 1], "Next place");
  document.getElementById("country-position").textContent =
    `${String(index + 1).padStart(2, "0")} / ${countries.length} places`;
  document.title = `${country.name} — Countries of the World`;
  const globeCanvas = document.getElementById("profile-earth-canvas");
  const globe = new CountryGlobe(globeCanvas, {
    marker: document.querySelector(".profile-earth-marker")
  });
  if (country.coordinates) globe.setLocation(...country.coordinates);
  globeCanvas.setAttribute("aria-label", `3D Earth centered on ${country.name}`);
  document.getElementById("profile-earth").setAttribute(
    "aria-label",
    `Interactive 3D Earth showing ${country.name}${country.coordinates ? ` at ${formatGeoCoordinates(country.coordinates)}` : ""}`
  );
  loadCountryPostcards(country);
  profile.hidden = false;
}

async function loadCountryPage() {
  loading.hidden = false;
  errorState.hidden = true;
  notFoundState.hidden = true;
  profile.hidden = true;

  try {
    const countries = await loadCountryData();
    const index = countries.findIndex((country) => country.code === countryCode);

    loading.hidden = true;
    if (index < 0) {
      notFoundState.hidden = false;
      return;
    }

    showCountry(countries[index], countries, index);
  } catch (error) {
    console.error("Unable to load country profile:", error);
    loading.hidden = true;
    errorState.hidden = false;
  }
}

document.getElementById("country-retry").addEventListener("click", loadCountryPage);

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

loadCountryPage();
