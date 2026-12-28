#!/usr/bin/env node
// Builds everything, in order. Usage: node build.js
for (const f of ['generate_cities_data', 'build_pages', 'build_blog', 'generate_cities', 'build_ar_tools']) require(`./${f}.js`);
