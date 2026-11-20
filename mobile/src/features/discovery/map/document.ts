import leaflet from './leaflet.json' with { type: 'json' };
import type { Coordinates } from '../types';
export type MapPin = Coordinates & { id: string; label: string };
export type MapProps = {
  pins: MapPin[];
  selected?: string;
  onSelect?: (id: string) => void;
  onPick?: (point: Coordinates) => void;
};
const serialize = (value: unknown) =>
  JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
/** No remote scripts, arbitrary navigation or patient identifiers are given to the tile provider. */
export function mapDocument(pins: MapPin[], selected?: string, picker = false): string {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https://tile.openstreetmap.org data:; style-src 'unsafe-inline'; script-src 'unsafe-inline';"><style>${leaflet.css}\nhtml,body,#map{height:100%;margin:0;background:#eaf3ed}.clinic-pin{background:#0b6354;color:white;border:3px solid white;border-radius:50%;font:700 16px sans-serif;text-align:center;line-height:32px;box-shadow:0 2px 8px #193c3670}.chosen{background:#805019}.leaflet-control-zoom a{width:44px;height:44px;line-height:44px}.leaflet-control-attribution{font:12px sans-serif}</style></head><body><div id="map" aria-label="Clinic map"></div><script>${leaflet.js}</script><script>
  const pins=${serialize(pins)},selected=${serialize(selected ?? null)},picker=${picker};
  const send=value=>{const message=JSON.stringify(value);if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(message);else window.parent.postMessage(message,'*');};
  const map=L.map('map',{zoomControl:true}).setView([30.0444,31.2357],11);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors',detectRetina:false}).on('tileerror',()=>send({type:'tile-error'})).addTo(map);
  map.attributionControl.setPrefix(false);
  const markers=[];
  pins.forEach((p,i)=>{const marker=L.marker([p.latitude,p.longitude],{icon:L.divIcon({className:'clinic-pin'+(p.id===selected?' chosen':''),html:String(i+1),iconSize:[38,38],iconAnchor:[19,19]})}).addTo(map);const label=document.createElement('span');label.textContent=p.label;marker.bindTooltip(label);marker.on('click',()=>{document.querySelectorAll('.clinic-pin').forEach(el=>el.classList.remove('chosen'));marker.getElement().classList.add('chosen');send({type:'select',id:p.id});});markers.push(marker);});
  if(pins.length){const chosen=pins.find(p=>p.id===selected);if(chosen)map.setView([chosen.latitude,chosen.longitude],14);else if(pins.length===1)map.setView([pins[0].latitude,pins[0].longitude],14);else map.fitBounds(L.latLngBounds(pins.map(p=>[p.latitude,p.longitude])),{padding:[30,30],maxZoom:14});}
  let chosenMarker;
  if(picker)map.on('click',e=>{if(chosenMarker)map.removeLayer(chosenMarker);chosenMarker=L.circleMarker(e.latlng,{color:'#805019',radius:10}).addTo(map);send({type:'pick',latitude:e.latlng.lat,longitude:e.latlng.lng});});
  document.addEventListener('click',e=>{if(e.target.closest('a')&&!e.target.closest('.leaflet-control-zoom'))e.preventDefault();});
  </script></body></html>`;
}
export function mapMessage(
  raw: string,
  pins: MapPin[],
):
  | { type: 'select'; id: string }
  | { type: 'pick'; latitude: number; longitude: number }
  | { type: 'tile-error' }
  | null {
  try {
    const value = JSON.parse(raw);
    if (
      value.type === 'select' &&
      typeof value.id === 'string' &&
      pins.some((p) => p.id === value.id)
    )
      return { type: 'select', id: value.id };
    if (
      value.type === 'pick' &&
      Number.isFinite(value.latitude) &&
      Number.isFinite(value.longitude) &&
      Math.abs(value.latitude) <= 90 &&
      Math.abs(value.longitude) <= 180
    )
      return { type: 'pick', latitude: value.latitude, longitude: value.longitude };
    if (value.type === 'tile-error') return { type: 'tile-error' };
  } catch {}
  return null;
}
