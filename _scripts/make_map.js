// Genera _includes/visited_map.svg a partir de _data/countries.yml
// Uso (desde la raiz del repo): npm install world-atlas@2 topojson-client d3-geo && node _scripts/make_map.js
const fs = require('fs');
const topo = require('topojson-client');
const d3 = require('d3-geo');
const { geoPath, geoCentroid } = d3;
const world = require('world-atlas/countries-110m.json');      // formas ligeras
const world50 = require('world-atlas/countries-50m.json');     // solo para ubicar los paises diminutos

const yml = fs.readFileSync('_data/countries.yml', 'utf8');
const homeMatch = /home:[\s\S]*?code: (\w+)[\s\S]*?id: (\d+)/.exec(yml);
const home = +homeMatch[2];
const codeOf = { [home]: homeMatch[1] };
const visited = new Set();
for (const m of yml.matchAll(/\{name: ([^,]+), code: "?(\w+)"?, id: (\d+)\}/g)) { visited.add(+m[3]); codeOf[+m[3]] = m[2]; }

const W = 960;
let countries = topo.feature(world, world.objects.countries).features.filter(f => f.properties.name !== 'Antarctica');
// Proyeccion: PROJECTION=mercator (por defecto) | naturalEarth | equalEarth
const PROJ = process.env.PROJECTION || 'mercator';
let projection, vbY, vbH;
if (PROJ === 'mercator') {
  projection = d3.geoMercator().rotate([-10, 0]).scale((W - 4) / (2 * Math.PI)).translate([W / 2, 0]);
  vbY = projection([0, 76])[1]; vbH = projection([0, -57])[1] - vbY;   // de Svalbard a Tierra del Fuego
} else {
  projection = ({ naturalEarth: d3.geoNaturalEarth1, equalEarth: d3.geoEqualEarth })[PROJ]();
  projection.fitWidth(W - 4, { type: 'Sphere' }).translate([W / 2, projection.translate()[1]]);
  vbY = 0; vbH = geoPath(projection).bounds({ type: 'Sphere' })[1][1] * 0.93;
}
const path = geoPath(projection).digits(1);

// Francia y Paises Bajos incluyen territorios de ultramar en estos datos: nos quedamos con la parte europea
const keepEurope = { 250: c => c[0] > -6 && c[1] > 40, 528: c => c[0] > 2 && c[1] > 50 };
countries = countries.map(f => {
  const k = keepEurope[+f.id];
  if (!k || f.geometry.type !== 'MultiPolygon') return f;
  const polys = f.geometry.coordinates.filter(p => k(geoCentroid({ type: 'Polygon', coordinates: p })));
  return { ...f, geometry: { type: 'MultiPolygon', coordinates: polys } };
});

// SVG para incluir directamente en la pagina (hace falta para que sea interactivo)
let svg = `<svg id="visited-map" xmlns="http://www.w3.org/2000/svg" viewBox="0 ${vbY.toFixed(1)} ${W} ${vbH.toFixed(1)}" role="group" aria-label="World map with the countries I have visited">\n`;
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const layer = (pred, cls, interactive) => {
  for (const f of countries) if (pred(+f.id)) {
    const d = path(f); if (!d) continue;
    const code = codeOf[+f.id];
    svg += interactive
      ? `<path class="${cls}" data-code="${code}" tabindex="0" role="button" aria-label="${esc(f.properties.name)}" d="${d}"/>\n`
      : `<path class="${cls}" d="${d}"/>\n`;
  }
};
layer(id => id !== home && !visited.has(id), 'c', false);
layer(id => visited.has(id), 'c v', true);
layer(id => id === home, 'c h', true);
// Los paises muy pequenos no se ven a esta escala: les ponemos un punto clicable
const tiny = new Set([336, 674, 492, 438, 470, 442]);
const tinyFeatures = topo.feature(world50, world50.objects.countries).features;
const drawn = new Set(countries.filter(f => path(f)).map(f => +f.id));
for (const f of tinyFeatures) if (tiny.has(+f.id) && visited.has(+f.id) && !drawn.has(+f.id)) {
  const [x, y] = projection(geoCentroid(f));
  svg += `<circle class="c v dot" data-code="${codeOf[+f.id]}" tabindex="0" role="button" aria-label="${esc(f.properties.name)}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>\n`;
}
svg += '</svg>\n';
fs.writeFileSync('_includes/visited_map.svg', svg);
console.log('mapa generado:', (svg.length / 1024).toFixed(0), 'KB;', visited.size + 1, 'paises');
