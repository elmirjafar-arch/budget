import type { District } from './types';

/**
 * Label anchors for the districts (raions) and named areas. Boundaries come from
 * districts.geojson (Overture Maps divisions, clipped to the OSM coastline).
 */
export const DISTRICTS: District[] = [
  { id: 'icherisheher', name: 'Icherisheher', local: 'İçərişəhər', kind: 'district', lng: 49.8348, lat: 40.3663, minzoom: 13.2,
    desc: 'The walled Old City: Maiden Tower, the Shirvanshahs\' Palace, caravanserais and narrow lanes. UNESCO World Heritage Site.' },
  { id: 'sabail', name: 'Sabail', local: 'Səbail', kind: 'district', lng: 49.8235, lat: 40.3435, minzoom: 10.5,
    desc: 'Historic heart of Baku on the bay: the Old City, the boulevard, Flame Towers, Bayil and the oil fields of Bibi-Heybat.' },
  { id: 'yasamal', name: 'Yasamal', local: 'Yasamal', kind: 'district', lng: 49.8075, lat: 40.3905, minzoom: 11,
    desc: 'Dense residential district on the hills west of the centre: Soviet-era blocks, universities and markets.' },
  { id: 'nasimi', name: 'Nasimi', local: 'Nəsimi', kind: 'district', lng: 49.8425, lat: 40.3835, minzoom: 11,
    desc: 'The busy downtown: 28 May, the railway station, Nizami Street\'s east end and Freedom Square.' },
  { id: 'narimanov', name: 'Narimanov', local: 'Nərimanov', kind: 'district', lng: 49.8685, lat: 40.4125, minzoom: 11,
    desc: 'Home of the Heydar Aliyev Center, Ganjlik, the national stadium and big avenues heading north.' },
  { id: 'khatai', name: 'Khatai', local: 'Xətai', kind: 'district', lng: 49.9380, lat: 40.3795, minzoom: 10.5,
    desc: 'The old oil-refinery Black City, now rebuilt as Baku White City, plus Ahmadli and the Zigh coast.' },
  { id: 'nizami', name: 'Nizami', local: 'Nizami', kind: 'district', lng: 49.9235, lat: 40.4105, minzoom: 11,
    desc: 'Industrial and residential district along the airport road: Keshla, 8th km and the markets.' },
  { id: 'binagadi', name: 'Binagadi', local: 'Binəqədi', kind: 'district', lng: 49.8250, lat: 40.4560, minzoom: 10,
    desc: 'North-western district of settlements, salt lakes and old oil fields, famous for its fossil-rich asphalt pits.' },
  { id: 'sabunchu', name: 'Sabunchu', local: 'Sabunçu', kind: 'district', lng: 49.9650, lat: 40.4930, minzoom: 10,
    desc: 'Oil-field villages from Balakhani to Ramana and the north coast at Nardaran and Sea Breeze.' },
  { id: 'surakhani', name: 'Surakhani', local: 'Suraxanı', kind: 'district', lng: 50.0450, lat: 40.4050, minzoom: 10,
    desc: 'Eastern district of oil derricks and settlements around the Ateshgah fire temple, down to Hovsan.' },
  { id: 'khazar', name: 'Khazar', local: 'Xəzər', kind: 'district', lng: 50.1750, lat: 40.4650, minzoom: 10,
    desc: 'Beach villages of the eastern peninsula: Mardakan, Buzovna, Shuvalan, Bilgah and the national park.' },
  { id: 'garadagh', name: 'Garadagh', local: 'Qaradağ', kind: 'district', lng: 49.5900, lat: 40.2350, minzoom: 9,
    desc: 'Huge, dry southern district: Lokbatan, Sangachal oil terminal, the mud volcanoes and Gobustan.' },

  { id: 'whitecity', name: 'Baku White City', local: 'Ağ Şəhər', kind: 'area', lng: 49.8880, lat: 40.3790, minzoom: 12.5,
    desc: 'A new city quarter built on the cleaned-up land of the old Black City refineries, with its own boulevard.' },
  { id: 'portbaku', name: 'Port Baku', local: 'Port Baku', kind: 'area', lng: 49.8608, lat: 40.3770, minzoom: 13,
    desc: 'Glass towers, a luxury mall and residences beside the old sea port.' },
  { id: 'boulevard', name: 'Baku Boulevard', local: 'Dənizkənarı Milli Park', kind: 'area', lng: 49.8440, lat: 40.3680, minzoom: 12.5,
    desc: 'Seafront park running for kilometres along the bay, from National Flag Square to White City.' },
  { id: 'seabreeze', name: 'Sea Breeze', local: 'Sea Breeze', kind: 'area', lng: 49.9853, lat: 40.5925, minzoom: 11.5,
    desc: 'Resort town on the north coast: beach clubs, villas, hotels and summer concerts.' },
  { id: 'airport', name: 'Heydar Aliyev International Airport', local: 'Heydər Əliyev Beynəlxalq Hava Limanı', kind: 'area', lng: 50.0467, lat: 40.4675, minzoom: 11,
    desc: 'Baku International Airport (GYD), 25 km north-east of the centre.' },
  { id: 'blackcity', name: 'Black City', local: 'Qara Şəhər', kind: 'area', lng: 49.8960, lat: 40.3870, minzoom: 13,
    desc: 'The historic oil-refinery quarter of the Nobel era. Most of it is now being rebuilt as White City.' },
  { id: 'pirallahi', name: 'Pirallahi', local: 'Pirallahı', kind: 'area', lng: 50.3349, lat: 40.4585, minzoom: 10.5,
    desc: 'Island off the eastern tip of the peninsula, linked by a causeway. Oil has been pumped here since the 19th century.' },
  { id: 'sumgayit', name: 'Sumgayit', local: 'Sumqayıt', kind: 'area', lng: 49.6500, lat: 40.5880, minzoom: 9.5,
    desc: 'Industrial city on the north-west coast, 30 km from Baku.' },
];
