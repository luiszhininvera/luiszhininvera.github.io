// Genera assets/images/map/visited.svg a partir de _data/countries.yml
// Uso: npm install world-atlas@2 topojson-client d3-geo && node scripts/make_map.js
const fs = require('fs');
const topo = require('topojson-client');
const { geoEqualEarth, geoPath, geoCentroid } = require('d3-geo');
const world = require('world-atlas/countries-110m.json');      // formas ligeras
const world50 = require('world-atlas/countries-50m.json');     // solo para ubicar los paises diminutos

const yml = fs.readFileSync('_data/countries.yml', 'utf8');
const home = +/home:[\s\S]*?id: (\d+)/.exec(yml)[1];
const visited = new Set([...yml.matchAll(/\{[^}]*id: (\d+)\}/g)].map(m => +m[1]));

const W = 960, H = 500;
const projection = geoEqualEarth().fitExtent([[4, 4], [W - 4, H - 4]], { type: 'Sphere' });
const path = geoPath(projection).digits(1);
let countries = topo.feature(world, world.objects.countries).features.filter(f => f.properties.name !== 'Antarctica');

// Francia y Paises Bajos incluyen territorios de ultramar en estos datos: nos quedamos con la parte europea
const keepEurope = { 250: c => c[0] > -6 && c[1] > 40, 528: c => c[0] > 2 && c[1] > 50 };
countries = countries.map(f => {
  const k = keepEurope[+f.id];
  if (!k || f.geometry.type !== 'MultiPolygon') return f;
  const polys = f.geometry.coordinates.filter(p => k(geoCentroid({ type: 'Polygon', coordinates: p })));
  return { ...f, geometry: { type: 'MultiPolygon', coordinates: polys } };
});

const COLORS = { land: '#e3e7ee', visited: '#2f7de1', home: '#f5a524', border: '#ffffff' };
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 455" role="img" aria-label="World map with the countries I have visited">\n`;
const layer = (pred, fill) => {
  for (const f of countries) if (pred(+f.id)) {
    const d = path(f);
    if (d) svg += `<path d="${d}" fill="${fill}" stroke="${COLORS.border}" stroke-width="0.4"><title>${f.properties.name}</title></path>\n`;
  }
};
layer(id => id !== home && !visited.has(id), COLORS.land);
layer(id => visited.has(id), COLORS.visited);
layer(id => id === home, COLORS.home);
// Los paises muy pequenos no se ven a esta escala: les ponemos un punto
const tiny = { 336: 'Vatican City', 674: 'San Marino', 492: 'Monaco', 438: 'Liechtenstein', 470: 'Malta', 442: 'Luxembourg' };
const tinyFeatures = topo.feature(world50, world50.objects.countries).features;
for (const f of tinyFeatures) if (tiny[+f.id] && visited.has(+f.id)) {
  const [x, y] = projection(geoCentroid(f));
  svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="${COLORS.visited}" stroke="#fff" stroke-width="0.6"><title>${tiny[+f.id]}</title></circle>\n`;
}
svg += '</svg>\n';
fs.writeFileSync('assets/images/map/visited.svg', svg);
console.log('mapa generado:', (svg.length / 1024).toFixed(0), 'KB');
