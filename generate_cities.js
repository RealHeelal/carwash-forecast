const fs = require('fs');
const path = require('path');

const cities = [
  {
    filename: 'riyadh.html', city: 'Riyadh', cc: 'SA', lat: 24.7136, lon: 46.6753,
    intro: "Welcome to the ultimate car wash forecast for Riyadh! Located in the heart of the Arabian Peninsula, Riyadh's arid desert climate means that keeping your car clean is a constant battle against dust and occasional sudden downpours. Sandstorms can undo a fresh wash in minutes, which makes checking the weather beforehand essential. Here at CarWashForecast.com, we analyze real-time data including dust levels, wind speeds, and precipitation chances specifically for Riyadh. Whether you're driving down King Fahd Road or parked in the Diplomatic Quarter, you shouldn't waste your money on a wash if a dust storm is looming. Check our reliable Riyadh car wash score below to find the perfect day to make your vehicle shine."
  },
  {
    filename: 'dubai.html', city: 'Dubai', cc: 'AE', lat: 25.2048, lon: 55.2708,
    intro: "Planning a car wash in Dubai? Known for its stunning skyline and luxury vehicles, Dubai also features a hot desert climate where fine sand and occasional winter rains can quickly dirty your car. The mix of high humidity near the coast and dusty winds inland requires careful planning for your next car wash. Don't let a sudden shamal (sandstorm) ruin your freshly polished paint! Our Dubai car wash forecast analyzes real-time meteorological data—including sand, wind, and rain probability—to give you an accurate wash score. Keep your ride looking pristine on Sheikh Zayed Road by checking our tailored forecast before heading to the wash station."
  },
  {
    filename: 'jeddah.html', city: 'Jeddah', cc: 'SA', lat: 21.4858, lon: 39.1925,
    intro: "Welcome to the Jeddah car wash forecast! As a bustling port city on the Red Sea, Jeddah experiences a unique climate characterized by high humidity, salty sea breezes, and seasonal rains. This combination can leave a sticky, damaging residue on your vehicle's exterior if not washed correctly and at the right time. Our specialized forecast for Jeddah tracks rain probability, dust levels, and humidity to help you avoid washing your car right before a humid, dusty evening or an unexpected shower. Save time and protect your car's finish by checking our accurate wash recommendation below before you grab the soap and bucket."
  },
  {
    filename: 'cairo.html', city: 'Cairo', cc: 'EG', lat: 30.0444, lon: 31.2357,
    intro: "Should you wash your car in Cairo today? Egypt's capital is a vibrant, bustling metropolis, but its location near the Sahara Desert means airborne dust and sand are part of daily life. The Khamsin winds in spring can drop heavy dust on your vehicle in hours, making car washing a strategic chore. At CarWashForecast.com, we provide a localized forecast for Cairo that analyzes dust concentrations, wind speeds, and rare rain chances. Don't waste your money washing your car when a dust storm is just around the corner. Use our Cairo wash score to find the optimal clear-weather window to keep your car looking brand new on the bustling streets."
  },
  {
    filename: 'istanbul.html', city: 'Istanbul', cc: 'TR', lat: 41.0082, lon: 28.9784,
    intro: "Welcome to the Istanbul car wash forecast! Straddling two continents, Istanbul has a transitional Mediterranean climate with distinct seasons. Sudden rain showers, coastal humidity from the Bosphorus, and urban dust can quickly ruin a fresh car wash. Whether you are driving in the European or Asian side, timing your car wash is essential to save money and keep your vehicle clean. We analyze local Istanbul weather data—including rain probability, wind, and dust—to provide a reliable wash score. Don't get caught washing your car just hours before a rainstorm rolling in from the Black Sea. Check our daily recommendation to pick the perfect day!"
  },
  {
    filename: 'paris.html', city: 'Paris', cc: 'FR', lat: 48.8566, lon: 2.3522,
    intro: "Planning to wash your car in Paris? The City of Light has an oceanic climate, meaning frequent, unpredictable rain showers are common throughout the year. There's nothing more frustrating than spending money on a premium car wash only to have it rained on while driving down the Champs-Élysées the very next day. Our Paris car wash forecast takes the guesswork out of the equation. We process real-time precipitation, wind, and humidity data to give you an accurate wash score. Check our forecast below to find the longest dry spell this week and ensure your car stays brilliantly clean for as long as possible."
  },
  {
    filename: 'berlin.html', city: 'Berlin', cc: 'DE', lat: 52.5200, lon: 13.4050,
    intro: "Welcome to the Berlin car wash forecast! Berlin's moderate continental climate brings warm summers and cold, damp winters. With regular rain showers, winter road salt, and autumn leaves, your car is constantly exposed to elements that ruin its shine. Washing your car at the wrong time is a waste of effort and money. Our specialized Berlin forecast analyzes real-time weather data, focusing on precipitation chances and temperature drops, to give you a precise wash score. Whether you're cruising down the Autobahn or navigating city traffic, use our tool to find the optimal dry window and keep your vehicle perfectly clean."
  },
  {
    filename: 'london.html', city: 'London', cc: 'GB', lat: 51.5074, lon: -0.1278,
    intro: "Should you wash your car in London today? London's famous temperate maritime climate means rain is a year-round possibility. Getting a car wash right before a classic London drizzle is a frustrating waste of money. That's why we created this tailored forecast for London drivers. We analyze the probability of precipitation, wind speeds, and general weather conditions to calculate a precise wash score. Don't risk washing your car if the skies are about to open up. Check our real-time London car wash recommendation below to find the best dry days this week and keep your car sparkling on the rainy streets."
  },
  {
    filename: 'madrid.html', city: 'Madrid', cc: 'ES', lat: 40.4168, lon: -3.7038,
    intro: "Welcome to the Madrid car wash forecast! As a city with a Mediterranean climate transitioning into semi-arid, Madrid enjoys hot, dry summers and cool winters. While rain is less frequent than in northern Europe, Saharan dust (calima) occasionally sweeps in, covering everything in a fine layer of mud if it rains. Washing your car just before a calima event is a disaster. Our Madrid forecast tracks not only rain but also dust and wind levels to provide you with a reliable wash score. Check our daily recommendation below to make sure you wash your car on a perfectly clear, dust-free day in the Spanish capital."
  },
  {
    filename: 'new-york.html', city: 'New York', winter: true, cc: 'US', lat: 40.7128, lon: -74.0060,
    intro: "Planning a car wash in New York City? The NYC metropolitan area has a humid subtropical climate, bringing everything from sudden summer thunderstorms to winter snow and road salt. The volatile weather means timing your car wash is crucial to maintaining your vehicle's paint and avoiding wasted money. Our New York car wash forecast analyzes real-time rain probability, snow risks, and wind data to generate a highly accurate wash score. Whether you're commuting through Manhattan or parked in the outer boroughs, check our 7-day forecast to find the perfect weather window and keep your car looking flawless."
  },
  {
    filename: 'chicago.html', city: 'Chicago', winter: true, cc: 'US', lat: 41.8781, lon: -87.6298,
    intro: "Planning a car wash in Chicago this winter? Cold air off Lake Michigan, frequent snow and heavy use of road salt and brine mean a Chicago car gets coated in corrosive grime for months at a time. Washing still matters in winter, because salt left on the underbody, brake lines and wheel wells speeds up rust, but the timing has to be right. Below about 32\u00b0F (0\u00b0C), water freezes in door seals and locks, and a wash just before the next snowfall or salting is wasted. Our Chicago forecast checks the high and the overnight low, the chance of rain or snow, and the wind for each day this week, then picks the mildest dry window. Aim for a sunny afternoon above freezing after the plows and salt trucks have finished, choose a wash with an underbody rinse, and dry the door jambs before you drive off."
  },
  {
    filename: 'toronto.html', city: 'Toronto', winter: true, cc: 'CA', lat: 43.6532, lon: -79.3832,
    intro: "Should you wash your car in Toronto today? Toronto winters bring snow, slush and many freeze-thaw days, and the city and the 400-series highways rely heavily on road salt. That salty slush clings to rocker panels, wheel arches and the underside, where it does the most damage. The best time to wash is a dry day with temperatures above freezing, ideally after a storm has passed and the roads have started to dry, so the car stays clean for more than a few hours. Our Toronto car wash forecast shows the wash score for today and the next 7 days, including rain or snow chances, wind, and whether temperatures will drop below 0\u00b0C (32\u00b0F) overnight. On cold days, a heated touchless wash with an underbody spray is usually the safer choice, and drying the door seals afterwards stops them freezing shut."
  },
  {
    filename: 'boston.html', city: 'Boston', winter: true, cc: 'US', lat: 42.3601, lon: -71.0589,
    intro: "Planning a car wash in Boston? New England winters mix snow, sleet, coastal storms known as nor'easters and long stretches of salted roads, and Boston's sea air adds extra salt near the harbor. A wash timed just before the next storm or the next round of salting rarely lasts a day. Our Boston car wash forecast looks at the chance of rain or snow, wind off the ocean, the daytime high and the overnight low, and gives each day a wash score so you can find the gap between storms. On the days that stay above freezing, it pays to rinse the salt off the underbody and wheels, then dry the door jambs, seals and mirrors so nothing freezes overnight. In spring and fall, pollen and sudden showers are the main things to watch."
  },
  {
    filename: 'denver.html', city: 'Denver', winter: true, cc: 'US', lat: 39.7392, lon: -104.9903,
    intro: "Wondering if it's a good day to wash your car in Denver? Denver winters are known for quick changes: a snowstorm can be followed by a sunny, mild afternoon within a day or two, and the dry, high-altitude air helps a car dry fast. That makes Denver one of the easier cold-weather cities to find a wash window, but the roads are often treated with liquid de-icer and salt after storms, and strong winds can blow dust and grit onto a clean car. Our Denver car wash forecast tracks the daily high and overnight low, snow and rain chances, and wind for the week ahead, so you can wash on a bright day above freezing and avoid washing right before the next front arrives. The strong sun at altitude also makes washing in the shade or early in the day a good idea in summer."
  },
  {
    filename: 'minneapolis.html', city: 'Minneapolis', winter: true, cc: 'US', lat: 44.9778, lon: -93.265,
    intro: "Should you wash your car in Minneapolis today? Minneapolis has long, very cold winters, with many days that never climb above freezing and nights that drop well below zero \u00b0F. Washing a car outdoors in that cold is rarely a good idea, because water freezes in locks, seals and on the glass within minutes, yet road salt keeps building up on the underside all season. The answer is timing: wait for a day that reaches above 32\u00b0F (0\u00b0C), use a heated or touchless wash with an underbody rinse, and dry the door seals before parking outside overnight. Our Minneapolis car wash forecast shows the wash score for each day of the week, the high and the overnight low, and the chance of snow, so you can catch the warmer breaks between cold snaps. In summer, thunderstorms and humidity become the main things to plan around."
  },
  {
    filename: 'detroit.html', city: 'Detroit', winter: true, cc: 'US', lat: 42.3314, lon: -83.0458,
    intro: "Planning a car wash in Detroit? In the Motor City, winter means snow, slush and plenty of road salt on the freeways and side streets, and salt is one of the main causes of rust on cars in Michigan. Washing regularly through the winter, including the underbody, helps protect the frame, brake lines and wheel wells, but a wash only lasts if the weather cooperates. Our Detroit car wash forecast checks the chance of rain or snow, wind, and the daytime high and overnight low for each day this week, and gives each day a wash score. Look for a day above freezing after the roads have been cleared and have started to dry, avoid washing right before a storm, and dry the door jambs and seals afterwards so they don't freeze shut."
  }
];

