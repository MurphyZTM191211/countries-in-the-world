async function loadCountryData() {
  const [
    { countries: countryData, continents, languages },
    geographyModule
  ] = await Promise.all([
    import("https://cdn.jsdelivr.net/npm/countries-list@3.4.1/+esm"),
    import("https://cdn.jsdelivr.net/npm/world-countries@5.1.0/+esm")
  ]);
  const geographyByCode = new Map(geographyModule.default.map((country) => [country.cca2, country]));
  const territoryCoordinates = {
    AC: [-7.9467, -14.3559],
    TA: [-37.1052, -12.2777]
  };
  let populationByName = {};
  let areaByName = {};

  try {
    const [populationResponse, areaResponse] = await Promise.all([
      fetch("https://cdn.jsdelivr.net/npm/country-json@2.3.0/src/country-by-population.json"),
      fetch("https://cdn.jsdelivr.net/npm/country-json@2.3.0/src/country-by-surface-area.json")
    ]);
    if (!populationResponse.ok || !areaResponse.ok) throw new Error("Reference data request failed");
    const [populationData, areaData] = await Promise.all([populationResponse.json(), areaResponse.json()]);
    populationByName = Object.fromEntries(populationData.map((item) => [item.country, item.population]));
    areaByName = Object.fromEntries(areaData.map((item) => [item.country, item.area]));
  } catch (error) {
    console.warn("Additional country reference data is unavailable:", error);
  }

  return Object.entries(countryData)
    .filter(([, item]) => item.continent !== "AN")
    .map(([code, item]) => {
      const continent = continents[item.continent] || "Other";
      const isAmericas = continent === "North America" || continent === "South America";
      const coordinates = geographyByCode.get(code)?.latlng || territoryCoordinates[code] || [];

      return {
        name: item.name || code,
        capital: item.capital || "",
        region: isAmericas ? "Americas" : continent,
        subregion: isAmericas ? continent : "",
        flagUrl: `https://raw.githubusercontent.com/lipis/flag-icons/main/flags/4x3/${code.toLowerCase()}.svg`,
        code,
        nativeName: item.native || "",
        phone: Array.isArray(item.phone) ? item.phone.map((number) => `+${number}`) : [],
        languages: (item.languages || []).map((language) => languages[language]?.name || language),
        currencies: item.currency || [],
        population: populationByName[item.name] || null,
        area: areaByName[item.name] || null,
        coordinates: coordinates.length === 2 ? coordinates : null,
        timezones: [],
        drivingSide: "",
        coatOfArms: ""
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function formatGeoCoordinates(coordinates) {
  if (!coordinates || coordinates.length !== 2) return "Coordinates not listed";
  const [latitude, longitude] = coordinates;
  const latDirection = latitude < 0 ? "S" : "N";
  const lonDirection = longitude < 0 ? "W" : "E";
  return `${Math.abs(latitude).toFixed(2)}°${latDirection}, ${Math.abs(longitude).toFixed(2)}°${lonDirection}`;
}