const templatePath = path.join(__dirname, 'index.html');
let indexHtml = fs.readFileSync(templatePath, 'utf-8');

cities.forEach(city => {
  let cityHtml = indexHtml;

  // Replace Title
  cityHtml = cityHtml.replace(
    /<title>.*?<\/title>/,
    city.winter ? `<title>Should I Wash My Car Today in ${city.city}? Wash Score & Freeze Check</title>` : `<title>Car Wash Forecast ${city.city} — Best Time to Wash Your Car</title>`
  );

  // Replace meta descriptions
  cityHtml = cityHtml.replace(
    /<meta name="description" content=".*?" \/>/,
    city.winter ? `<meta name="description" content="Is today a good day to wash your car in ${city.city}? See the wash score from rain, snow, freezing temps and wind, plus the best day this week. Free." />` : `<meta name="description" content="Check the real-time car wash forecast for ${city.city}. Find out the exact probability of rain, dust, and wind to know the best day to wash your car in ${city.city}." />`
  );

  // Replace meta keywords
  cityHtml = cityHtml.replace(
    /<meta name="keywords" content=".*?" \/>/,
    `<meta name="keywords" content="car wash forecast ${city.city}, should I wash my car today ${city.city}, car wash weather ${city.city}, best day to wash car ${city.city}" />`
  );

  // Replace Canonical
  cityHtml = cityHtml.replace(
    /<link rel="canonical" href="https:\/\/www\.carwashforecast\.com\/" \/>/,
    `<link rel="canonical" href="https://www.carwashforecast.com/${city.filename.replace('.html', '')}" />`
  );

  // Replace OG tags
  cityHtml = cityHtml.replace(
    /<meta property="og:url" content="https:\/\/www\.carwashforecast\.com\/" \/>/,
    `<meta property="og:url" content="https://www.carwashforecast.com/${city.filename.replace('.html', '')}" />`
  );
  cityHtml = cityHtml.replace(
    /<meta property="og:title" content=".*?" \/>/,
    `<meta property="og:title" content="${city.winter ? `Should I Wash My Car Today in ${city.city}? Wash Score & Freeze Check` : `Car Wash Forecast ${city.city} — Best Time to Wash Your Car`}" />`
  );
  cityHtml = cityHtml.replace(
    /<meta property="og:description" content=".*?" \/>/,
    `<meta property="og:description" content="${city.winter ? `Is today a good day to wash your car in ${city.city}? See the wash score from rain, snow, freezing temps and wind, plus the best day this week. Free.` : `Is today a good day to wash your car in ${city.city}? See the wash score from rain, dust and wind, plus the best day this week. Free.`}" />`
  );

  // Replace Twitter tags
  cityHtml = cityHtml.replace(
    /<meta name="twitter:title" content=".*?" \/>/,
    `<meta name="twitter:title" content="${city.winter ? `Should I Wash My Car Today in ${city.city}? Wash Score & Freeze Check` : `Car Wash Forecast ${city.city} — Best Time to Wash Your Car`}" />`
  );
  cityHtml = cityHtml.replace(
    /<meta name="twitter:description" content=".*?" \/>/,
    `<meta name="twitter:description" content="${city.winter ? `Is today a good day to wash your car in ${city.city}? See the wash score from rain, snow, freezing temps and wind, plus the best day this week. Free.` : `Is today a good day to wash your car in ${city.city}? See the wash score from rain, dust and wind, plus the best day this week. Free.`}" />`
  );

  // City heading + intro at the top of the hero; the page question becomes a paragraph (one h1 per page)
  const introHtml = `<div class="city-intro">
        <h1 style="font-size:clamp(1.8rem,1.2rem + 2.4vw,2.8rem)" data-i18n="hero_title">Car Wash Forecast for ${city.city}</h1>
        <p data-i18n="hero_intro_${city.city.toLowerCase().replace(/ /g, '_')}">${city.intro}</p>
      </div>`;
  cityHtml = cityHtml.replace('<!--CITY_INTRO-->', introHtml);
  cityHtml = cityHtml.replace(
    /<h1 class="verdict-q" data-i18n="tagline">(.*?)<\/h1>/,
    '<p class="verdict-q" data-i18n="tagline">$1</p>'
  );

  // Replace the initialization logic to hardcode the location
  // We want to replace `detectLocation();` with `loadDataForLocation(lat, lon, "city", "cc");`
  cityHtml = cityHtml.replace(
    /const IS_CITY_PAGE = false;[\s\S]*?else detectLocation\(\);/,
    `const IS_CITY_PAGE = true;\n    loadDataForLocation(${city.lat}, ${city.lon}, "${city.city}", "${city.cc}");`
  );

  // Know the page's city before the first translation pass (fills {city} in the heading)
  cityHtml = cityHtml.replace(
    /let currentCity = '';/,
    `let currentCity = '${city.city}';`
  );

  // Default Arabic for specific cities
  if (['riyadh.html', 'dubai.html', 'jeddah.html', 'cairo.html'].includes(city.filename)) {
    cityHtml = cityHtml.replace(
      /let defaultCityLang = null;/,
      `let defaultCityLang = 'ar';`
    );
  }

  fs.writeFileSync(path.join(__dirname, city.filename), cityHtml, 'utf-8');
  console.log(`Generated ${city.filename}`);
});
